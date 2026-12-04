-- Show the account balance and the source orders eligible for a video credit adjustment.
create or replace function public.get_client_video_credit_balances(p_user_id uuid)
returns table (source_order_id text, entitlement_type public.entitlement_type, available_qty bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.has_team_permission('team:manage')
    or not public.has_team_permission('orders:view_all') then
    raise exception 'adjustment_forbidden' using errcode = '42501';
  end if;

  return query
  with active as (
    select b.source_order_id, b.entitlement_type, b.available_qty
    from public.entitlement_buckets b
    where b.user_id = p_user_id and b.entitlement_type in ('presenter', 'cinematic')
      and b.effective_at <= now() and (b.expires_at is null or b.expires_at > now())
  )
  select null::text, a.entitlement_type, sum(a.available_qty) from active a
  group by a.entitlement_type
  union all
  select a.source_order_id, a.entitlement_type, sum(a.available_qty) from active a
  join public.orders o on o.id = a.source_order_id and o.client_id = p_user_id
  group by a.source_order_id, a.entitlement_type;
end;
$$;

revoke execute on function public.get_client_video_credit_balances(uuid) from public, anon;
grant execute on function public.get_client_video_credit_balances(uuid) to authenticated;

-- Positive order corrections keep the source bucket's original validity window.
drop function if exists public.adjust_client_entitlement(uuid, public.entitlement_type, integer, text, uuid);

create or replace function public.adjust_client_entitlement(
  p_user_id uuid,
  p_entitlement_type public.entitlement_type,
  p_delta integer,
  p_note text,
  p_request_id uuid,
  p_order_id text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_note text := btrim(p_note, E' \t\n\r');
  v_now timestamptz := now();
  v_key text := 'manual-adjust:' || p_request_id::text;
  v_entry_key text;
  v_prior public.entitlement_ledger%rowtype;
  v_bucket public.entitlement_buckets%rowtype;
  v_remaining bigint;
  v_taken integer;
begin
  if v_actor is null or not public.has_team_permission('team:manage')
    or not public.has_team_permission('orders:view_all') then
    raise exception 'adjustment_forbidden' using errcode = '42501';
  end if;

  if p_user_id is null or p_entitlement_type is null or p_request_id is null
    or p_entitlement_type not in ('presenter', 'cinematic')
    or p_delta is null or p_delta = 0 or coalesce(v_note, '') = ''
    or (p_order_id is null and p_delta < 0) then
    raise exception 'invalid_adjustment' using errcode = '22023';
  end if;

  -- Requests can be retried after a lost response without repeating a balance change.
  perform pg_advisory_xact_lock(hashtextextended(v_key, 0));
  select * into v_prior from public.entitlement_ledger where idempotency_key = v_key;
  if found then
    if v_prior.user_id = p_user_id and v_prior.actor_user_id = v_actor
      and v_prior.source_order_id is not distinct from p_order_id
      and v_prior.entitlement_type = p_entitlement_type and v_prior.note = v_note
      and v_prior.event_type = 'admin_adjust' and p_delta = (
        select sum(delta) from public.entitlement_ledger
        where idempotency_key = v_key or idempotency_key like v_key || ':%'
      ) then
      return;
    end if;
    raise exception 'adjustment_request_conflict' using errcode = '22023';
  end if;

  -- Serialize manual adjustments to the same customer and validate the target.
  perform 1 from public.profiles where id = p_user_id for no key update;
  if not found or exists (
    select 1 from public.team_members where user_id = p_user_id
  ) then
    raise exception 'adjustment_client_not_found' using errcode = '22023';
  end if;

  if p_order_id is not null and not exists (
    select 1 from public.orders where id = p_order_id and client_id = p_user_id
  ) then
    raise exception 'adjustment_order_not_found' using errcode = '22023';
  end if;

  if p_delta > 0 then
    if p_order_id is null then
      insert into public.entitlement_buckets (
        user_id, entitlement_type, granted_qty, effective_at, idempotency_key,
        metadata
      ) values (
        p_user_id, p_entitlement_type, p_delta, v_now, v_key,
        jsonb_build_object('adminNote', v_note)
      ) returning * into v_bucket;
    else
      select * into v_bucket from public.entitlement_buckets
      where user_id = p_user_id and entitlement_type = p_entitlement_type
        and source_order_id = p_order_id and effective_at <= v_now
        and (expires_at is null or expires_at > v_now)
      order by expires_at asc nulls last, effective_at, created_at, id
      limit 1 for update;
      if not found then
        raise exception 'adjustment_order_not_eligible' using errcode = '22023';
      end if;

      update public.entitlement_buckets set granted_qty = granted_qty + p_delta
      where id = v_bucket.id;
    end if;

    insert into public.entitlement_ledger (
      user_id, bucket_id, source_order_id, entitlement_type, event_type, delta, note,
      actor_user_id, idempotency_key
    ) values (
      p_user_id, v_bucket.id, p_order_id, p_entitlement_type, 'admin_adjust', p_delta,
      v_note, v_actor, v_key
    );
    return;
  end if;

  v_remaining := -p_delta::bigint;
  for v_bucket in
    select * from public.entitlement_buckets
    where user_id = p_user_id and entitlement_type = p_entitlement_type
      and source_order_id = p_order_id
      and available_qty > 0 and effective_at <= v_now
      and (expires_at is null or expires_at > v_now)
    order by expires_at asc nulls last, effective_at, created_at, id
    for update
  loop
    v_taken := least(v_remaining, v_bucket.available_qty)::integer;
    v_entry_key := case when v_remaining = -p_delta::bigint then v_key
      else v_key || ':' || v_bucket.id::text end;
    update public.entitlement_buckets
    set revoked_qty = revoked_qty + v_taken
    where id = v_bucket.id;

    insert into public.entitlement_ledger (
      user_id, bucket_id, source_order_id, entitlement_type, event_type,
      delta, note, actor_user_id, idempotency_key
    ) values (
      p_user_id, v_bucket.id, v_bucket.source_order_id, p_entitlement_type,
      'admin_adjust', -v_taken, v_note, v_actor, v_entry_key
    );

    v_remaining := v_remaining - v_taken;
    exit when v_remaining = 0;
  end loop;

  if v_remaining > 0 then
    raise exception 'insufficient_entitlement' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.adjust_client_entitlement(uuid, public.entitlement_type, integer, text, uuid, text)
  from public, anon;
grant execute on function public.adjust_client_entitlement(uuid, public.entitlement_type, integer, text, uuid, text)
  to authenticated;

drop policy if exists entitlement_buckets_admin_write on public.entitlement_buckets;
drop policy if exists entitlement_ledger_admin_insert on public.entitlement_ledger;

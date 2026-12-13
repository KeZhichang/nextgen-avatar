-- Apply atomically. Keep the V6 accounting bodies and existing RPC signatures.
begin;
set local lock_timeout = '5s';

create or replace function public.get_my_entitlement_summary(target_user_id uuid default auth.uid())
returns table (
  entitlement_type public.entitlement_type,
  granted_qty bigint,
  available_qty bigint,
  reserved_qty bigint,
  used_qty bigint,
  revoked_qty bigint,
  upcoming_qty bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if target_user_id is null then
    return;
  end if;
  if auth.uid() is not null and target_user_id <> auth.uid() and not public.has_team_permission('orders:view_all') then
    raise exception 'forbidden';
  end if;

  return query
  select
    eb.entitlement_type,
    coalesce(sum(eb.granted_qty), 0)::bigint as granted_qty,
    coalesce(sum(
      case
        when eb.effective_at <= timezone('utc', now())
          and (eb.expires_at is null or eb.expires_at > timezone('utc', now()))
        then eb.available_qty
        else 0
      end
    ), 0)::bigint as available_qty,
    coalesce(sum(eb.reserved_qty), 0)::bigint as reserved_qty,
    coalesce(sum(eb.used_qty), 0)::bigint as used_qty,
    coalesce(sum(eb.revoked_qty), 0)::bigint as revoked_qty,
    coalesce(sum(
      case
        when eb.effective_at > timezone('utc', now())
          and (eb.expires_at is null or eb.expires_at > timezone('utc', now()))
        then eb.available_qty
        else 0
      end
    ), 0)::bigint as upcoming_qty
  from public.entitlement_buckets eb
  where eb.user_id = target_user_id
  group by eb.entitlement_type;
end;
$$;

create or replace function public.reserve_project_entitlement(
  p_project_id text,
  p_entitlement_type public.entitlement_type,
  p_script_type public.entitlement_type default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_project public.video_projects%rowtype;
  v_bucket public.entitlement_buckets%rowtype;
  v_script_bucket public.entitlement_buckets%rowtype;
  v_now timestamptz := timezone('utc', now());
begin
  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select *
  into v_project
  from public.video_projects
  where id = p_project_id
  for update;

  if not found then
    raise exception 'project_not_found';
  end if;

  if auth.uid() is not null
     and v_project.client_id <> auth.uid()
     and not public.has_team_permission('orders:view_all') then
    raise exception 'forbidden';
  end if;

  -- Idempotent: if already reserved, return existing reservation
  if v_project.entitlement_reserved_at is not null and v_project.entitlement_bucket_id is not null then
    return jsonb_build_object(
      'ok', true,
      'alreadyReserved', true,
      'bucketId', v_project.entitlement_bucket_id,
      'scriptBucketId', v_project.script_bucket_id
    );
  end if;

  -- Lock oldest expiring (or oldest granted) active bucket with available balance
  select *
  into v_bucket
  from public.entitlement_buckets
  where user_id = v_project.client_id
    and entitlement_type = p_entitlement_type
    and effective_at <= v_now
    and (expires_at is null or expires_at > v_now)
    and available_qty >= 1
  order by expires_at asc nulls last, effective_at asc, created_at asc
  limit 1
  for update;

  if not found then
    raise exception 'insufficient_entitlement';
  end if;

  update public.entitlement_buckets
  set reserved_qty = reserved_qty + 1
  where id = v_bucket.id;

  insert into public.entitlement_ledger (
    user_id,
    bucket_id,
    source_order_id,
    project_id,
    entitlement_type,
    event_type,
    delta,
    note,
    actor_user_id,
    idempotency_key
  )
  values (
    v_project.client_id,
    v_bucket.id,
    v_bucket.source_order_id,
    p_project_id,
    p_entitlement_type,
    'reserve',
    -1,
    'Reserved for project ' || p_project_id,
    auth.uid(),
    'reserve:' || p_project_id || ':' || p_entitlement_type::text
  )
  on conflict (idempotency_key) do nothing;

  -- Optional script entitlement reservation if pre-purchased
  if p_script_type in ('script_professional', 'script_creative') then
    select *
    into v_script_bucket
    from public.entitlement_buckets
    where user_id = v_project.client_id
      and entitlement_type = p_script_type
      and effective_at <= v_now
      and (expires_at is null or expires_at > v_now)
      and available_qty >= 1
    order by expires_at asc nulls last, effective_at asc, created_at asc
    limit 1
    for update;

    if found then
      update public.entitlement_buckets
      set reserved_qty = reserved_qty + 1
      where id = v_script_bucket.id;

      insert into public.entitlement_ledger (
        user_id,
        bucket_id,
        source_order_id,
        project_id,
        entitlement_type,
        event_type,
        delta,
        note,
        actor_user_id,
        idempotency_key
      )
      values (
        v_project.client_id,
        v_script_bucket.id,
        v_script_bucket.source_order_id,
        p_project_id,
        p_script_type,
        'reserve',
        -1,
        'Reserved script credit for project ' || p_project_id,
        auth.uid(),
        'reserve:' || p_project_id || ':' || p_script_type::text
      )
      on conflict (idempotency_key) do nothing;
    end if;
  end if;

  update public.video_projects
  set entitlement_bucket_id = v_bucket.id,
      script_bucket_id = coalesce(v_script_bucket.id, script_bucket_id),
      source_order_id = coalesce(source_order_id, v_bucket.source_order_id),
      entitlement_type = p_entitlement_type,
      is_trial = (p_entitlement_type = 'trial'),
      entitlement_reserved_at = v_now,
      submitted_at = coalesce(submitted_at, v_now),
      status = case when status in ('draft', 'payment_required') then 'submitted' else status end
  where id = p_project_id;

  return jsonb_build_object(
    'ok', true,
    'alreadyReserved', false,
    'bucketId', v_bucket.id,
    'scriptBucketId', v_script_bucket.id
  );
end;
$$;

create or replace function public.consume_project_entitlement(p_project_id text)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_project public.video_projects%rowtype;
  v_now timestamptz := timezone('utc', now());
begin
  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if auth.uid() is not null and not public.has_team_permission('production:deliver_final') then
    raise exception 'forbidden';
  end if;

  select *
  into v_project
  from public.video_projects
  where id = p_project_id
  for update;

  if not found then
    return false;
  end if;

  if auth.uid() is not null and not public.can_access_video_project(p_project_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- Idempotent: never double-consume on revisions or re-uploads
  if v_project.entitlement_consumed_at is not null then
    return false;
  end if;

  if v_project.entitlement_bucket_id is not null then
    update public.entitlement_buckets
    set reserved_qty = greatest(0, reserved_qty - 1),
        used_qty = used_qty + 1
    where id = v_project.entitlement_bucket_id
      and reserved_qty >= 1;

    insert into public.entitlement_ledger (
      user_id,
      bucket_id,
      source_order_id,
      project_id,
      entitlement_type,
      event_type,
      delta,
      note,
      actor_user_id,
      idempotency_key
    )
    values (
      v_project.client_id,
      v_project.entitlement_bucket_id,
      v_project.source_order_id,
      p_project_id,
      v_project.entitlement_type,
      'consume',
      0,
      'Consumed upon first delivery of project ' || p_project_id,
      auth.uid(),
      'consume:' || p_project_id || ':video'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  if v_project.script_bucket_id is not null then
    update public.entitlement_buckets
    set reserved_qty = greatest(0, reserved_qty - 1),
        used_qty = used_qty + 1
    where id = v_project.script_bucket_id
      and reserved_qty >= 1;
  end if;

  update public.video_projects
  set entitlement_consumed_at = v_now,
      delivered_at = coalesce(delivered_at, v_now)
  where id = p_project_id;

  return true;
end;
$$;

create or replace function public.release_project_entitlement(
  p_project_id text,
  p_reason text default 'cancelled'
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_project public.video_projects%rowtype;
begin
  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if auth.uid() is not null and not public.has_team_permission('orders:view_all') then
    raise exception 'forbidden';
  end if;

  select *
  into v_project
  from public.video_projects
  where id = p_project_id
  for update;

  if not found or v_project.entitlement_reserved_at is null or v_project.entitlement_consumed_at is not null then
    return false;
  end if;

  if v_project.entitlement_bucket_id is not null then
    update public.entitlement_buckets
    set reserved_qty = greatest(0, reserved_qty - 1)
    where id = v_project.entitlement_bucket_id
      and reserved_qty >= 1;

    insert into public.entitlement_ledger (
      user_id,
      bucket_id,
      source_order_id,
      project_id,
      entitlement_type,
      event_type,
      delta,
      note,
      actor_user_id,
      idempotency_key
    )
    values (
      v_project.client_id,
      v_project.entitlement_bucket_id,
      v_project.source_order_id,
      p_project_id,
      v_project.entitlement_type,
      'release',
      1,
      'Released reservation (' || coalesce(p_reason, 'cancelled') || ') for ' || p_project_id,
      auth.uid(),
      'release:' || p_project_id || ':video'
    )
    on conflict (idempotency_key) do nothing;
  end if;

  if v_project.script_bucket_id is not null then
    update public.entitlement_buckets
    set reserved_qty = greatest(0, reserved_qty - 1)
    where id = v_project.script_bucket_id
      and reserved_qty >= 1;
  end if;

  update public.video_projects
  set entitlement_reserved_at = null,
      status = 'cancelled'
  where id = p_project_id;

  return true;
end;
$$;

create or replace function public.is_repeat_customer(target_user_id uuid default auth.uid())
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.orders
    where client_id = target_user_id
      and (target_user_id = auth.uid() or auth.role() = 'service_role')
  );
$$;

-- Public catalog RLS still needs has_team_permission(text).
revoke execute on function
  public.can_access_order_workspace(text),
  public.can_access_video_project(text),
  public.current_team_member_id(),
  public.is_active_team_member(),
  public.is_assigned_producer(text),
  public.is_repeat_customer(uuid),
  public.get_my_entitlement_summary(uuid),
  public.reserve_project_entitlement(text, public.entitlement_type, public.entitlement_type),
  public.consume_project_entitlement(text),
  public.release_project_entitlement(text, text)
from public, anon;
grant execute on function
  public.can_access_order_workspace(text),
  public.can_access_video_project(text),
  public.current_team_member_id(),
  public.is_active_team_member(),
  public.is_assigned_producer(text),
  public.is_repeat_customer(uuid),
  public.get_my_entitlement_summary(uuid),
  public.reserve_project_entitlement(text, public.entitlement_type, public.entitlement_type),
  public.consume_project_entitlement(text),
  public.release_project_entitlement(text, text)
to authenticated, service_role;

-- Keep client review and team production on the same endpoint. Column grants
-- exclude payment identifiers, totals, client identity and entitlement snapshots.
revoke update, insert, delete on public.orders from authenticated, anon, public;
grant update (title_zh, title_en, status, latest_revision_note, assigned_member_id, video_credits_used)
  on public.orders to authenticated;

create or replace function public.guard_order_workflow_update()
returns trigger language plpgsql security invoker
set search_path = public, pg_temp
as $$
declare
  can_manage boolean;
  can_produce boolean;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if auth.uid() is null then raise exception 'forbidden' using errcode = '42501'; end if;
  can_manage := public.has_team_permission('orders:view_all');
  can_produce := can_manage or (public.has_team_permission('production:work')
    and coalesce(old.assigned_member_id = public.current_team_member_id(), false));

  if new.assigned_member_id is distinct from old.assigned_member_id
     and not (can_manage or public.has_team_permission('orders:assign')) then
    raise exception 'order_assignment_forbidden' using errcode = '42501';
  end if;
  if new.video_credits_used is distinct from old.video_credits_used
     and not (can_produce and public.has_team_permission('production:deliver_final')) then
    raise exception 'order_delivery_forbidden' using errcode = '42501';
  end if;
  if not can_produce then
    if old.client_id <> auth.uid() and
       (new.title_zh, new.title_en, new.status, new.latest_revision_note) is distinct from
       (old.title_zh, old.title_en, old.status, old.latest_revision_note) then
      raise exception 'order_update_forbidden' using errcode = '42501';
    end if;
    if new.status is distinct from old.status and not (
       (old.status = 'waiting_assets' and new.status = 'producing')
       or (old.status = 'waiting_confirm' and new.status in ('approved', 'revision'))
    ) then
      raise exception 'order_transition_forbidden' using errcode = '42501';
    end if;
    if new.latest_revision_note is distinct from old.latest_revision_note
       and not (old.status = 'waiting_confirm' and new.status in ('approved', 'revision')) then
      raise exception 'order_review_forbidden' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_order_workflow_update() from public, anon, authenticated;
drop trigger if exists orders_guard_workflow_update on public.orders;
create trigger orders_guard_workflow_update before update on public.orders
  for each row execute function public.guard_order_workflow_update();

-- The existing owner-only RLS policy applies to both SELECT and UPSERT.
grant select, insert, update on public.planner_business_profiles to authenticated;

-- Remove legacy maintenance privileges without changing service-role grants.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
do $$
begin
  if current_setting('server_version_num')::int >= 170000 then
    execute 'revoke maintain on all tables in schema public from anon, authenticated';
    execute 'alter default privileges in schema public revoke maintain on tables from anon, authenticated';
  end if;
end;
$$;
revoke insert, update, delete on public.producer_orders_view, public.entitlement_buckets,
  public.entitlement_ledger, public.credit_ledger from authenticated;

-- Roll back the whole migration if an inherited grant defeats the restrictions.
do $$
begin
  if exists (
    select 1 from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('consume_project_entitlement', 'release_project_entitlement',
        'reserve_project_entitlement', 'get_my_entitlement_summary', 'is_repeat_customer')
      and (has_function_privilege('anon', p.oid, 'execute')
        or not has_function_privilege('authenticated', p.oid, 'execute')
        or not has_function_privilege('service_role', p.oid, 'execute'))
  ) then raise exception 'unexpected entitlement permissions'; end if;
  if has_column_privilege('authenticated','public.orders','amount_cents','update')
    or not has_column_privilege('authenticated','public.orders','title_en','update')
    or not has_table_privilege('service_role','public.orders','insert')
    or not exists (
      select 1 from pg_policies where schemaname='public' and tablename='planner_business_profiles'
        and policyname='planner_business_profiles_owner_all'
    ) or not (select relrowsecurity from pg_class where oid='public.planner_business_profiles'::regclass)
    then raise exception 'order or planner authorization precondition failed'; end if;
end $$;
commit;

-- Test/new subscription payment safeguards: only trusted Stripe confirmations
-- can cover project extras, and submitted projects are checked transactionally.
begin;
create table if not exists public.stripe_project_addon_attempts (
  project_id text not null references public.video_projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  token uuid primary key,
  amount_cents integer not null check (amount_cents > 0),
  stripe_session_id text unique,
  status text not null check (status in ('pending','completed','released')),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.stripe_project_addon_payments (
  stripe_session_id text primary key,
  project_id text not null references public.video_projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  stripe_payment_intent_id text unique,
  amount_cents integer not null check (amount_cents > 0),
  refunded_cents integer not null default 0 check (refunded_cents >= 0 and refunded_cents <= amount_cents),
  created_at timestamptz not null default now()
);
alter table public.stripe_project_addon_attempts enable row level security;
alter table public.stripe_project_addon_payments enable row level security;
revoke all on public.stripe_project_addon_attempts, public.stripe_project_addon_payments from public, anon, authenticated;

-- Quotes are computed from the persisted project and verified payments, never
-- from prices or payment identifiers supplied by the browser.
create or replace function public.stripe_project_addon_quote(p_project_id text, p_user_id uuid, p_reserved_script boolean default false)
returns jsonb language plpgsql security definer set search_path=public as $$
declare p public.video_projects%rowtype; seconds numeric; blocks integer; script_kind text;
  script_cost integer := 0; paid integer := 0; total integer;
begin
  if coalesce(auth.role(),'') <> 'service_role' and current_user <> 'postgres' then raise exception 'forbidden'; end if;
  select * into p from public.video_projects where id=p_project_id and client_id=p_user_id;
  if not found then raise exception 'project_not_found'; end if;
  begin seconds := coalesce((p.content_spec->>'durationSeconds')::numeric,60); exception when others then raise exception 'invalid_duration'; end;
  if seconds < 1 or seconds > 3600 then raise exception 'invalid_duration'; end if;
  blocks := greatest(0,ceil((floor(seconds)-60)/30.0))::integer;
  script_kind := case when p.content_spec->>'entryMode' not in ('own_script','help_write')
    then p.content_spec->>'scriptOption' else null end;
  if script_kind in ('professional','creative') and not p_reserved_script and not exists (
    select 1 from public.entitlement_buckets where user_id=p_user_id
      and entitlement_type=(case when script_kind='professional' then 'script_professional' else 'script_creative' end)::public.entitlement_type
      and effective_at<=now() and (expires_at is null or expires_at>now()) and available_qty>0
  ) then script_cost := case when script_kind='professional' then 2500 else 5000 end; end if;
  select coalesce(sum(amount_cents-refunded_cents),0) into paid from public.stripe_project_addon_payments where project_id=p_project_id and user_id=p_user_id;
  total := blocks*1000+script_cost;
  return jsonb_build_object('totalCents',total,'paidCents',paid,'dueCents',greatest(total-paid,0),'extraBlocks',blocks,'scriptCents',script_cost);
end; $$;
revoke all on function public.stripe_project_addon_quote(text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.stripe_project_addon_quote(text,uuid,boolean) to service_role;

create or replace function public.reserve_stripe_project_addon(p_project_id text,p_user_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare p public.video_projects%rowtype; q jsonb; t uuid := gen_random_uuid(); n integer;
begin
 if coalesce(auth.role(),'') <> 'service_role' then raise exception 'forbidden'; end if;
 select * into p from public.video_projects where id=p_project_id and client_id=p_user_id for update;
 if not found or p.status not in ('draft','payment_required') then raise exception 'project_not_editable'; end if;
 if exists(select 1 from public.stripe_project_addon_attempts where project_id=p_project_id and status='pending' and expires_at>now()) then raise exception 'checkout_in_progress'; end if;
 q := public.stripe_project_addon_quote(p_project_id,p_user_id,false); n := (q->>'dueCents')::integer;
 if n <= 0 then return q; end if;
 update public.stripe_project_addon_attempts set status='released',updated_at=now()
   where project_id=p_project_id and status='pending' and expires_at<=now();
 insert into public.stripe_project_addon_attempts(project_id,user_id,token,amount_cents,status,expires_at)
 values(p_project_id,p_user_id,t,n,'pending',now()+interval '35 minutes');
 return q || jsonb_build_object('token',t);
end; $$;
revoke all on function public.reserve_stripe_project_addon(text,uuid) from public,anon,authenticated;
grant execute on function public.reserve_stripe_project_addon(text,uuid) to service_role;

create or replace function public.record_stripe_project_addon(p_project_id text,p_user_id uuid,p_session_id text,p_payment_intent text,p_amount integer)
returns void language plpgsql security definer set search_path=public as $$
begin
 if coalesce(auth.role(),'') <> 'service_role' then raise exception 'forbidden'; end if;
 perform 1 from public.video_projects where id=p_project_id and client_id=p_user_id for update;
 if not found then raise exception 'project_not_found'; end if;
 if not exists(select 1 from public.stripe_project_addon_attempts where project_id=p_project_id and user_id=p_user_id and stripe_session_id=p_session_id and amount_cents=p_amount) then raise exception 'addon_payment_mismatch'; end if;
 insert into public.stripe_project_addon_payments(stripe_session_id,project_id,user_id,stripe_payment_intent_id,amount_cents)
 values(p_session_id,p_project_id,p_user_id,p_payment_intent,p_amount) on conflict(stripe_session_id) do nothing;
 if not exists(select 1 from public.stripe_project_addon_payments where stripe_session_id=p_session_id and project_id=p_project_id and user_id=p_user_id and amount_cents=p_amount and stripe_payment_intent_id=p_payment_intent) then raise exception 'addon_payment_conflict'; end if;
 update public.stripe_project_addon_attempts set status='completed',updated_at=now() where project_id=p_project_id and stripe_session_id=p_session_id;
end; $$;
revoke all on function public.record_stripe_project_addon(text,uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.record_stripe_project_addon(text,uuid,text,text,integer) to service_role;

-- Apply the extra-payment check to the new subscription and cinematic trial
-- credits, preserving historical legacy orders. The reservation and this check
-- execute in the same transaction, including script-credit reservation.
create or replace function public.enforce_subscription_project_payment()
returns trigger language plpgsql security definer set search_path=public as $$
declare b public.entitlement_buckets%rowtype; q jsonb; script_reserved boolean := false; protected boolean;
begin
 protected := exists(select 1 from public.stripe_billing_subscriptions where user_id=new.client_id)
   or exists(select 1 from public.entitlement_buckets where user_id=new.client_id and entitlement_type='trial' and metadata->>'style'='cinematic');
 if protected and new.status not in ('draft','payment_required') and (tg_op='INSERT' or old.status in ('draft','payment_required')) then
   if tg_op='UPDATE' and new.content_spec is distinct from old.content_spec then raise exception 'save_before_submit'; end if;
   select * into b from public.entitlement_buckets where id=new.entitlement_bucket_id and user_id=new.client_id;
   if not found or new.entitlement_reserved_at is null or not exists (
     select 1 from public.entitlement_ledger where user_id=new.client_id and project_id=new.id and bucket_id=b.id and event_type='reserve'
   ) then raise exception 'invalid_entitlement_reservation'; end if;
   if new.script_bucket_id is not null then
     select exists(select 1 from public.entitlement_buckets sb join public.entitlement_ledger l on l.bucket_id=sb.id
       where sb.id=new.script_bucket_id and sb.user_id=new.client_id and l.project_id=new.id and l.event_type='reserve'
       and sb.entitlement_type=(case when new.content_spec->>'scriptOption'='professional' then 'script_professional'
         when new.content_spec->>'scriptOption'='creative' then 'script_creative' else null end)::public.entitlement_type) into script_reserved;
   end if;
   q := public.stripe_project_addon_quote(new.id,new.client_id,script_reserved);
   if (q->>'dueCents')::integer>0 then raise exception 'addon_payment_required'; end if;
 end if;
 return new;
end; $$;
drop trigger if exists enforce_subscription_project_payment on public.video_projects;
create trigger enforce_subscription_project_payment before insert or update on public.video_projects for each row execute function public.enforce_subscription_project_payment();
revoke all on function public.enforce_subscription_project_payment() from public,anon,authenticated;

create or replace function public.submit_video_project(
  p_project_id text,
  p_brand_id uuid,
  p_consents jsonb,
  p_signer_name text,
  p_terms_version text
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_project public.video_projects%rowtype;
  v_avatar_id uuid;
  v_asset_refs jsonb;
begin
  select * into v_project
  from public.video_projects
  where id = p_project_id and client_id = auth.uid()
  for update;
  if not found then
    raise exception 'project_not_found';
  end if;

  if v_project.status not in ('draft', 'payment_required') then
    if v_project.submitted_at is not null
       and (v_project.uses_existing_avatar or v_project.avatar_profile_id is not null)
       and exists (
         select 1 from public.consent_records
         where project_id = p_project_id and user_id = v_project.client_id
           and consent_type = 'service_terms' and accepted
       ) then
      return to_jsonb(v_project);
    end if;
    if v_project.status <> 'submitted' then
      raise exception 'project_not_editable';
    end if;
  end if;

  if (select count(distinct item->>'consentType')
      from jsonb_array_elements(p_consents) as item
      where item->'accepted' = 'true'::jsonb
        and item->>'consentType' in ('likeness_voice_processing', 'digital_avatar_creation', 'service_terms')) <> 3 then
    raise exception 'required_consents_missing';
  end if;

  if p_brand_id is not null and not exists (
    select 1 from public.brand_profiles where id = p_brand_id and user_id = v_project.client_id
  ) then
    raise exception 'project_brand_not_found';
  end if;

  perform public.reserve_project_entitlement(p_project_id, v_project.entitlement_type,
    case when v_project.content_spec->>'entryMode' not in ('own_script','help_write')
      and v_project.content_spec->>'scriptOption'='professional' then 'script_professional'::public.entitlement_type
      when v_project.content_spec->>'entryMode' not in ('own_script','help_write')
      and v_project.content_spec->>'scriptOption'='creative' then 'script_creative'::public.entitlement_type
      else null end);

  v_avatar_id := v_project.avatar_profile_id;
  if not v_project.uses_existing_avatar and v_avatar_id is null then
    insert into public.avatar_profiles (
      user_id, version_number, display_name, status, source_photos,
      voice_sample, appearance_preferences, is_active
    ) values (
      v_project.client_id,
      (select coalesce(max(version_number), 0) + 1 from public.avatar_profiles where user_id = v_project.client_id),
      coalesce(nullif(v_project.about_snapshot->>'fullName', ''), p_signer_name) || ' Avatar',
      'preparing_candidates', coalesce(v_project.raw_materials->'photos', '[]'::jsonb),
      nullif(v_project.raw_materials->'voice', 'null'::jsonb),
      coalesce(v_project.raw_materials->>'appearancePreferences', ''), false
    ) returning id into v_avatar_id;
  end if;

  select coalesce(jsonb_agg(photo->>'fileId') filter (where photo->>'fileId' is not null), '[]'::jsonb)
  into v_asset_refs
  from jsonb_array_elements(coalesce(v_project.raw_materials->'photos', '[]'::jsonb)) as photo;
  if v_project.raw_materials->'voice'->>'fileId' is not null then
    v_asset_refs := v_asset_refs || jsonb_build_array(v_project.raw_materials->'voice'->>'fileId');
  end if;

  insert into public.consent_records (
    user_id, project_id, avatar_profile_id, consent_type, terms_version,
    signer_name, asset_refs, accepted
  )
  select v_project.client_id, p_project_id, v_avatar_id, consent.consent_type, p_terms_version,
    p_signer_name, v_asset_refs, consent.accepted
  from (
    select item->>'consentType' as consent_type, bool_or(item->'accepted' = 'true'::jsonb) as accepted
    from jsonb_array_elements(p_consents) as item
    where item->>'consentType' in (
      'likeness_voice_processing', 'digital_avatar_creation', 'service_terms', 'future_reuse', 'public_showcase'
    )
    group by item->>'consentType'
  ) as consent;

  update public.video_projects
  set brand_profile_id = p_brand_id,
      avatar_profile_id = v_avatar_id,
      approved_script_text = case when content_spec->>'entryMode' = 'own_script' then content_spec->>'scriptText' end,
      script_approved_at = case when content_spec->>'entryMode' = 'own_script' then now() end
  where id = p_project_id
  returning * into v_project;

  return to_jsonb(v_project);
end;
$$;

revoke execute on function public.submit_video_project(text, uuid, jsonb, text, text) from public, anon;
grant execute on function public.submit_video_project(text, uuid, jsonb, text, text) to authenticated;
-- Refunds are recorded from Stripe's succeeded refund objects. Partial refunds
-- and already-used credits require staff review rather than guessing a ratio.
create table if not exists public.stripe_refund_cases (
  stripe_charge_id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  object_kind text not null check(object_kind in ('trial','invoice','addon')),
  object_id text not null,
  charge_cents integer not null check(charge_cents>0),
  refunded_cents integer not null check(refunded_cents>=0 and refunded_cents<=charge_cents),
  auto_revoked_qty integer not null default 0 check(auto_revoked_qty>=0),
  status text not null check(status in ('needs_review','resolved')),
  review_note text not null default '',
  reviewed_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.stripe_refund_cases enable row level security;
revoke all on public.stripe_refund_cases from public,anon,authenticated;
drop policy if exists stripe_refund_cases_team_read on public.stripe_refund_cases;
create policy stripe_refund_cases_team_read on public.stripe_refund_cases for select to authenticated using(public.has_team_permission('settings:clients'));
grant select on public.stripe_refund_cases to authenticated;

create or replace function public.record_stripe_refund(p_charge text,p_kind text,p_object text,p_user uuid,p_amount integer,p_refunded integer)
returns void language plpgsql security definer set search_path=public as $$
declare b public.entitlement_buckets%rowtype; prev public.stripe_refund_cases%rowtype; v_auto integer := 0; v_status text; v_available integer := 0; v_used integer := 0;
begin
 if coalesce(auth.role(),'') <> 'service_role' then raise exception 'forbidden'; end if;
 if p_amount<=0 or p_refunded<0 or p_refunded>p_amount or p_kind not in ('trial','invoice','addon') then raise exception 'invalid_refund'; end if;
 perform pg_advisory_xact_lock(hashtextextended('stripe-refund:'||p_charge,0));
 select * into prev from public.stripe_refund_cases where stripe_charge_id=p_charge for update;
 if found and (prev.user_id<>p_user or prev.object_kind<>p_kind or prev.object_id<>p_object or prev.charge_cents<>p_amount) then raise exception 'refund_owner_mismatch'; end if;
 if p_kind='addon' then
   update public.stripe_project_addon_payments set refunded_cents=p_refunded
    where stripe_session_id=p_object and user_id=p_user and amount_cents=p_amount;
   if not found then raise exception 'addon_payment_missing'; end if;
   select count(*) into v_used from public.video_projects where id=(select project_id from public.stripe_project_addon_payments where stripe_session_id=p_object) and status not in ('draft','payment_required');
 else
   select * into b from public.entitlement_buckets where user_id=p_user and idempotency_key=
     (case when p_kind='trial' then 'stripe-trial:'||p_object else 'stripe-invoice:'||p_object end) for update;
   if not found then raise exception 'refund_grant_missing'; end if;
   v_used := b.reserved_qty+b.used_qty;
   v_auto := coalesce(prev.auto_revoked_qty,0);
   if p_refunded=p_amount and v_auto=0 then
     v_available := b.available_qty;
     if v_available>0 then
       update public.entitlement_buckets set revoked_qty=revoked_qty+v_available where id=b.id;
       insert into public.entitlement_ledger(user_id,bucket_id,source_order_id,entitlement_type,event_type,delta,note,idempotency_key)
         values(p_user,b.id,b.source_order_id,b.entitlement_type,'revoke',-v_available,'Fully refunded Stripe payment','refund:'||p_charge||':'||gen_random_uuid()::text)
         on conflict(idempotency_key) do nothing;
       v_auto := v_available;
     end if;
   elsif p_refunded<p_amount and v_auto>0 then
     update public.entitlement_buckets set revoked_qty=greatest(0,revoked_qty-v_auto) where id=b.id;
     insert into public.entitlement_ledger(user_id,bucket_id,source_order_id,entitlement_type,event_type,delta,note,idempotency_key)
       values(p_user,b.id,b.source_order_id,b.entitlement_type,'admin_adjust',v_auto,'Refund reversed or reduced','refund-reversal:'||p_charge||':'||gen_random_uuid()::text)
       on conflict(idempotency_key) do nothing;
     v_auto := 0;
   end if;
 end if;
 v_status := case when p_refunded=0 then 'resolved' when p_refunded<p_amount or v_used>0 then 'needs_review' else 'resolved' end;
 insert into public.stripe_refund_cases(stripe_charge_id,user_id,object_kind,object_id,charge_cents,refunded_cents,auto_revoked_qty,status)
 values(p_charge,p_user,p_kind,p_object,p_amount,p_refunded,v_auto,v_status)
 on conflict(stripe_charge_id) do update set refunded_cents=excluded.refunded_cents,auto_revoked_qty=excluded.auto_revoked_qty,
   status=case when stripe_refund_cases.refunded_cents=excluded.refunded_cents then stripe_refund_cases.status else excluded.status end,updated_at=now();
end; $$;
revoke all on function public.record_stripe_refund(text,text,text,uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.record_stripe_refund(text,text,text,uuid,integer,integer) to service_role;

create or replace function public.resolve_stripe_refund_case(p_charge text,p_note text)
returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.has_team_permission('settings:clients') then raise exception 'forbidden'; end if;
 if length(trim(coalesce(p_note,'')))<3 then raise exception 'review_note_required'; end if;
 update public.stripe_refund_cases set status='resolved',review_note=left(trim(p_note),1000),reviewed_by=auth.uid(),updated_at=now()
   where stripe_charge_id=p_charge and status='needs_review';
 if not found then raise exception 'refund_case_not_found'; end if;
end; $$;
revoke all on function public.resolve_stripe_refund_case(text,text) from public,anon;
grant execute on function public.resolve_stripe_refund_case(text,text) to authenticated;

-- Keep records for manual follow-up before a partially refunded entitlement can
-- be used for a new submission. Existing submitted work is not changed.
create or replace function public.enforce_refund_review_hold()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status not in ('draft','payment_required') and (tg_op='INSERT' or old.status in ('draft','payment_required'))
   and exists(select 1 from public.stripe_refund_cases where user_id=new.client_id and status='needs_review') then
   raise exception 'refund_review_required';
 end if;
 return new;
end; $$;
drop trigger if exists enforce_refund_review_hold on public.video_projects;
create trigger enforce_refund_review_hold before insert or update on public.video_projects for each row execute function public.enforce_refund_review_hold();
revoke all on function public.enforce_refund_review_hold() from public,anon,authenticated;

commit;

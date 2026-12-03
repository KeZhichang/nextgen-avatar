-- ============================================================
-- Migration: NextGen Avatar V6.0 Studio Platform Schema
-- Covers:
--   1. Independent Typed Entitlements & Ledger (Presenter / Cinematic / Trial / Script)
--   2. Atomic Concurrency-Safe Reserve / Consume / Release RPCs
--   3. Reusable Digital Avatar Profiles & 3x6 Candidate Selection Sets
--   4. Brand Profiles (Ending Card & Logo)
--   5. Structured Video Projects (11 real states, reserved team_id for future multi-team)
--   6. Action Required Items, Stage-Linked Project Notes, Auditable Electronic Consents
--   7. Strict RLS Policies & Explicit Least-Privilege Grants
-- Idempotent & non-breaking: preserves all legacy tables and historical orders.
-- ============================================================

-- 1. Non-breaking extensions to existing tables
alter table public.profiles
  add column if not exists industry text not null default '',
  add column if not exists business_summary text not null default '';

alter table public.orders
  add column if not exists team_id uuid,
  add column if not exists entitlement_snapshot jsonb not null default '{}'::jsonb;

-- 2. V6 Enums
do $$ begin
  create type public.entitlement_type as enum (
    'presenter',
    'cinematic',
    'trial',
    'script_professional',
    'script_creative'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.entitlement_ledger_event as enum (
    'grant',
    'reserve',
    'consume',
    'release',
    'revoke',
    'expire',
    'admin_adjust',
    'rollover'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.avatar_status as enum (
    'draft',
    'preparing_candidates',
    'awaiting_selection',
    'ready',
    'archived'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.candidate_category as enum (
    'front',
    'side',
    'half'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.video_project_status as enum (
    'draft',
    'payment_required',
    'submitted',
    'action_required_info',
    'preparing_avatar',
    'awaiting_identity',
    'awaiting_script',
    'in_production',
    'ready_to_download',
    'revision_in_progress',
    'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.project_action_type as enum (
    'missing_info',
    'identity_selection',
    'script_approval',
    'addon_payment'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.project_action_status as enum (
    'open',
    'resolved',
    'cancelled'
  );
exception when duplicate_object then null; end $$;

-- 3. Independent Entitlement Buckets & Ledger
create table if not exists public.entitlement_buckets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source_order_id text references public.orders(id) on delete set null,
  entitlement_type public.entitlement_type not null,
  granted_qty integer not null check (granted_qty >= 0),
  reserved_qty integer not null default 0 check (reserved_qty >= 0),
  used_qty integer not null default 0 check (used_qty >= 0),
  revoked_qty integer not null default 0 check (revoked_qty >= 0),
  available_qty integer generated always as (
    greatest(0, granted_qty - reserved_qty - used_qty - revoked_qty)
  ) stored,
  effective_at timestamptz not null default timezone('utc', now()),
  expires_at timestamptz,
  is_rollover boolean not null default false,
  idempotency_key text unique,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint entitlement_buckets_non_negative_remaining check (
    reserved_qty + used_qty + revoked_qty <= granted_qty
  )
);

create index if not exists entitlement_buckets_user_type_idx
  on public.entitlement_buckets (user_id, entitlement_type, effective_at);

drop trigger if exists entitlement_buckets_set_updated_at on public.entitlement_buckets;
create trigger entitlement_buckets_set_updated_at
  before update on public.entitlement_buckets
  for each row execute function public.set_updated_at();

create table if not exists public.entitlement_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  bucket_id uuid references public.entitlement_buckets(id) on delete set null,
  source_order_id text references public.orders(id) on delete set null,
  project_id text,
  entitlement_type public.entitlement_type not null,
  event_type public.entitlement_ledger_event not null,
  delta integer not null,
  note text not null default '',
  actor_user_id uuid references auth.users(id) on delete set null,
  idempotency_key text unique,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists entitlement_ledger_user_created_idx
  on public.entitlement_ledger (user_id, created_at desc);

-- 4. Brand Profiles (Reusable Ending Card & Logo)
create table if not exists public.brand_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'Default Brand',
  include_ending_card boolean not null default true,
  display_name text not null default '',
  title_or_role text not null default '',
  company text not null default '',
  phone text not null default '',
  public_email text not null default '',
  website text not null default '',
  include_logo boolean not null default false,
  logo_r2_key text,
  logo_file_name text,
  include_subtitles boolean not null default true,
  is_default boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists brand_profiles_user_idx
  on public.brand_profiles (user_id, is_default desc, updated_at desc);

drop trigger if exists brand_profiles_set_updated_at on public.brand_profiles;
create trigger brand_profiles_set_updated_at
  before update on public.brand_profiles
  for each row execute function public.set_updated_at();

-- 5. Reusable Digital Avatar Profiles (Versioned; 3 Confirmed Images + Voice)
create table if not exists public.avatar_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  version_number integer not null default 1 check (version_number >= 1),
  display_name text not null default '',
  status public.avatar_status not null default 'draft',
  source_photos jsonb not null default '[]'::jsonb,
  voice_sample jsonb,
  appearance_preferences text not null default '',
  confirmed_images jsonb not null default '{}'::jsonb,
  confirmed_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists avatar_profiles_user_status_idx
  on public.avatar_profiles (user_id, status, version_number desc);

drop trigger if exists avatar_profiles_set_updated_at on public.avatar_profiles;
create trigger avatar_profiles_set_updated_at
  before update on public.avatar_profiles
  for each row execute function public.set_updated_at();

-- 6. Structured Video Projects (V6 Guided Flow + Production Tracking)
create table if not exists public.video_projects (
  id text primary key,
  client_id uuid not null references public.profiles(id) on delete cascade,
  source_order_id text references public.orders(id) on delete set null,
  entitlement_bucket_id uuid references public.entitlement_buckets(id) on delete set null,
  script_bucket_id uuid references public.entitlement_buckets(id) on delete set null,
  entitlement_type public.entitlement_type not null default 'presenter',
  video_style text not null default 'presenter' check (video_style in ('presenter', 'cinematic')),
  is_trial boolean not null default false,
  avatar_profile_id uuid references public.avatar_profiles(id) on delete set null,
  uses_existing_avatar boolean not null default false,
  brand_profile_id uuid references public.brand_profiles(id) on delete set null,
  assigned_member_id uuid references public.team_members(id) on delete set null,
  team_id uuid,
  status public.video_project_status not null default 'draft',
  current_step integer not null default 1 check (current_step between 1 and 7),
  title text not null default '',
  about_snapshot jsonb not null default '{}'::jsonb,
  raw_materials jsonb not null default '{}'::jsonb,
  content_spec jsonb not null default '{}'::jsonb,
  branding_spec jsonb not null default '{}'::jsonb,
  approved_script_text text,
  script_approved_at timestamptz,
  estimated_delivery_date text,
  addon_due_cents integer not null default 0 check (addon_due_cents >= 0),
  addon_payment_session_id text,
  deliveries jsonb not null default '[]'::jsonb,
  entitlement_reserved_at timestamptz,
  entitlement_consumed_at timestamptz,
  submitted_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists video_projects_client_updated_idx
  on public.video_projects (client_id, updated_at desc);
create index if not exists video_projects_status_idx
  on public.video_projects (status, updated_at desc);
create index if not exists video_projects_assigned_idx
  on public.video_projects (assigned_member_id, updated_at desc);

drop trigger if exists video_projects_set_updated_at on public.video_projects;
create trigger video_projects_set_updated_at
  before update on public.video_projects
  for each row execute function public.set_updated_at();

-- 7. Three-Category 6-Choose-1 Avatar Candidate Sets (18 total -> 3 confirmed)
create table if not exists public.avatar_candidate_sets (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.video_projects(id) on delete cascade,
  avatar_profile_id uuid references public.avatar_profiles(id) on delete set null,
  client_id uuid not null references public.profiles(id) on delete cascade,
  round_number integer not null default 1 check (round_number >= 1),
  category public.candidate_category not null,
  images jsonb not null default '[]'::jsonb,
  selected_image_id text,
  replacement_requested boolean not null default false,
  replacement_note text not null default '',
  is_published boolean not null default false,
  published_at timestamptz,
  confirmed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (project_id, round_number, category)
);

create index if not exists avatar_candidate_sets_project_idx
  on public.avatar_candidate_sets (project_id, round_number desc);

drop trigger if exists avatar_candidate_sets_set_updated_at on public.avatar_candidate_sets;
create trigger avatar_candidate_sets_set_updated_at
  before update on public.avatar_candidate_sets
  for each row execute function public.set_updated_at();

-- 8. Structured Action Required Items (No real-time chat dependency)
create table if not exists public.project_action_items (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.video_projects(id) on delete cascade,
  client_id uuid not null references public.profiles(id) on delete cascade,
  action_type public.project_action_type not null,
  status public.project_action_status not null default 'open',
  title_zh text not null,
  title_en text not null,
  instructions_zh text not null default '',
  instructions_en text not null default '',
  payload jsonb not null default '{}'::jsonb,
  response jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists project_action_items_client_status_idx
  on public.project_action_items (client_id, status, created_at desc);
create index if not exists project_action_items_project_idx
  on public.project_action_items (project_id, created_at desc);

drop trigger if exists project_action_items_set_updated_at on public.project_action_items;
create trigger project_action_items_set_updated_at
  before update on public.project_action_items
  for each row execute function public.set_updated_at();

-- 9. Stage-Linked Project Notes (Structured messages, NOT live chat bubbles)
create table if not exists public.project_notes (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.video_projects(id) on delete cascade,
  author_user_id uuid references auth.users(id) on delete set null,
  author_side public.message_sender_side not null,
  author_name text not null default '',
  stage text not null default 'general',
  timecode text,
  body text not null,
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists project_notes_project_created_idx
  on public.project_notes (project_id, created_at desc);

-- 10. Auditable Electronic Consents (Likeness / Voice / Terms / Reuse / Showcase)
create table if not exists public.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id text references public.video_projects(id) on delete set null,
  avatar_profile_id uuid references public.avatar_profiles(id) on delete set null,
  consent_type text not null,
  terms_version text not null,
  signer_name text not null default '',
  asset_refs jsonb not null default '[]'::jsonb,
  accepted boolean not null default true,
  accepted_at timestamptz not null default timezone('utc', now()),
  revoked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists consent_records_user_idx
  on public.consent_records (user_id, accepted_at desc);

-- 11. Security Definer Helper & Atomic Entitlement RPCs
create or replace function public.can_access_video_project(target_project_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.video_projects vp
    where vp.id = target_project_id
      and (
        vp.client_id = auth.uid()
        or public.has_team_permission('orders:view_all')
        or (
          public.has_team_permission('production:work')
          and vp.assigned_member_id = public.current_team_member_id()
        )
      )
  );
$$;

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
set search_path = public
as $$
begin
  if target_user_id is null then
    return;
  end if;
  if target_user_id <> auth.uid() and not public.has_team_permission('orders:view_all') then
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

create or replace function public.grant_order_entitlements(
  p_user_id uuid,
  p_order_id text,
  p_grants jsonb,
  p_actor_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  item jsonb;
  v_type public.entitlement_type;
  v_qty integer;
  v_effective timestamptz;
  v_expires timestamptz;
  v_key text;
  v_bucket_id uuid;
  v_idx integer := 0;
  v_inserted integer := 0;
begin
  if p_user_id is null or p_grants is null or jsonb_typeof(p_grants) <> 'array' then
    return 0;
  end if;
  if auth.uid() is not null
     and auth.uid() <> p_user_id
     and not public.has_team_permission('orders:view_all') then
    raise exception 'forbidden';
  end if;

  for item in select * from jsonb_array_elements(p_grants)
  loop
    v_idx := v_idx + 1;
    v_type := (item->>'type')::public.entitlement_type;
    v_qty := coalesce((item->>'quantity')::integer, 0);
    if v_qty <= 0 then
      continue;
    end if;

    v_effective := coalesce((item->>'effectiveAt')::timestamptz, timezone('utc', now()));
    v_expires := (item->>'expiresAt')::timestamptz;
    v_key := coalesce(
      nullif(item->>'idempotencyKey', ''),
      coalesce(p_order_id, 'manual') || ':' || v_type::text || ':' || v_idx::text
    );

    insert into public.entitlement_buckets (
      user_id,
      source_order_id,
      entitlement_type,
      granted_qty,
      effective_at,
      expires_at,
      idempotency_key,
      metadata
    )
    values (
      p_user_id,
      p_order_id,
      v_type,
      v_qty,
      v_effective,
      v_expires,
      v_key,
      coalesce(item->'metadata', '{}'::jsonb)
    )
    on conflict (idempotency_key) do nothing
    returning id into v_bucket_id;

    if v_bucket_id is not null then
      v_inserted := v_inserted + 1;
      insert into public.entitlement_ledger (
        user_id,
        bucket_id,
        source_order_id,
        entitlement_type,
        event_type,
        delta,
        note,
        actor_user_id,
        idempotency_key
      )
      values (
        p_user_id,
        v_bucket_id,
        p_order_id,
        v_type,
        'grant',
        v_qty,
        coalesce(item->>'note', 'Order entitlement granted'),
        coalesce(p_actor_id, auth.uid()),
        'ledger:' || v_key
      )
      on conflict (idempotency_key) do nothing;
    end if;
  end loop;

  return v_inserted;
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
set search_path = public
as $$
declare
  v_project public.video_projects%rowtype;
  v_bucket public.entitlement_buckets%rowtype;
  v_script_bucket public.entitlement_buckets%rowtype;
  v_now timestamptz := timezone('utc', now());
begin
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
set search_path = public
as $$
declare
  v_project public.video_projects%rowtype;
  v_now timestamptz := timezone('utc', now());
begin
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
set search_path = public
as $$
declare
  v_project public.video_projects%rowtype;
begin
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

-- 12. Strict Row Level Security (RLS)
alter table public.entitlement_buckets enable row level security;
alter table public.entitlement_ledger enable row level security;
alter table public.brand_profiles enable row level security;
alter table public.avatar_profiles enable row level security;
alter table public.video_projects enable row level security;
alter table public.avatar_candidate_sets enable row level security;
alter table public.project_action_items enable row level security;
alter table public.project_notes enable row level security;
alter table public.consent_records enable row level security;

-- Entitlement Buckets & Ledger
drop policy if exists entitlement_buckets_select on public.entitlement_buckets;
create policy entitlement_buckets_select on public.entitlement_buckets
  for select using (
    user_id = auth.uid() or public.has_team_permission('orders:view_all')
  );

drop policy if exists entitlement_buckets_admin_write on public.entitlement_buckets;
create policy entitlement_buckets_admin_write on public.entitlement_buckets
  for all using (public.has_team_permission('team:manage'))
  with check (public.has_team_permission('team:manage'));

drop policy if exists entitlement_ledger_select on public.entitlement_ledger;
create policy entitlement_ledger_select on public.entitlement_ledger
  for select using (
    user_id = auth.uid() or public.has_team_permission('orders:view_all')
  );

drop policy if exists entitlement_ledger_admin_insert on public.entitlement_ledger;
create policy entitlement_ledger_admin_insert on public.entitlement_ledger
  for insert with check (public.has_team_permission('team:manage'));

-- Brand Profiles
drop policy if exists brand_profiles_select on public.brand_profiles;
create policy brand_profiles_select on public.brand_profiles
  for select using (
    user_id = auth.uid() or public.is_active_team_member()
  );

drop policy if exists brand_profiles_owner_write on public.brand_profiles;
create policy brand_profiles_owner_write on public.brand_profiles
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Avatar Profiles
drop policy if exists avatar_profiles_select on public.avatar_profiles;
create policy avatar_profiles_select on public.avatar_profiles
  for select using (
    user_id = auth.uid() or public.is_active_team_member()
  );

drop policy if exists avatar_profiles_owner_insert on public.avatar_profiles;
create policy avatar_profiles_owner_insert on public.avatar_profiles
  for insert with check (user_id = auth.uid() or public.has_team_permission('production:work'));

drop policy if exists avatar_profiles_update on public.avatar_profiles;
create policy avatar_profiles_update on public.avatar_profiles
  for update using (
    user_id = auth.uid() or public.has_team_permission('production:work')
  )
  with check (
    user_id = auth.uid() or public.has_team_permission('production:work')
  );

-- Video Projects
drop policy if exists video_projects_select on public.video_projects;
create policy video_projects_select on public.video_projects
  for select using (public.can_access_video_project(id));

drop policy if exists video_projects_client_insert on public.video_projects;
create policy video_projects_client_insert on public.video_projects
  for insert with check (client_id = auth.uid());

drop policy if exists video_projects_update on public.video_projects;
create policy video_projects_update on public.video_projects
  for update using (public.can_access_video_project(id))
  with check (public.can_access_video_project(id));

-- Avatar Candidate Sets
drop policy if exists avatar_candidate_sets_select on public.avatar_candidate_sets;
create policy avatar_candidate_sets_select on public.avatar_candidate_sets
  for select using (
    (client_id = auth.uid() and is_published = true)
    or (public.can_access_video_project(project_id) and public.is_active_team_member())
  );

drop policy if exists avatar_candidate_sets_staff_insert on public.avatar_candidate_sets;
create policy avatar_candidate_sets_staff_insert on public.avatar_candidate_sets
  for insert with check (
    public.has_team_permission('production:work')
    and public.can_access_video_project(project_id)
  );

drop policy if exists avatar_candidate_sets_update on public.avatar_candidate_sets;
create policy avatar_candidate_sets_update on public.avatar_candidate_sets
  for update using (
    (client_id = auth.uid() and is_published = true)
    or (public.has_team_permission('production:work') and public.can_access_video_project(project_id))
  )
  with check (
    (client_id = auth.uid() and is_published = true)
    or (public.has_team_permission('production:work') and public.can_access_video_project(project_id))
  );

-- Project Action Items
drop policy if exists project_action_items_select on public.project_action_items;
create policy project_action_items_select on public.project_action_items
  for select using (public.can_access_video_project(project_id));

drop policy if exists project_action_items_insert on public.project_action_items;
create policy project_action_items_insert on public.project_action_items
  for insert with check (
    public.has_team_permission('production:work')
    and public.can_access_video_project(project_id)
  );

drop policy if exists project_action_items_update on public.project_action_items;
create policy project_action_items_update on public.project_action_items
  for update using (public.can_access_video_project(project_id))
  with check (public.can_access_video_project(project_id));

-- Project Notes
drop policy if exists project_notes_select on public.project_notes;
create policy project_notes_select on public.project_notes
  for select using (public.can_access_video_project(project_id));

drop policy if exists project_notes_insert on public.project_notes;
create policy project_notes_insert on public.project_notes
  for insert with check (public.can_access_video_project(project_id));

-- Consent Records
drop policy if exists consent_records_select on public.consent_records;
create policy consent_records_select on public.consent_records
  for select using (
    user_id = auth.uid() or public.has_team_permission('orders:view_all')
  );

drop policy if exists consent_records_insert on public.consent_records;
create policy consent_records_insert on public.consent_records
  for insert with check (user_id = auth.uid());

-- 13. Explicit Least-Privilege Grants
grant select, insert, update, delete on
  public.entitlement_buckets,
  public.entitlement_ledger,
  public.brand_profiles,
  public.avatar_profiles,
  public.video_projects,
  public.avatar_candidate_sets,
  public.project_action_items,
  public.project_notes,
  public.consent_records
to authenticated;

grant all on
  public.entitlement_buckets,
  public.entitlement_ledger,
  public.brand_profiles,
  public.avatar_profiles,
  public.video_projects,
  public.avatar_candidate_sets,
  public.project_action_items,
  public.project_notes,
  public.consent_records
to service_role;

grant execute on function
  public.can_access_video_project(text),
  public.get_my_entitlement_summary(uuid),
  public.grant_order_entitlements(uuid, text, jsonb, uuid),
  public.reserve_project_entitlement(text, public.entitlement_type, public.entitlement_type),
  public.consume_project_entitlement(text),
  public.release_project_entitlement(text, text)
to authenticated, service_role;

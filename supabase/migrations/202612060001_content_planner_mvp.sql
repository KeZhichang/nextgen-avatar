-- NextGen Avatar: AI Content Planner MVP (Additive Only)
-- Does not alter any existing V6 tables, pricing, entitlements, or production workflows.

create table if not exists public.planner_ai_settings (
  id text primary key default 'default',
  provider text not null default 'zhixin',
  base_url text not null default 'https://zx.token6688.com/v1',
  default_model text not null default 'deepseek-v4.1-flash',
  fast_model text not null default 'deepseek-v4.1-flash',
  enabled boolean not null default true,
  allow_website_fetch boolean not null default true,
  updated_by text,
  updated_at timestamptz not null default now()
);

insert into public.planner_ai_settings (id)
values ('default')
on conflict (id) do nothing;

create table if not exists public.planner_business_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role_label text not null default '',
  website_url text not null default '',
  description text not null default '',
  services jsonb not null default '[]'::jsonb,
  audiences jsonb not null default '[]'::jsonb,
  goals jsonb not null default '[]'::jsonb,
  tone text not null default 'conversational',
  market text not null default '',
  language text not null default 'zh-CN',
  brand_notes text not null default '',
  website_evidence jsonb not null default '[]'::jsonb,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);

create table if not exists public.planner_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid references public.planner_business_profiles (id) on delete set null,
  period_label text not null default '',
  focus_note text not null default '',
  language text not null default 'zh-CN',
  items jsonb not null default '[]'::jsonb,
  status text not null default 'ready',
  model_used text not null default '',
  usage_tokens integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_planner_plans_user_created
  on public.planner_plans (user_id, created_at desc);

create table if not exists public.planner_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  action text not null,
  provider text not null,
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  latency_ms integer not null default 0,
  status text not null default 'ok',
  error_code text,
  created_at timestamptz not null default now()
);

create index if not exists idx_planner_usage_logs_created
  on public.planner_usage_logs (created_at desc);

alter table public.planner_ai_settings enable row level security;
alter table public.planner_business_profiles enable row level security;
alter table public.planner_plans enable row level security;
alter table public.planner_usage_logs enable row level security;

-- AI settings: authenticated users can read non-secret routing config; admins write via service role or team check
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'planner_ai_settings' and policyname = 'planner_ai_settings_read_authenticated'
  ) then
    create policy planner_ai_settings_read_authenticated
      on public.planner_ai_settings for select
      to authenticated
      using (true);
  end if;
end $$;

-- Business profiles: strict owner isolation
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'planner_business_profiles' and policyname = 'planner_business_profiles_owner_all'
  ) then
    create policy planner_business_profiles_owner_all
      on public.planner_business_profiles for all
      to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

-- Content plans: strict owner isolation
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'planner_plans' and policyname = 'planner_plans_owner_all'
  ) then
    create policy planner_plans_owner_all
      on public.planner_plans for all
      to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

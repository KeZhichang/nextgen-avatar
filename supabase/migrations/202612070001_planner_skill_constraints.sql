-- NextGen Avatar: AI Content Planner Skill Constraints & Pacing Config (Additive Only)
-- Stores configurable video duration/speaking pace on planner_ai_settings
-- and isolates private Skill prompts in planner_skill_configs (service_role only).

alter table public.planner_ai_settings
  add column if not exists default_duration_sec integer not null default 45,
  add column if not exists en_wpm_min integer not null default 170,
  add column if not exists en_wpm_max integer not null default 190,
  add column if not exists zh_cpm_min integer not null default 250,
  add column if not exists zh_cpm_max integer not null default 285,
  add column if not exists skill_enabled boolean not null default true,
  add column if not exists apply_skill_to_rewrite boolean not null default false;

create table if not exists public.planner_skill_configs (
  id text primary key default 'default',
  name text not null default 'ai-content-planner-v3',
  source_type text not null default 'builtin',
  files jsonb not null default '[]'::jsonb,
  active_prompt text not null default '',
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.planner_skill_configs enable row level security;

-- Intentionally NO authenticated SELECT policy on planner_skill_configs:
-- proprietary Skill constraints are read and updated exclusively via service_role on the server.

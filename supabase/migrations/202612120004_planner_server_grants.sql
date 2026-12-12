begin;

-- The planner API reads both settings tables and saves them with upserts.
-- Keep private Skill content and the usage log behind the server API.
grant select, insert, update on public.planner_ai_settings, public.planner_skill_configs to service_role;
grant select, insert on public.planner_usage_logs to service_role;

notify pgrst, 'reload schema';
commit;

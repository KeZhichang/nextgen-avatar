-- Staff review is optional. Revocation applies to a specific submitted video
-- and its avatar; it is recorded separately from the original consent evidence.
create table if not exists public.authorization_video_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.video_projects(id) on delete restrict,
  client_id uuid not null references public.profiles(id) on delete restrict,
  avatar_profile_id uuid references public.avatar_profiles(id) on delete restrict,
  video_file_id text not null,
  decision text not null check (decision in ('reviewed', 'revoked')),
  reason text not null default '',
  acted_by uuid not null references auth.users(id) on delete restrict,
  acted_at timestamptz not null default now()
);

create index if not exists authorization_video_reviews_project_idx
  on public.authorization_video_reviews(project_id, acted_at desc);
create index if not exists authorization_video_reviews_client_idx
  on public.authorization_video_reviews(client_id, acted_at desc);

alter table public.authorization_video_reviews enable row level security;
drop policy if exists authorization_video_reviews_read on public.authorization_video_reviews;
create policy authorization_video_reviews_read on public.authorization_video_reviews
  for select to authenticated using (
    client_id = auth.uid() or public.has_team_permission('orders:view_all')
  );
grant select on public.authorization_video_reviews to authenticated;

create or replace function public.review_authorization_video(
  p_project_id text, p_video_file_id text, p_decision text, p_reason text default ''
) returns public.authorization_video_reviews
language plpgsql security definer set search_path = public
as $$
declare
  v_project public.video_projects%rowtype;
  v_file_id text;
  v_review public.authorization_video_reviews%rowtype;
begin
  if not public.is_active_team_admin() then
    raise exception 'admin_permission_required';
  end if;
  if p_decision not in ('reviewed', 'revoked') then
    raise exception 'invalid_review_decision';
  end if;
  if p_decision = 'revoked' and length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'revocation_reason_required';
  end if;
  if length(coalesce(p_reason, '')) > 1000 then
    raise exception 'revocation_reason_too_long';
  end if;
  select * into v_project from public.video_projects where id = p_project_id for update;
  if not found then raise exception 'project_not_found'; end if;
  v_file_id := nullif(v_project.raw_materials->'authorizationVideo'->>'fileId', '');
  if v_file_id is null then raise exception 'authorization_video_not_found'; end if;
  if v_file_id is distinct from p_video_file_id then raise exception 'authorization_video_changed'; end if;
  if exists (
    select 1 from public.authorization_video_reviews
    where client_id = v_project.client_id and video_file_id = v_file_id and decision = 'revoked'
  ) then raise exception 'authorization_already_revoked'; end if;

  insert into public.authorization_video_reviews
    (project_id, client_id, avatar_profile_id, video_file_id, decision, reason, acted_by)
  values
    (v_project.id, v_project.client_id, v_project.avatar_profile_id, v_file_id,
     p_decision, trim(coalesce(p_reason, '')), auth.uid())
  returning * into v_review;

  if p_decision = 'revoked' then
    update public.consent_records set revoked_at = coalesce(revoked_at, now())
    where user_id = v_project.client_id
      and (project_id = v_project.id or
        (v_project.avatar_profile_id is not null and avatar_profile_id = v_project.avatar_profile_id))
      and consent_type in ('likeness_voice_processing', 'digital_avatar_creation', 'future_reuse', 'public_showcase')
      and accepted and revoked_at is null;
  end if;
  return v_review;
end;
$$;
revoke execute on function public.review_authorization_video(text, text, text, text) from public, anon;
grant execute on function public.review_authorization_video(text, text, text, text) to authenticated;

-- A revoked authorization cannot be submitted again or advanced in production.
-- Keep drafts editable so the customer can provide new authorization material.
create or replace function public.guard_revoked_video_authorization()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.status not in ('draft', 'payment_required', 'cancelled')
     and (new.status is distinct from old.status or new.submitted_at is distinct from old.submitted_at
          or new.deliveries is distinct from old.deliveries)
     and exists (
       select 1 from public.authorization_video_reviews r
       where r.client_id = new.client_id and r.decision = 'revoked'
         and (
           r.video_file_id = new.raw_materials->'authorizationVideo'->>'fileId'
           or (r.avatar_profile_id is not null and r.avatar_profile_id = new.avatar_profile_id)
         )
     ) then
    raise exception 'authorization_revoked';
  end if;
  return new;
end;
$$;
drop trigger if exists video_projects_guard_revoked_authorization on public.video_projects;
create trigger video_projects_guard_revoked_authorization
  before update on public.video_projects
  for each row execute function public.guard_revoked_video_authorization();

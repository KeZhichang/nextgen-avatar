begin;

-- Public signup creates a profile only. Existing team bindings are untouched.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_locale public.app_locale := 'en';
  v_name text;
begin
  if (new.raw_user_meta_data ->> 'preferred_locale') = 'zh' then
    v_locale := 'zh';
  end if;

  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );

  insert into public.profiles (id, email, full_name, avatar_url, preferred_locale)
  values (
    new.id,
    coalesce(new.email, ''),
    v_name,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
    ),
    v_locale
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end,
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url);

  return new;
end;
$$;

create table if not exists public.team_invitations (
  member_id uuid primary key references public.team_members(id) on delete cascade,
  token_hash bytea not null unique,
  expires_at timestamptz not null
);
alter table public.team_invitations enable row level security;
revoke all on public.team_invitations from public, anon, authenticated;

create or replace function public.invalidate_team_invite()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.team_invitations where member_id = old.id;
  return new;
end;
$$;
revoke all on function public.invalidate_team_invite() from public, anon, authenticated;
drop trigger if exists invalidate_team_invite on public.team_members;
create trigger invalidate_team_invite after update of active, role_id, email, user_id
on public.team_members for each row execute function public.invalidate_team_invite();

create or replace function public.issue_team_invite(p_email text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_member uuid;
  v_token text;
begin
  if auth.uid() is null or not public.has_team_permission('team:manage') then
    raise exception 'permission_denied';
  end if;
  select id into v_member from public.team_members
    where lower(email) = lower(trim(p_email)) and active and user_id is null for update;
  if not found then raise exception 'member_not_pending'; end if;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.team_invitations(member_id, token_hash, expires_at)
    values (v_member, sha256(convert_to(v_token, 'UTF8')), now() + interval '24 hours')
    on conflict (member_id) do update
    set token_hash = excluded.token_hash, expires_at = excluded.expires_at;
  return v_token;
end;
$$;
revoke all on function public.issue_team_invite(text) from public, anon, authenticated;
grant execute on function public.issue_team_invite(text) to authenticated;

-- Only the server can resolve an unexpired token to a fixed email.
create or replace function public.inspect_team_invite(p_token text)
returns table(email text, member_name text, registered boolean)
language sql stable security definer set search_path = ''
as $$
  select m.email, m.name, exists(select 1 from auth.users u where lower(u.email) = lower(m.email))
    from public.team_members m join public.team_invitations i on m.id = i.member_id
    where i.token_hash = sha256(convert_to(p_token, 'UTF8')) and i.expires_at > now()
      and m.active and m.user_id is null;
$$;
revoke all on function public.inspect_team_invite(text) from public, anon, authenticated;
grant execute on function public.inspect_team_invite(text) to service_role;

-- Serialize issue/claim/disable on the member row, then recheck the current digest.
create or replace function public.accept_team_invite(p_token text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_member uuid;
begin
  select m.id into v_member from public.team_members m
    join auth.users u on u.id = v_user and lower(u.email) = lower(m.email)
    where u.email_confirmed_at is not null and m.active and m.user_id is null
    for update of m;
  if not found then return false; end if;
  update public.team_members set user_id = v_user
    where id = v_member and active and user_id is null and exists (
      select 1 from public.team_invitations i where i.member_id = v_member
        and i.token_hash = sha256(convert_to(p_token, 'UTF8')) and i.expires_at > clock_timestamp()
    );
  return found;
end;
$$;
revoke all on function public.accept_team_invite(text) from public, anon, authenticated;
grant execute on function public.accept_team_invite(text) to authenticated;
notify pgrst, 'reload schema';
commit;

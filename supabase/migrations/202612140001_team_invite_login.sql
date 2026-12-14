begin;

-- Reuse all existing expiry, revocation and email checks. Never expose a
-- credential or allow clients to look up arbitrary email addresses.
create or replace function public.inspect_team_invite_login(p_token text)
returns table(email text, member_name text, registered boolean, needs_google boolean)
language sql stable security definer set search_path = ''
as $$
  select invite.email, invite.member_name, invite.registered, exists (
    select 1 from auth.users u
    join auth.identities i on i.user_id = u.id and i.provider = 'google'
    where lower(u.email) = lower(invite.email)
      and u.email_confirmed_at is not null
      and nullif(u.encrypted_password, '') is null
  )
  from public.inspect_team_invite(p_token) invite;
$$;
revoke all on function public.inspect_team_invite_login(text) from public, anon, authenticated;
grant execute on function public.inspect_team_invite_login(text) to service_role;

commit;

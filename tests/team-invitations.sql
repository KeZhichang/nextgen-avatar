-- Run only on a test database with an active administrator. All fixtures roll back.
begin;
do $$
declare
  admin_id uuid;
  new_id uuid := gen_random_uuid();
  pending_id uuid;
  test_email text := 'invite-' || new_id::text || '@example.com';
  token1 text;
  token2 text;
begin
  select user_id into strict admin_id from public.team_members where active and role_id='admin' and user_id is not null limit 1;
  insert into public.team_members(name,email,role_id) values ('Invitation test',test_email,'producer') returning id into pending_id;
  insert into auth.users(id,email,email_confirmed_at) values (new_id,test_email,now());
  if exists(select 1 from public.team_members where id=pending_id and user_id is not null) then raise exception 'public signup bound a team role'; end if;
  perform set_config('request.jwt.claim.sub',new_id::text,true);
  begin
    perform public.issue_team_invite(test_email);
    raise exception 'unauthorized issuer';
  exception when raise_exception then
    if sqlerrm <> 'permission_denied' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  token1 := public.issue_team_invite(test_email);
  token2 := public.issue_team_invite(test_email);
  if has_function_privilege('anon','public.inspect_team_invite_login(text)','execute')
    or has_function_privilege('authenticated','public.inspect_team_invite_login(text)','execute')
    or not has_function_privilege('service_role','public.inspect_team_invite_login(text)','execute')
    then raise exception 'invite inspection permissions'; end if;
  if exists(select 1 from public.inspect_team_invite_login(token1)) then raise exception 'replaced invite detected'; end if;
  if not exists(select 1 from public.inspect_team_invite_login(token2) where registered and not needs_google)
    then raise exception 'non-google account misclassified'; end if;
  insert into auth.identities(user_id,provider_id,provider,identity_data)
    values (new_id,new_id::text,'google',jsonb_build_object('sub',new_id::text,'email',test_email));
  if not exists(select 1 from public.inspect_team_invite_login(token2) where registered and needs_google)
    then raise exception 'google verification missing'; end if;
  update auth.users set encrypted_password='fixture-only' where id=new_id;
  if not exists(select 1 from public.inspect_team_invite_login(token2) where registered and not needs_google)
    then raise exception 'existing password ignored'; end if;
  if exists(select 1 from public.inspect_team_invite(token1)) then raise exception 'previous token valid'; end if;
  if public.accept_team_invite(token2) then raise exception 'mismatched account accepted'; end if;
  update public.team_members set active=false where id=pending_id;
  update public.team_members set active=true where id=pending_id;
  if exists(select 1 from public.inspect_team_invite(token2)) then raise exception 'revoked token valid'; end if;
  token1 := public.issue_team_invite(test_email);
  update public.team_invitations set expires_at=now()-interval '1 minute' where member_id=pending_id;
  if exists(select 1 from public.inspect_team_invite(token1)) then raise exception 'expired token valid'; end if;
  if exists(select 1 from public.inspect_team_invite_login(token1)) then raise exception 'expired invite detected'; end if;
  token2 := public.issue_team_invite(test_email);
  if not exists(select 1 from public.inspect_team_invite(token2) where registered) then raise exception 'existing account not detected'; end if;
  perform set_config('request.jwt.claim.sub',new_id::text,true);
  if not public.accept_team_invite(token2) or public.accept_team_invite(token2) then raise exception 'single use failed'; end if;
  if exists(select 1 from public.team_invitations where member_id=pending_id) then raise exception 'invite remained after acceptance'; end if;
  if exists(select 1 from public.inspect_team_invite_login(token2)) then raise exception 'used invite detected'; end if;
end;
$$;
rollback;

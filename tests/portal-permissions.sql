-- Isolated test database only. No real accounts, mail or external payments.
begin;
do $$
declare
  customer uuid := gen_random_uuid();
  manager uuid := gen_random_uuid();
  member uuid := gen_random_uuid();
begin
  if exists (
    select 1 from pg_proc p where pronamespace = 'public'::regnamespace
      and proname in ('reserve_project_entitlement', 'consume_project_entitlement',
        'release_project_entitlement', 'is_repeat_customer', 'get_my_entitlement_summary')
      and has_function_privilege('anon',p.oid,'execute')
  ) then raise exception 'unexpected anonymous RPC access'; end if;
  if has_table_privilege('authenticated','public.orders','truncate,trigger,references')
    or has_table_privilege('anon','public.orders','truncate,trigger,references')
    or has_column_privilege('authenticated','public.orders','amount_cents','update')
    or has_column_privilege('authenticated','public.orders','stripe_checkout_session_id','update')
    or has_column_privilege('authenticated','public.orders','video_credits_total','update')
    then raise exception 'excessive order privileges'; end if;
  insert into auth.users(id,email,email_confirmed_at)
    values (customer,customer||'@example.com',now()),(manager,manager||'@example.com',now());
  insert into public.team_roles(id,name_zh,name_en,locked) values ('qa_manager','QA','QA',true);
  insert into public.team_members(id,user_id,email,role_id,name)
    values (member,manager,manager||'@example.com','qa_manager','QA');
  insert into public.orders(id,client_id,video_credits_total,amount_cents)
    values ('qa-order',customer,2,100);
  insert into public.video_projects(id,client_id,content_spec)
    values ('qa-deliver',customer,'{"entryMode":"own_script"}'),('qa-release',customer,'{}');
  insert into public.entitlement_buckets(user_id,entitlement_type,granted_qty,idempotency_key)
    values (customer,'presenter',2,'qa-credits');
  perform set_config('qa.customer',customer::text,true);
  perform set_config('qa.manager',manager::text,true);
  perform set_config('qa.member',member::text,true);
end $$;

set local role anon;
select id from public.plans limit 1;
select id from public.addons limit 1;
set local role authenticated;
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claim.sub',current_setting('qa.customer'),true);
do $$
begin
  insert into public.planner_business_profiles(user_id,role_label) values(auth.uid(),'v1');
  insert into public.planner_business_profiles(user_id,role_label) values(auth.uid(),'v2')
    on conflict(user_id) do update set role_label=excluded.role_label;
  if not exists(select from public.planner_business_profiles where user_id=auth.uid() and role_label='v2')
    then raise exception 'profile not saved'; end if;
  if not public.is_repeat_customer() then raise exception 'repeat customer lookup failed'; end if;
  update public.orders set title_en='test title',status='producing' where id='qa-order';
  if not found then raise exception 'client update missed'; end if;
  begin
    update public.orders set assigned_member_id=current_setting('qa.member')::uuid where id='qa-order';
    raise exception 'client assignment permitted';
  exception when insufficient_privilege then null; end;
  begin
    update public.orders set video_credits_used=1 where id='qa-order';
    raise exception 'client delivery permitted';
  exception when insufficient_privilege then null; end;
  begin
    update public.orders set status='completed' where id='qa-order';
    raise exception 'client skipped review';
  exception when insufficient_privilege then null; end;
  perform public.submit_video_project('qa-deliver',null,
    '[{"consentType":"likeness_voice_processing","accepted":true},{"consentType":"digital_avatar_creation","accepted":true},{"consentType":"service_terms","accepted":true}]',
    'Test Signer','test');
  perform public.reserve_project_entitlement('qa-deliver','presenter');
  perform public.reserve_project_entitlement('qa-release','presenter');
  if not exists(select from public.get_my_entitlement_summary() where reserved_qty=2) then
    raise exception 'reservation mismatch'; end if;
end $$;

select set_config('request.jwt.claim.sub',current_setting('qa.manager'),true);
do $$
begin
  if exists(select from public.planner_business_profiles where user_id=current_setting('qa.customer')::uuid)
    then raise exception 'profile isolation failed'; end if;
  if public.is_repeat_customer(current_setting('qa.customer')::uuid) then raise exception 'wrong user lookup'; end if;
  update public.orders set assigned_member_id=current_setting('qa.member')::uuid,status='waiting_confirm' where id='qa-order';
  if not found then raise exception 'assignment missed'; end if;
  if not public.consume_project_entitlement('qa-deliver') then raise exception 'delivery failed'; end if;
  if public.consume_project_entitlement('qa-deliver') then raise exception 'duplicate delivery'; end if;
  if not public.release_project_entitlement('qa-release') then raise exception 'release failed'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.customer'),true);
update public.orders set status='revision',latest_revision_note='QA' where id='qa-order';
select set_config('request.jwt.claim.sub',current_setting('qa.manager'),true);
update public.orders set status='approved',latest_revision_note=null,video_credits_used=1 where id='qa-order';
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('request.jwt.claim.sub','',true);
do $$
begin
  if not public.is_repeat_customer(current_setting('qa.customer')::uuid) then raise exception 'service lookup failed'; end if;
  update public.orders set receipt_url='https://example.com/qa' where id='qa-order' and video_credits_used=1;
  if not found then raise exception 'service write missed'; end if;
end $$;
rollback;

-- Run after the foundation migration inside a transaction that is rolled back.
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
do $test$
declare u uuid; tok uuid; ok boolean; n integer; cutoff timestamptz := now() + interval '30 days';
begin
  select id into u from public.profiles limit 1;
  if u is null then raise exception 'test requires an existing profile'; end if;
  if has_function_privilege('authenticated', 'public.grant_order_entitlements(uuid,text,jsonb,uuid)', 'execute') then raise exception 'unsafe grant privilege'; end if;
  tok := public.reserve_stripe_checkout(u, 'subscription');
  begin
    perform public.reserve_stripe_checkout(u, 'subscription');
    raise exception 'duplicate checkout allowed';
  exception when others then
    if sqlerrm <> 'checkout_in_progress' then raise; end if;
  end;
  update public.stripe_checkout_attempts set status='released' where user_id=u and kind='subscription';
  insert into public.stripe_checkout_attempts(user_id,kind,token,status,stripe_checkout_session_id,expires_at)
    values (u,'trial',gen_random_uuid(),'pending','cs_test_sql_rollback',now()+interval '1 hour');
  insert into public.stripe_checkout_acceptances(stripe_checkout_session_id,user_id,price_id,terms_version,disclosures)
    values ('cs_test_sql_rollback',u,'price_sql_rollback','test','{}');
  perform public.record_stripe_paid_trial(u,'cs_test_sql_rollback',3900);
  perform public.record_stripe_paid_trial(u,'cs_test_sql_rollback',3900);
  insert into public.video_projects(id,client_id,entitlement_type,entitlement_bucket_id)
    select 'test-trial-sql-rollback',u,'trial',id from public.entitlement_buckets where idempotency_key='stripe-trial:cs_test_sql_rollback';
  if not exists (select 1 from public.video_projects where id='test-trial-sql-rollback' and video_style='cinematic') then raise exception 'trial style incorrect'; end if;
  update public.video_projects set video_style='presenter' where id='test-trial-sql-rollback';
  if not exists (select 1 from public.video_projects where id='test-trial-sql-rollback' and video_style='cinematic') then raise exception 'trial style bypass'; end if;
  select count(*) into n from public.entitlement_buckets where idempotency_key='stripe-trial:cs_test_sql_rollback';
  if n <> 1 then raise exception 'trial grant is not idempotent'; end if;
  insert into public.stripe_billing_customers(user_id,stripe_customer_id) values(u,'cus_sql_rollback');
  perform public.sync_stripe_subscription('sub_sql_rollback',u,'cus_sql_rollback','active',cutoff,null);
  ok := public.record_stripe_paid_invoice('in_sql_rollback','sub_sql_rollback',u,'price_sql_rollback','presenter',12,now(),cutoff);
  if not ok then raise exception 'invoice not granted'; end if;
  ok := public.record_stripe_paid_invoice('in_sql_rollback','sub_sql_rollback',u,'price_sql_rollback','presenter',12,now(),cutoff);
  if ok then raise exception 'invoice grant is not idempotent'; end if;
  perform public.sync_stripe_subscription('sub_sql_rollback',u,'cus_sql_rollback','active',cutoff,cutoff);
  if not exists (select 1 from public.entitlement_buckets where idempotency_key='stripe-invoice:in_sql_rollback' and expires_at=cutoff and granted_qty=12) then raise exception 'cancel cutoff incorrect'; end if;
  perform public.sync_stripe_subscription('sub_sql_rollback',u,'cus_sql_rollback','active',cutoff,null);
  if not exists (select 1 from public.entitlement_buckets where idempotency_key='stripe-invoice:in_sql_rollback' and expires_at=cutoff + interval '3 months') then raise exception 'cancel reversal incorrect'; end if;
end $test$;
rollback;

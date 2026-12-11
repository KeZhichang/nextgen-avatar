-- Run after migration inside a transaction, with rollback.
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $test$
declare u uuid; t uuid; q jsonb; n integer;
begin
 select id into u from public.profiles limit 1;
 if u is null then raise exception 'missing test profile'; end if;
 insert into public.stripe_billing_subscriptions(stripe_subscription_id,user_id,stripe_customer_id,status) values('sub_addon_rollback',u,'cus_addon_rollback','active');
 insert into public.video_projects(id,client_id,content_spec) values('addon_sql_rollback',u,'{"durationSeconds":75,"entryMode":"own_script","scriptOption":"supplied"}');
 insert into public.entitlement_buckets(user_id,entitlement_type,granted_qty,metadata,idempotency_key) values(u,'presenter',1,'{"stripeSubscriptionId":"sub_addon_rollback"}','addon_bucket_rollback');
 q:=public.stripe_project_addon_quote('addon_sql_rollback',u,false);
 if (q->>'dueCents')::integer<>1000 then raise exception 'incorrect addon quote %',q; end if;
 begin
  perform public.reserve_project_entitlement('addon_sql_rollback','presenter');
  raise exception 'unpaid submission accepted';
 exception when others then if sqlerrm<>'addon_payment_required' then raise; end if; end;
 q:=public.reserve_stripe_project_addon('addon_sql_rollback',u); t:=(q->>'token')::uuid;
 update public.stripe_project_addon_attempts set stripe_session_id='cs_test_addon_rollback' where project_id='addon_sql_rollback' and token=t;
 perform public.record_stripe_project_addon('addon_sql_rollback',u,'cs_test_addon_rollback','pi_addon_rollback',1000);
 perform public.record_stripe_project_addon('addon_sql_rollback',u,'cs_test_addon_rollback','pi_addon_rollback',1000);
 select count(*) into n from public.stripe_project_addon_payments where project_id='addon_sql_rollback';
 if n<>1 then raise exception 'payment replay duplicate'; end if;
 perform public.reserve_project_entitlement('addon_sql_rollback','presenter');
 if not exists(select 1 from public.video_projects where id='addon_sql_rollback' and status='submitted') then raise exception 'paid project did not submit'; end if;
 perform public.record_stripe_refund('ch_addon_rollback','addon','cs_test_addon_rollback',u,1000,500);
 if not exists(select 1 from public.stripe_refund_cases where stripe_charge_id='ch_addon_rollback' and status='needs_review') then raise exception 'partial refund missing hold'; end if;
 if not exists(select 1 from public.stripe_project_addon_payments where stripe_session_id='cs_test_addon_rollback' and refunded_cents=500) then raise exception 'addon refund mismatch'; end if;
 insert into public.entitlement_buckets(user_id,entitlement_type,granted_qty,idempotency_key,metadata) values(u,'cinematic',4,'stripe-invoice:in_refund_rollback','{"stripeSubscriptionId":"sub_addon_rollback"}');
 perform public.record_stripe_refund('ch_invoice_rollback','invoice','in_refund_rollback',u,10000,10000);
 perform public.record_stripe_refund('ch_invoice_rollback','invoice','in_refund_rollback',u,10000,10000);
 if not exists(select 1 from public.entitlement_buckets where idempotency_key='stripe-invoice:in_refund_rollback' and revoked_qty=4) then raise exception 'full refund revoke failed'; end if;
 perform public.record_stripe_refund('ch_invoice_rollback','invoice','in_refund_rollback',u,10000,0);
 if not exists(select 1 from public.entitlement_buckets where idempotency_key='stripe-invoice:in_refund_rollback' and revoked_qty=0) then raise exception 'failed refund restore failed'; end if;
 insert into public.video_projects(id,client_id,content_spec) values('refund_hold_rollback',u,'{"durationSeconds":60,"entryMode":"own_script"}');
 begin
  update public.video_projects set status='submitted' where id='refund_hold_rollback';
  raise exception 'refund hold bypassed';
 exception when others then if sqlerrm<>'refund_review_required' then raise; end if; end;


end $test$;
rollback;

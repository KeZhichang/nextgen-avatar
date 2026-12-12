begin;
-- Transaction-only fixtures. No real Stripe request, all rows roll back.
do $$
declare
  u uuid:=gen_random_uuid(); q text:='QUOTE-'||u; s text:='cs_test_'||u; o text;
begin
  perform set_config('request.jwt.claim.role','service_role',true);
  insert into auth.users(id,email,email_confirmed_at) values (u,u||'@example.com',now());
  insert into public.custom_quotes(id,client_email,project_name,amount_cents,video_count)
    values(q,u||'@example.com','QA',100,3);
  begin
    perform public.reserve_quote_checkout(q,u,999,3,null);
    raise exception 'wrong amount accepted';
  exception when raise_exception then
    if sqlerrm <> 'quote_unavailable' then raise; end if;
  end;
  perform public.reserve_quote_checkout(q,u,100,3,null);
  begin
    perform public.reserve_quote_checkout(q,u,100,3,null);
    raise exception 'duplicate attempt accepted';
  exception when raise_exception then
    if sqlerrm <> 'checkout_in_progress' then raise; end if;
  end;
  update public.stripe_quote_checkouts set session_id=s where quote_id=q;
  insert into public.stripe_checkout_acceptances(stripe_checkout_session_id,user_id,price_id,terms_version,disclosures)
    values(s,u,'quote:'||q,'test','{"agreement":true,"scripts":true,"autoRenewal":false}');
  begin
    perform public.record_paid_quote(q,u,s,'pi_'||u,100,9,null);
    raise exception 'wrong count accepted';
  exception when raise_exception then
    if sqlerrm <> 'quote_payment_mismatch' then raise; end if;
  end;
  o:=public.record_paid_quote(q,u,s,'pi_'||u,100,3,null);
  if public.record_paid_quote(q,u,s,'pi_'||u,100,3,null) is distinct from o then raise exception 'duplicate order'; end if;
  if (select status from public.custom_quotes where id=q)<>'paid'
    or (select count(*) from public.orders where custom_quote_id=q and amount_cents=100 and video_credits_total=3)<>1
    or (select sum(available_qty) from public.entitlement_buckets where source_order_id=o and entitlement_type='presenter') is distinct from 3::bigint
    then raise exception 'incorrect fulfillment'; end if;
  perform public.record_stripe_refund('ch_'||u,'quote',s,u,100,50);
  if not exists(select 1 from public.stripe_refund_cases where object_id=s and status='needs_review') then raise exception 'partial refund'; end if;
  perform public.record_stripe_refund('ch_'||u,'quote',s,u,100,100);
  perform public.record_stripe_refund('ch_'||u,'quote',s,u,100,100);
  if not exists(select 1 from public.entitlement_buckets where source_order_id=o and revoked_qty=3 and available_qty=0)
    then raise exception 'refund not applied'; end if;
end; $$;
rollback;

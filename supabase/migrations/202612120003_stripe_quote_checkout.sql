begin;

-- One live payment attempt per saved quote, independent from subscription checkout.
create table if not exists public.stripe_quote_checkouts (
  quote_id text primary key references public.custom_quotes(id) on delete restrict,
  user_id uuid not null references public.profiles(id),
  token uuid not null unique,
  session_id text unique,
  reserved_at timestamptz not null default now()
);
alter table public.stripe_quote_checkouts enable row level security;
revoke all on public.stripe_quote_checkouts from public, anon, authenticated;
grant select, update on public.stripe_quote_checkouts to service_role;

create or replace function public.keep_checkout_quote_terms()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.stripe_quote_checkouts where quote_id=old.id)
    and (row(old.amount_cents,old.video_count,old.project_name,old.client_email,old.expires_at)
      is distinct from row(new.amount_cents,new.video_count,new.project_name,new.client_email,new.expires_at)
      or (old.status is distinct from new.status and not (old.status='open' and new.status='paid' and auth.role()='service_role')))
    then raise exception 'quote_locked'; end if;
  return new;
end; $$;
revoke all on function public.keep_checkout_quote_terms() from public, anon, authenticated;
drop trigger if exists keep_checkout_quote_terms on public.custom_quotes;
create trigger keep_checkout_quote_terms before update on public.custom_quotes
  for each row execute function public.keep_checkout_quote_terms();

create or replace function public.reserve_quote_checkout(
  p_quote text, p_user uuid, p_amount integer, p_count integer, p_expired_session text
) returns uuid language plpgsql security definer set search_path = public as $$
declare q public.custom_quotes%rowtype; a public.stripe_quote_checkouts%rowtype; v_token uuid:=gen_random_uuid();
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'forbidden'; end if;
  select * into q from public.custom_quotes where id=p_quote for update;
  if not found or q.status<>'open' or q.expires_at<=now()
    or q.amount_cents is distinct from p_amount or q.video_count is distinct from p_count
    or not exists(select 1 from auth.users where id=p_user and email_confirmed_at is not null
      and (q.client_email is null or lower(trim(q.client_email))=lower(email)))
    then raise exception 'quote_unavailable'; end if;
  select * into a from public.stripe_quote_checkouts where quote_id=p_quote for update;
  if found and ((a.session_id is not null and a.session_id is distinct from p_expired_session)
    or (a.session_id is null and a.reserved_at>now()-interval '90 seconds'))
    then raise exception 'checkout_in_progress'; end if;
  insert into public.stripe_quote_checkouts(quote_id,user_id,token)
    values(p_quote,p_user,v_token)
    on conflict(quote_id) do update set user_id=p_user,token=v_token,session_id=null,reserved_at=now();
  return v_token;
end; $$;
revoke all on function public.reserve_quote_checkout(text,uuid,integer,integer,text) from public, anon, authenticated;
grant execute on function public.reserve_quote_checkout(text,uuid,integer,integer,text) to service_role;

create or replace function public.record_paid_quote(
  p_quote text, p_user uuid, p_session text, p_intent text, p_amount integer, p_count integer, p_receipt text
) returns text language plpgsql security definer set search_path = public as $$
declare q public.custom_quotes%rowtype; v_order text;
begin
  if coalesce(auth.role(),'') <> 'service_role' then raise exception 'forbidden'; end if;
  select * into q from public.custom_quotes where id=p_quote for update;
  if not found or q.amount_cents is distinct from p_amount or q.video_count is distinct from p_count
    or not exists (select 1 from public.stripe_quote_checkouts a join public.stripe_checkout_acceptances c
        on c.stripe_checkout_session_id=a.session_id and c.user_id=a.user_id
      where a.quote_id=p_quote and a.user_id=p_user and a.session_id=p_session and c.price_id='quote:'||p_quote
        and c.disclosures @> '{"agreement":true,"scripts":true,"autoRenewal":false}'::jsonb)
    then raise exception 'quote_payment_mismatch'; end if;
  select id into v_order from public.orders where stripe_checkout_session_id=p_session
    and custom_quote_id=p_quote and client_id=p_user and stripe_payment_intent_id=p_intent;
  if found then return v_order; end if;
  if q.status<>'open' or nullif(p_intent,'') is null then raise exception 'quote_not_open'; end if;
  v_order:='NGA-Q-'||upper(right(p_session,16));
  insert into public.orders(id,client_id,title_zh,title_en,custom_quote_id,video_credits_total,
    amount_cents,stripe_checkout_session_id,stripe_payment_intent_id,receipt_url)
    values(v_order,p_user,q.project_name,q.project_name,p_quote,p_count,p_amount,p_session,p_intent,p_receipt);
  perform public.grant_order_entitlements(p_user,v_order,jsonb_build_array(jsonb_build_object(
    'type','presenter','quantity',p_count,'idempotencyKey','stripe-quote:'||p_session,
    'note','Paid custom quote','metadata',jsonb_build_object('quoteId',p_quote))),null);
  update public.custom_quotes set status='paid' where id=p_quote;
  return v_order;
end; $$;
revoke all on function public.record_paid_quote(text,uuid,text,text,integer,integer,text) from public, anon, authenticated;
grant execute on function public.record_paid_quote(text,uuid,text,text,integer,integer,text) to service_role;

-- Include one-off quotes in the same full/partial refund reconciliation as other paid credits.
alter table public.stripe_refund_cases drop constraint if exists stripe_refund_cases_object_kind_check;
alter table public.stripe_refund_cases add constraint stripe_refund_cases_object_kind_check
  check(object_kind in ('trial','invoice','addon','quote'));
create or replace function public.record_stripe_refund(p_charge text,p_kind text,p_object text,p_user uuid,p_amount integer,p_refunded integer)
returns void language plpgsql security definer set search_path=public as $$
declare b public.entitlement_buckets%rowtype; prev public.stripe_refund_cases%rowtype; v_auto integer := 0; v_status text; v_available integer := 0; v_used integer := 0;
begin
 if coalesce(auth.role(),'') <> 'service_role' then raise exception 'forbidden'; end if;
 if p_amount<=0 or p_refunded<0 or p_refunded>p_amount or p_kind not in ('trial','invoice','addon','quote') then raise exception 'invalid_refund'; end if;
 perform pg_advisory_xact_lock(hashtextextended('stripe-refund:'||p_charge,0));
 select * into prev from public.stripe_refund_cases where stripe_charge_id=p_charge for update;
 if found and (prev.user_id<>p_user or prev.object_kind<>p_kind or prev.object_id<>p_object or prev.charge_cents<>p_amount) then raise exception 'refund_owner_mismatch'; end if;
 if p_kind='addon' then
   update public.stripe_project_addon_payments set refunded_cents=p_refunded
    where stripe_session_id=p_object and user_id=p_user and amount_cents=p_amount;
   if not found then raise exception 'addon_payment_missing'; end if;
   select count(*) into v_used from public.video_projects where id=(select project_id from public.stripe_project_addon_payments where stripe_session_id=p_object) and status not in ('draft','payment_required');
 else
   select * into b from public.entitlement_buckets where user_id=p_user and idempotency_key=
     (case when p_kind='trial' then 'stripe-trial:'||p_object when p_kind='quote' then 'stripe-quote:'||p_object else 'stripe-invoice:'||p_object end) for update;
   if not found then raise exception 'refund_grant_missing'; end if;
   v_used := b.reserved_qty+b.used_qty;
   v_auto := coalesce(prev.auto_revoked_qty,0);
   if p_refunded=p_amount and v_auto=0 then
     v_available := b.available_qty;
     if v_available>0 then
       update public.entitlement_buckets set revoked_qty=revoked_qty+v_available where id=b.id;
       insert into public.entitlement_ledger(user_id,bucket_id,source_order_id,entitlement_type,event_type,delta,note,idempotency_key)
         values(p_user,b.id,b.source_order_id,b.entitlement_type,'revoke',-v_available,'Fully refunded Stripe payment','refund:'||p_charge||':'||gen_random_uuid()::text)
         on conflict(idempotency_key) do nothing;
       v_auto := v_available;
     end if;
   elsif p_refunded<p_amount and v_auto>0 then
     update public.entitlement_buckets set revoked_qty=greatest(0,revoked_qty-v_auto) where id=b.id;
     insert into public.entitlement_ledger(user_id,bucket_id,source_order_id,entitlement_type,event_type,delta,note,idempotency_key)
       values(p_user,b.id,b.source_order_id,b.entitlement_type,'admin_adjust',v_auto,'Refund reversed or reduced','refund-reversal:'||p_charge||':'||gen_random_uuid()::text)
       on conflict(idempotency_key) do nothing;
     v_auto := 0;
   end if;
 end if;
 v_status := case when p_refunded=0 then 'resolved' when p_refunded<p_amount or v_used>0 then 'needs_review' else 'resolved' end;
 insert into public.stripe_refund_cases(stripe_charge_id,user_id,object_kind,object_id,charge_cents,refunded_cents,auto_revoked_qty,status)
 values(p_charge,p_user,p_kind,p_object,p_amount,p_refunded,v_auto,v_status)
 on conflict(stripe_charge_id) do update set refunded_cents=excluded.refunded_cents,auto_revoked_qty=excluded.auto_revoked_qty,
   status=case when stripe_refund_cases.refunded_cents=excluded.refunded_cents then stripe_refund_cases.status else excluded.status end,updated_at=now();
end; $$;
revoke all on function public.record_stripe_refund(text,text,text,uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.record_stripe_refund(text,text,text,uuid,integer,integer) to service_role;

notify pgrst, 'reload schema';
commit;

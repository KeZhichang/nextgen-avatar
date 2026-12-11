-- Stripe 是订阅及价格的权威来源；本迁移只建立账户映射和付款事件台账。
-- 不创建或修改 Stripe 产品，不改变现有套餐或历史订单。
begin;

-- 发放额度和创建已付款订单必须由可信服务端完成。
-- 执行前需先在当前环境配置 service-role，否则原 Stripe 结算不能入账。
revoke all on function public.grant_order_entitlements(uuid, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.grant_order_entitlements(uuid, text, jsonb, uuid) to service_role;
drop policy if exists "orders_insert_client_test" on public.orders;

create table if not exists public.stripe_billing_customers (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.stripe_billing_subscriptions (
  stripe_subscription_id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  stripe_customer_id text not null,
  status text not null,
  current_period_end timestamptz,
  cancel_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists stripe_billing_subscriptions_user_idx
  on public.stripe_billing_subscriptions(user_id, updated_at desc);

create table if not exists public.stripe_paid_invoice_grants (
  stripe_invoice_id text primary key,
  stripe_subscription_id text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  price_id text not null,
  entitlement_type public.entitlement_type not null,
  quantity integer not null check (quantity > 0),
  period_start timestamptz not null,
  period_end timestamptz not null check (period_end > period_start),
  created_at timestamptz not null default now()
);

create table if not exists public.stripe_checkout_acceptances (
  stripe_checkout_session_id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  price_id text not null,
  terms_version text not null,
  disclosures jsonb not null,
  accepted_at timestamptz not null default now(),
  ip_address inet
);

-- Serializes parallel checkout requests for one account. Trial records remain
-- after completion so an account cannot purchase a second trial.
create table if not exists public.stripe_checkout_attempts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('trial', 'subscription')),
  token uuid not null,
  status text not null check (status in ('pending', 'completed', 'released')),
  stripe_checkout_session_id text unique,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

alter table public.stripe_billing_customers enable row level security;
alter table public.stripe_billing_subscriptions enable row level security;
alter table public.stripe_paid_invoice_grants enable row level security;
alter table public.stripe_checkout_acceptances enable row level security;
alter table public.stripe_checkout_attempts enable row level security;

drop policy if exists stripe_customers_select_own on public.stripe_billing_customers;
create policy stripe_customers_select_own on public.stripe_billing_customers for select to authenticated
  using (user_id = auth.uid() or public.has_team_permission('settings:clients'));
drop policy if exists stripe_subscriptions_select_own on public.stripe_billing_subscriptions;
create policy stripe_subscriptions_select_own on public.stripe_billing_subscriptions for select to authenticated
  using (user_id = auth.uid() or public.has_team_permission('settings:clients'));
drop policy if exists stripe_invoice_grants_select_own on public.stripe_paid_invoice_grants;
create policy stripe_invoice_grants_select_own on public.stripe_paid_invoice_grants for select to authenticated
  using (user_id = auth.uid() or public.has_team_permission('settings:clients'));
drop policy if exists stripe_acceptances_select_own on public.stripe_checkout_acceptances;
create policy stripe_acceptances_select_own on public.stripe_checkout_acceptances for select to authenticated
  using (user_id = auth.uid() or public.has_team_permission('settings:clients'));

grant select on public.stripe_billing_customers, public.stripe_billing_subscriptions,
  public.stripe_paid_invoice_grants, public.stripe_checkout_acceptances to authenticated;

create or replace function public.reserve_stripe_checkout(p_user_id uuid, p_kind text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_previous public.stripe_checkout_attempts%rowtype; v_token uuid := gen_random_uuid();
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'forbidden'; end if;
  if p_kind not in ('trial', 'subscription') then raise exception 'invalid_checkout_kind'; end if;
  perform pg_advisory_xact_lock(hashtextextended('stripe-checkout:' || p_user_id::text, 0));
  select * into v_previous from public.stripe_checkout_attempts where user_id = p_user_id and kind = p_kind;
  if p_kind = 'trial' and (v_previous.status = 'completed' or exists (
    select 1 from public.orders where client_id = p_user_id
  ) or exists (
    select 1 from public.stripe_billing_subscriptions where user_id = p_user_id
  )) then raise exception 'trial_ineligible'; end if;
  if p_kind = 'subscription' and exists (
    select 1 from public.stripe_billing_subscriptions where user_id = p_user_id
      and status in ('active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused')
  ) then raise exception 'existing_subscription'; end if;
  if exists (select 1 from public.stripe_checkout_attempts where user_id = p_user_id and status = 'pending' and expires_at > now()) then
    raise exception 'checkout_in_progress';
  end if;
  insert into public.stripe_checkout_attempts(user_id, kind, token, status, stripe_checkout_session_id, expires_at)
    values (p_user_id, p_kind, v_token, 'pending', null, now() + interval '35 minutes')
  on conflict (user_id, kind) do update set token = excluded.token, status = excluded.status,
    stripe_checkout_session_id = null, expires_at = excluded.expires_at, updated_at = now();
  return v_token;
end;
$$;
revoke all on function public.reserve_stripe_checkout(uuid,text) from public, anon, authenticated;
grant execute on function public.reserve_stripe_checkout(uuid,text) to service_role;

create or replace function public.record_stripe_paid_trial(
  p_user_id uuid, p_session_id text, p_amount_cents integer
) returns text language plpgsql security definer set search_path = public as $$
declare v_order_id text := 'NGA-TRIAL-' || upper(substr(md5(p_session_id), 1, 20));
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'forbidden'; end if;
  if p_amount_cents <= 0 then raise exception 'invalid_trial_amount'; end if;
  perform pg_advisory_xact_lock(hashtextextended('stripe-checkout:' || p_user_id::text, 0));
  if not exists (select 1 from public.stripe_checkout_attempts
      where user_id = p_user_id and kind = 'trial' and stripe_checkout_session_id = p_session_id) or
     not exists (select 1 from public.stripe_checkout_acceptances
      where user_id = p_user_id and stripe_checkout_session_id = p_session_id) then
    raise exception 'trial_checkout_owner_mismatch';
  end if;
  insert into public.orders(id, client_id, title_zh, title_en, video_credits_total, amount_cents, stripe_checkout_session_id)
    values (v_order_id, p_user_id, '电影风格体验视频', 'Cinematic trial video', 1, p_amount_cents, p_session_id)
  on conflict (id) do nothing;
  if not exists (select 1 from public.orders where id = v_order_id and client_id = p_user_id and stripe_checkout_session_id = p_session_id) then
    raise exception 'trial_order_conflict';
  end if;
  perform public.grant_order_entitlements(p_user_id, v_order_id,
    jsonb_build_array(jsonb_build_object('type', 'trial', 'quantity', 1,
      'idempotencyKey', 'stripe-trial:' || p_session_id,
      'note', 'Paid cinematic trial', 'metadata', jsonb_build_object('style', 'cinematic'))), null);
  update public.stripe_checkout_attempts set status = 'completed', updated_at = now()
    where user_id = p_user_id and kind = 'trial' and stripe_checkout_session_id = p_session_id;
  return v_order_id;
end;
$$;
revoke all on function public.record_stripe_paid_trial(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.record_stripe_paid_trial(uuid,text,integer) to service_role;

-- A paid recurring invoice and its entitlement are inserted atomically. A retry
-- for the same invoice is a no-op, even when multiple webhooks arrive together.
create or replace function public.record_stripe_paid_invoice(
  p_invoice_id text, p_subscription_id text, p_user_id uuid, p_price_id text,
  p_type public.entitlement_type, p_quantity integer,
  p_period_start timestamptz, p_period_end timestamptz
) returns boolean language plpgsql security definer set search_path = public as $$
declare v_new_invoice text; v_normal_expiry timestamptz; v_cutoff timestamptz;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'forbidden'; end if;
  if p_type not in ('presenter', 'cinematic') or p_quantity <= 0
     or p_period_end <= p_period_start then raise exception 'invalid_invoice'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_subscription_id, 0));
  if not exists (select 1 from public.stripe_billing_subscriptions
      where stripe_subscription_id = p_subscription_id and user_id = p_user_id) then
    raise exception 'subscription_owner_mismatch';
  end if;
  insert into public.stripe_paid_invoice_grants
    (stripe_invoice_id, stripe_subscription_id, user_id, price_id, entitlement_type, quantity, period_start, period_end)
  values (p_invoice_id, p_subscription_id, p_user_id, p_price_id, p_type, p_quantity, p_period_start, p_period_end)
  on conflict (stripe_invoice_id) do nothing returning stripe_invoice_id into v_new_invoice;
  if v_new_invoice is null then return false; end if;
  v_normal_expiry := p_period_end + interval '3 months';
  select cancel_at into v_cutoff from public.stripe_billing_subscriptions
    where stripe_subscription_id = p_subscription_id;
  perform public.grant_order_entitlements(p_user_id, null,
    jsonb_build_array(jsonb_build_object(
      'type', p_type::text, 'quantity', p_quantity,
      'effectiveAt', p_period_start, 'expiresAt', least(v_normal_expiry, coalesce(v_cutoff, v_normal_expiry)),
      'idempotencyKey', 'stripe-invoice:' || p_invoice_id,
      'note', 'Paid Stripe subscription invoice',
      'metadata', jsonb_build_object('stripeSubscriptionId', p_subscription_id,
        'stripeInvoiceId', p_invoice_id, 'normalExpiresAt', v_normal_expiry)
    )), null);
  return true;
end;
$$;
revoke all on function public.record_stripe_paid_invoice(text,text,uuid,text,public.entitlement_type,integer,timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.record_stripe_paid_invoice(text,text,uuid,text,public.entitlement_type,integer,timestamptz,timestamptz) to service_role;

-- Reconcile a freshly retrieved Stripe subscription, not the stale webhook
-- payload, so a delayed event cannot undo a more recent cancellation change.
create or replace function public.sync_stripe_subscription(
  p_subscription_id text, p_user_id uuid, p_customer_id text, p_status text,
  p_period_end timestamptz, p_cancel_at timestamptz
) returns void language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_subscription_id, 0));
  select user_id into v_owner from public.stripe_billing_customers
    where stripe_customer_id = p_customer_id;
  if v_owner is distinct from p_user_id then raise exception 'customer_owner_mismatch'; end if;
  insert into public.stripe_billing_subscriptions
    (stripe_subscription_id, user_id, stripe_customer_id, status, current_period_end, cancel_at)
  values (p_subscription_id, p_user_id, p_customer_id, p_status, p_period_end, p_cancel_at)
  on conflict (stripe_subscription_id) do update
    set status = excluded.status, current_period_end = excluded.current_period_end,
        cancel_at = excluded.cancel_at, updated_at = now()
    where stripe_billing_subscriptions.user_id = excluded.user_id
      and stripe_billing_subscriptions.stripe_customer_id = excluded.stripe_customer_id;
  if not found then raise exception 'subscription_owner_mismatch'; end if;
  update public.entitlement_buckets
  set expires_at = case when p_cancel_at is null
        then (metadata->>'normalExpiresAt')::timestamptz
        else least((metadata->>'normalExpiresAt')::timestamptz, p_cancel_at) end
  where user_id = p_user_id and metadata->>'stripeSubscriptionId' = p_subscription_id
    and metadata ? 'normalExpiresAt';
end;
$$;
revoke all on function public.sync_stripe_subscription(text,uuid,text,text,timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.sync_stripe_subscription(text,uuid,text,text,timestamptz,timestamptz) to service_role;

-- Old trial credits retain their historical presenter style. New cinematic trial
-- credits carry their style in the bucket; enforce it at reservation and updates.
create or replace function public.enforce_trial_credit_style()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_style text;
begin
  if new.entitlement_type = 'trial' and new.entitlement_bucket_id is not null then
    select case when metadata->>'style' = 'cinematic' then 'cinematic' else 'presenter' end
      into v_style from public.entitlement_buckets
      where id = new.entitlement_bucket_id and user_id = new.client_id and entitlement_type = 'trial';
    if v_style is null then raise exception 'invalid_trial_bucket'; end if;
    new.video_style := v_style;
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_trial_credit_style on public.video_projects;
create trigger enforce_trial_credit_style before insert or update on public.video_projects
  for each row execute function public.enforce_trial_credit_style();
revoke all on function public.enforce_trial_credit_style() from public, anon, authenticated;

commit;

-- Lock submitted project pricing and require the exact reserved script credit.
begin;
create or replace function public.enforce_subscription_project_payment()
returns trigger language plpgsql security definer set search_path=public as $$
declare b public.entitlement_buckets%rowtype; q jsonb; script_reserved boolean := false; protected boolean; v_unreserved_script_cost integer := 0;
begin
 protected := exists(select 1 from public.stripe_billing_subscriptions where user_id=new.client_id)
   or exists(select 1 from public.entitlement_buckets where user_id=new.client_id and entitlement_type='trial' and metadata->>'style'='cinematic');
 if protected and tg_op='UPDATE' and old.entitlement_reserved_at is not null and auth.uid()=new.client_id then
   if new.entitlement_reserved_at is distinct from old.entitlement_reserved_at or new.entitlement_bucket_id is distinct from old.entitlement_bucket_id
      or new.script_bucket_id is distinct from old.script_bucket_id or new.content_spec is distinct from old.content_spec
      or new.status in ('draft','payment_required') then raise exception 'submitted_project_locked'; end if;
 end if;
 if protected and new.status not in ('draft','payment_required') and (tg_op='INSERT' or old.status in ('draft','payment_required')) then
   if tg_op='UPDATE' and new.content_spec is distinct from old.content_spec then raise exception 'save_before_submit'; end if;
   select * into b from public.entitlement_buckets where id=new.entitlement_bucket_id and user_id=new.client_id;
   if not found or new.entitlement_reserved_at is null or not exists (
     select 1 from public.entitlement_ledger where user_id=new.client_id and project_id=new.id and bucket_id=b.id and event_type='reserve'
   ) then raise exception 'invalid_entitlement_reservation'; end if;
   if new.script_bucket_id is not null then
     select exists(select 1 from public.entitlement_buckets sb join public.entitlement_ledger l on l.bucket_id=sb.id
       where sb.id=new.script_bucket_id and sb.user_id=new.client_id and l.project_id=new.id and l.event_type='reserve'
       and sb.entitlement_type=(case when new.content_spec->>'scriptOption'='professional' then 'script_professional'
         when new.content_spec->>'scriptOption'='creative' then 'script_creative' else null end)::public.entitlement_type) into script_reserved;
   end if;
   q := public.stripe_project_addon_quote(new.id,new.client_id,script_reserved);
   if not script_reserved and new.content_spec->>'entryMode' not in ('own_script','help_write') and (q->>'scriptCents')::integer=0 then
     v_unreserved_script_cost := case when new.content_spec->>'scriptOption'='professional' then 2500
       when new.content_spec->>'scriptOption'='creative' then 5000 else 0 end;
   end if;
   if (q->>'totalCents')::integer + v_unreserved_script_cost > (q->>'paidCents')::integer then raise exception 'addon_payment_required'; end if;
 end if;
 return new;
end; $$;
commit;

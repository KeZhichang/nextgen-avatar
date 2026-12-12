begin;
-- New production tables do not inherit PostgREST service_role privileges.
-- Only direct API operations need grants. Billing RPCs run as their owner.
grant select, insert on public.stripe_billing_customers to service_role;
grant select, update on public.stripe_checkout_attempts, public.stripe_project_addon_attempts to service_role;
grant select, insert, update on public.stripe_checkout_acceptances to service_role;
grant select on public.stripe_paid_invoice_grants to service_role;
notify pgrst, 'reload schema';
commit;

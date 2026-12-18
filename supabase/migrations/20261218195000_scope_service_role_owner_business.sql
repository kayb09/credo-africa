-- Scope the service_role key to the owner/business operations used by server functions.
-- The WhatsApp bot needs owner lookup/create and business lookup/create/monthly_revenue update.
-- It does not need owner updates, business profile edits, or deletion of either identity row.
BEGIN;

REVOKE ALL PRIVILEGES ON TABLE public.owners, public.businesses FROM service_role;

GRANT SELECT (id, phone) ON TABLE public.owners TO service_role;
GRANT INSERT (phone, full_name) ON TABLE public.owners TO service_role;

GRANT SELECT (id, owner_id, business_name, location, monthly_revenue, created_at)
  ON TABLE public.businesses TO service_role;
GRANT INSERT (
  business_name, business_type, location, monthly_revenue,
  age_years, employee_count, has_bank_account, owner_id
) ON TABLE public.businesses TO service_role;
GRANT UPDATE (monthly_revenue) ON TABLE public.businesses TO service_role;

COMMIT;

BEGIN;

-- The WhatsApp Edge Function is the only current direct service_role client
-- of these identity tables. Preserve only the observed column operations.
-- Recovery owner linking is performed by its separately-authorized SECURITY
-- DEFINER RPC and does not require direct service_role table privileges.
REVOKE ALL PRIVILEGES ON TABLE public.owners, public.businesses FROM service_role;

GRANT SELECT (id, phone) ON TABLE public.owners TO service_role;
GRANT INSERT (phone, full_name) ON TABLE public.owners TO service_role;

GRANT SELECT (id, owner_id, business_name, location, monthly_revenue, created_at)
  ON TABLE public.businesses TO service_role;
GRANT INSERT (owner_id, business_name, business_type, location, monthly_revenue,
              age_years, employee_count, has_bank_account)
  ON TABLE public.businesses TO service_role;
GRANT UPDATE (monthly_revenue) ON TABLE public.businesses TO service_role;

COMMIT;

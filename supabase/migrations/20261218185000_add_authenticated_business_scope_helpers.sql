-- Authenticated business-scope helpers used by stock/purchasing RLS.
-- These are SECURITY INVOKER functions: underlying owners/businesses RLS still applies.
BEGIN;

CREATE OR REPLACE FUNCTION public.current_business_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SET search_path = ''
AS $function$
  SELECT business.id
  FROM public.businesses AS business
  JOIN public.owners AS owner ON owner.id = business.owner_id
  WHERE owner.auth_user_id = auth.uid()
$function$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $function$
  SELECT app_private.is_app_admin()
$function$;

REVOKE ALL ON FUNCTION public.current_business_ids() FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.current_business_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

COMMIT;

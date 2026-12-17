-- Derive a Credo owner phone only from the caller's confirmed Supabase Auth
-- record. This migration does not link historical owners by phone.
BEGIN;

DROP FUNCTION public.create_initial_merchant(uuid, text, text, text, text);

CREATE FUNCTION public.create_initial_merchant(
  p_request_id uuid,
  p_full_name text,
  p_business_name text,
  p_business_type text DEFAULT NULL,
  p_location text DEFAULT NULL,
  p_age_years integer DEFAULT NULL
)
RETURNS TABLE(owner_id uuid, business_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_payload jsonb;
  v_existing_payload jsonb;
  v_owner uuid;
  v_business uuid;
  v_verified_phone text;
  v_phone_confirmed_at timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'request_id is required' USING ERRCODE = '22023';
  END IF;
  IF p_full_name IS NULL OR pg_catalog.btrim(p_full_name) = '' OR pg_catalog.length(p_full_name) > 200 THEN
    RAISE EXCEPTION 'full_name must be 1-200 characters' USING ERRCODE = '22023';
  END IF;
  IF p_business_name IS NULL OR pg_catalog.btrim(p_business_name) = '' OR pg_catalog.length(p_business_name) > 200 THEN
    RAISE EXCEPTION 'business_name must be 1-200 characters' USING ERRCODE = '22023';
  END IF;
  IF p_business_type IS NOT NULL AND pg_catalog.length(p_business_type) > 100 THEN
    RAISE EXCEPTION 'business_type exceeds 100 characters' USING ERRCODE = '22023';
  END IF;
  IF p_location IS NOT NULL AND pg_catalog.length(p_location) > 300 THEN
    RAISE EXCEPTION 'location exceeds 300 characters' USING ERRCODE = '22023';
  END IF;
  IF p_age_years IS NOT NULL AND p_age_years < 0 THEN
    RAISE EXCEPTION 'age_years cannot be negative' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text, 0));
  v_payload := pg_catalog.jsonb_build_object(
    'full_name', p_full_name,
    'business_name', p_business_name,
    'business_type', p_business_type,
    'location', p_location,
    'age_years', p_age_years
  );

  SELECT r.owner_id, r.business_id
    INTO v_owner, v_business
    FROM app_private.onboarding_initial_requests AS r
   WHERE r.auth_user_id = v_uid AND r.request_id = p_request_id;
  IF FOUND THEN
    SELECT r.payload INTO v_existing_payload
      FROM app_private.onboarding_initial_requests AS r
     WHERE r.auth_user_id = v_uid AND r.request_id = p_request_id;
    -- Preserve replay compatibility for requests created by the preceding
    -- migration, whose payload did not yet include age_years.
    IF v_existing_payload <> v_payload
       AND NOT (p_age_years IS NULL AND v_existing_payload = v_payload - 'age_years') THEN
      RAISE EXCEPTION 'idempotency key reused with different payload' USING ERRCODE = '22023';
    END IF;
    RETURN QUERY SELECT v_owner, v_business;
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM public.owners AS o WHERE o.auth_user_id = v_uid) THEN
    RAISE EXCEPTION 'an owner is already linked to this account' USING ERRCODE = '23505';
  END IF;

  SELECT u.phone, u.phone_confirmed_at
    INTO v_verified_phone, v_phone_confirmed_at
    FROM auth.users AS u
   WHERE u.id = v_uid;
  IF v_phone_confirmed_at IS NULL THEN
    v_verified_phone := NULL;
  ELSIF v_verified_phone IS NULL OR pg_catalog.btrim(v_verified_phone) = '' THEN
    RAISE EXCEPTION 'confirmed Auth phone is unavailable' USING ERRCODE = '22023';
  END IF;

  -- A matching historical row is a recovery case, never an automatic link.
  IF v_verified_phone IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.owners AS o WHERE o.phone = v_verified_phone
  ) THEN
    RAISE EXCEPTION 'verified phone requires owner review' USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.owners(phone, full_name, auth_user_id)
  VALUES (v_verified_phone, p_full_name, v_uid)
  RETURNING id INTO v_owner;

  INSERT INTO public.businesses(owner_id, business_name, business_type, location, age_years)
  VALUES (v_owner, p_business_name, p_business_type, p_location, p_age_years)
  RETURNING id INTO v_business;

  INSERT INTO app_private.onboarding_initial_requests(auth_user_id, request_id, payload, owner_id, business_id)
  VALUES (v_uid, p_request_id, v_payload, v_owner, v_business);

  RETURN QUERY SELECT v_owner, v_business;
END
$function$;

CREATE OR REPLACE FUNCTION public.sync_verified_owner_phone()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_verified_phone text;
  v_phone_confirmed_at timestamptz;
  v_owner uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT u.phone, u.phone_confirmed_at
    INTO v_verified_phone, v_phone_confirmed_at
    FROM auth.users AS u
   WHERE u.id = v_uid;
  IF v_phone_confirmed_at IS NULL OR v_verified_phone IS NULL OR pg_catalog.btrim(v_verified_phone) = '' THEN
    RAISE EXCEPTION 'a confirmed Auth phone is required' USING ERRCODE = '22023';
  END IF;

  SELECT o.id INTO v_owner
    FROM public.owners AS o
   WHERE o.auth_user_id = v_uid
   FOR UPDATE;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'owner account not found' USING ERRCODE = 'P0002';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.owners AS o
     WHERE o.phone = v_verified_phone AND o.id <> v_owner
  ) THEN
    RAISE EXCEPTION 'verified phone requires owner review' USING ERRCODE = '23505';
  END IF;

  UPDATE public.owners AS o
     SET phone = v_verified_phone
   WHERE o.id = v_owner AND o.phone IS DISTINCT FROM v_verified_phone;
END
$function$;

REVOKE ALL ON FUNCTION public.create_initial_merchant(uuid, text, text, text, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sync_verified_owner_phone() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_initial_merchant(uuid, text, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_verified_owner_phone() TO authenticated;

COMMIT;

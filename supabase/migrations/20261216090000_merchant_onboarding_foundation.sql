-- Additive merchant onboarding foundation. Apply to the captured public schema,
-- optionally after the unapproved 007 security draft. This is not a production rollout.
BEGIN;

DO $preflight$
BEGIN
  IF pg_catalog.to_regclass('auth.users') IS NULL
     OR pg_catalog.to_regprocedure('auth.uid()') IS NULL THEN
    RAISE EXCEPTION 'Supabase Auth users and auth.uid() are required';
  END IF;
  IF pg_catalog.to_regclass('public.owners') IS NULL
     OR pg_catalog.to_regclass('public.businesses') IS NULL THEN
    RAISE EXCEPTION 'Captured public owners and businesses tables are required';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid = 'public.owners'::pg_catalog.regclass
      AND attname = 'auth_user_id' AND NOT attisdropped
  ) THEN
    ALTER TABLE public.owners ADD COLUMN auth_user_id uuid;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint c
    JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.conrelid = 'public.owners'::pg_catalog.regclass
      AND c.contype = 'f' AND a.attname = 'auth_user_id'
      AND (c.confrelid <> 'auth.users'::pg_catalog.regclass OR c.confdeltype <> 'n')
  ) THEN
    RAISE EXCEPTION 'owners.auth_user_id has an incompatible foreign key';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint c
    JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.conrelid = 'public.owners'::pg_catalog.regclass
      AND c.contype = 'f' AND a.attname = 'auth_user_id'
      AND c.confrelid = 'auth.users'::pg_catalog.regclass AND c.confdeltype = 'n'
  ) THEN
    ALTER TABLE public.owners ADD CONSTRAINT owners_auth_user_id_fkey
      FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_index i
    WHERE i.indrelid = 'public.owners'::pg_catalog.regclass
      AND i.indisunique
      AND EXISTS (
        SELECT 1 FROM pg_catalog.pg_attribute a
        WHERE a.attrelid=i.indrelid AND a.attnum=ANY(i.indkey) AND a.attname='auth_user_id'
      )
      AND NOT (
        i.indnkeyatts = 1
        AND (SELECT a.attname FROM pg_catalog.pg_attribute a
             WHERE a.attrelid=i.indrelid AND a.attnum=i.indkey[0]) = 'auth_user_id'
        AND (
          i.indpred IS NULL
          OR pg_catalog.regexp_replace(pg_catalog.pg_get_expr(i.indpred, i.indrelid), '[()[:space:]]', '', 'g') = 'auth_user_idISNOTNULL'
        )
      )
  ) THEN
    RAISE EXCEPTION 'owners.auth_user_id has an incompatible unique partial index';
  END IF;
END
$preflight$;

ALTER TABLE public.owners ALTER COLUMN phone DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS owners_auth_user_id_uidx
  ON public.owners (auth_user_id) WHERE auth_user_id IS NOT NULL;

CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE IF NOT EXISTS app_private.onboarding_initial_requests (
  auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  payload jsonb NOT NULL,
  owner_id uuid NOT NULL REFERENCES public.owners(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (auth_user_id, request_id)
);
CREATE TABLE IF NOT EXISTS app_private.onboarding_business_requests (
  auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  payload jsonb NOT NULL,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (auth_user_id, request_id)
);
REVOKE ALL ON TABLE app_private.onboarding_initial_requests,
  app_private.onboarding_business_requests FROM PUBLIC, anon, authenticated, service_role;

-- Existing draft policies include an admin read exception. These two identity
-- tables intentionally expose only ownership-scoped merchant reads.
DROP POLICY IF EXISTS "Allow anon select" ON public.owners;
DROP POLICY IF EXISTS "Service role full access on owners" ON public.owners;
DROP POLICY IF EXISTS owners_select_own_or_admin ON public.owners;
DROP POLICY IF EXISTS "Allow anon select" ON public.businesses;
DROP POLICY IF EXISTS "Service role full access on businesses" ON public.businesses;
DROP POLICY IF EXISTS businesses_select_own_or_admin ON public.businesses;
DROP POLICY IF EXISTS owners_select_own ON public.owners;
DROP POLICY IF EXISTS businesses_select_own ON public.businesses;
CREATE POLICY owners_select_own ON public.owners FOR SELECT TO authenticated
  USING (auth_user_id = (SELECT auth.uid()));
CREATE POLICY businesses_select_own ON public.businesses FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.owners o WHERE o.id = businesses.owner_id AND o.auth_user_id = (SELECT auth.uid())));
REVOKE ALL PRIVILEGES ON public.owners, public.businesses FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.owners, public.businesses TO authenticated;

CREATE OR REPLACE FUNCTION public.create_initial_merchant(p_request_id uuid, p_full_name text, p_business_name text, p_business_type text DEFAULT NULL, p_location text DEFAULT NULL)
RETURNS TABLE(owner_id uuid, business_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_uid uuid := auth.uid(); v_payload jsonb; v_owner uuid; v_business uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required' USING ERRCODE='42501'; END IF;
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'request_id is required' USING ERRCODE='22023'; END IF;
  IF p_full_name IS NULL OR pg_catalog.btrim(p_full_name) = '' OR pg_catalog.length(p_full_name) > 200 THEN RAISE EXCEPTION 'full_name must be 1-200 characters' USING ERRCODE='22023'; END IF;
  IF p_business_name IS NULL OR pg_catalog.btrim(p_business_name) = '' OR pg_catalog.length(p_business_name) > 200 THEN RAISE EXCEPTION 'business_name must be 1-200 characters' USING ERRCODE='22023'; END IF;
  IF p_business_type IS NOT NULL AND pg_catalog.length(p_business_type) > 100 THEN RAISE EXCEPTION 'business_type exceeds 100 characters' USING ERRCODE='22023'; END IF;
  IF p_location IS NOT NULL AND pg_catalog.length(p_location) > 300 THEN RAISE EXCEPTION 'location exceeds 300 characters' USING ERRCODE='22023'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text, 0));
  v_payload := pg_catalog.jsonb_build_object('full_name',p_full_name,'business_name',p_business_name,'business_type',p_business_type,'location',p_location);
  SELECT r.owner_id,r.business_id INTO v_owner,v_business FROM app_private.onboarding_initial_requests r WHERE r.auth_user_id=v_uid AND r.request_id=p_request_id;
  IF FOUND THEN
    IF (SELECT r.payload FROM app_private.onboarding_initial_requests r WHERE r.auth_user_id=v_uid AND r.request_id=p_request_id) <> v_payload THEN RAISE EXCEPTION 'idempotency key reused with different payload' USING ERRCODE='22023'; END IF;
    RETURN QUERY SELECT v_owner,v_business; RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.owners o WHERE o.auth_user_id=v_uid) THEN RAISE EXCEPTION 'an owner is already linked to this account' USING ERRCODE='23505'; END IF;
  INSERT INTO public.owners(phone,full_name,auth_user_id) VALUES (NULL,p_full_name,v_uid) RETURNING id INTO v_owner;
  INSERT INTO public.businesses(owner_id,business_name,business_type,location) VALUES (v_owner,p_business_name,p_business_type,p_location) RETURNING id INTO v_business;
  INSERT INTO app_private.onboarding_initial_requests(auth_user_id,request_id,payload,owner_id,business_id) VALUES(v_uid,p_request_id,v_payload,v_owner,v_business);
  RETURN QUERY SELECT v_owner,v_business;
END
$function$;

CREATE OR REPLACE FUNCTION public.create_additional_business(p_request_id uuid, p_business_name text, p_business_type text DEFAULT NULL, p_location text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_uid uuid := auth.uid(); v_owner uuid; v_payload jsonb; v_business uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required' USING ERRCODE='42501'; END IF;
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'request_id is required' USING ERRCODE='22023'; END IF;
  IF p_business_name IS NULL OR pg_catalog.btrim(p_business_name) = '' OR pg_catalog.length(p_business_name) > 200 THEN RAISE EXCEPTION 'business_name must be 1-200 characters' USING ERRCODE='22023'; END IF;
  IF p_business_type IS NOT NULL AND pg_catalog.length(p_business_type) > 100 THEN RAISE EXCEPTION 'business_type exceeds 100 characters' USING ERRCODE='22023'; END IF;
  IF p_location IS NOT NULL AND pg_catalog.length(p_location) > 300 THEN RAISE EXCEPTION 'location exceeds 300 characters' USING ERRCODE='22023'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text, 0));
  v_payload := pg_catalog.jsonb_build_object('business_name',p_business_name,'business_type',p_business_type,'location',p_location);
  SELECT r.business_id INTO v_business FROM app_private.onboarding_business_requests r WHERE r.auth_user_id=v_uid AND r.request_id=p_request_id;
  IF FOUND THEN
    IF (SELECT r.payload FROM app_private.onboarding_business_requests r WHERE r.auth_user_id=v_uid AND r.request_id=p_request_id) <> v_payload THEN RAISE EXCEPTION 'idempotency key reused with different payload' USING ERRCODE='22023'; END IF;
    RETURN v_business;
  END IF;
  SELECT o.id INTO v_owner FROM public.owners o WHERE o.auth_user_id=v_uid FOR UPDATE;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'owner account not found' USING ERRCODE='P0002'; END IF;
  INSERT INTO public.businesses(owner_id,business_name,business_type,location) VALUES(v_owner,p_business_name,p_business_type,p_location) RETURNING id INTO v_business;
  INSERT INTO app_private.onboarding_business_requests(auth_user_id,request_id,payload,business_id) VALUES(v_uid,p_request_id,v_payload,v_business);
  RETURN v_business;
END
$function$;

REVOKE ALL ON FUNCTION public.create_initial_merchant(uuid,text,text,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_additional_business(uuid,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_initial_merchant(uuid,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_additional_business(uuid,text,text,text) TO authenticated;
COMMIT;

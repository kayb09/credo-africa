-- Use validated SECURITY DEFINER RPCs for merchant activity writes.
-- Authenticated clients may read their own entries, but cannot write table rows directly.
BEGIN;

REVOKE INSERT ON TABLE public.revenue_entries, public.expense_entries FROM authenticated;

CREATE OR REPLACE FUNCTION public.create_revenue_entry(
  p_business_id uuid,
  p_amount numeric,
  p_entry_date date
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_entry_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_business_id IS NULL THEN
    RAISE EXCEPTION 'business_id is required' USING ERRCODE = '22023';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'amount must be greater than zero' USING ERRCODE = '22023';
  END IF;
  IF p_entry_date IS NULL THEN
    RAISE EXCEPTION 'entry_date is required' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.businesses AS business
    JOIN public.owners AS owner ON owner.id = business.owner_id
    WHERE business.id = p_business_id
      AND owner.auth_user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'business not found or not owned by this account' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.revenue_entries (business_id, amount, entry_date, source)
  VALUES (p_business_id, p_amount, p_entry_date, 'web_portal')
  RETURNING id INTO v_entry_id;

  INSERT INTO public.activity_history (business_id, activity_type, metadata)
  VALUES (
    p_business_id,
    'revenue_entry_created',
    pg_catalog.jsonb_build_object('entry_id', v_entry_id, 'source', 'web_portal')
  );

  RETURN v_entry_id;
END
$function$;

CREATE OR REPLACE FUNCTION public.create_expense_entry(
  p_business_id uuid,
  p_amount numeric,
  p_expense_date date,
  p_category text,
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_entry_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_business_id IS NULL THEN
    RAISE EXCEPTION 'business_id is required' USING ERRCODE = '22023';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'amount must be greater than zero' USING ERRCODE = '22023';
  END IF;
  IF p_expense_date IS NULL THEN
    RAISE EXCEPTION 'expense_date is required' USING ERRCODE = '22023';
  END IF;
  IF p_category IS NULL OR pg_catalog.btrim(p_category) = '' OR pg_catalog.length(p_category) > 80 THEN
    RAISE EXCEPTION 'category must be 1-80 characters' USING ERRCODE = '22023';
  END IF;
  IF p_notes IS NOT NULL AND pg_catalog.length(p_notes) > 500 THEN
    RAISE EXCEPTION 'notes exceeds 500 characters' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM public.businesses AS business
    JOIN public.owners AS owner ON owner.id = business.owner_id
    WHERE business.id = p_business_id
      AND owner.auth_user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'business not found or not owned by this account' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.expense_entries (business_id, amount, category, notes, expense_date)
  VALUES (p_business_id, p_amount, pg_catalog.btrim(p_category), NULLIF(pg_catalog.btrim(p_notes), ''), p_expense_date)
  RETURNING id INTO v_entry_id;

  INSERT INTO public.activity_history (business_id, activity_type, metadata)
  VALUES (
    p_business_id,
    'expense_entry_created',
    pg_catalog.jsonb_build_object('entry_id', v_entry_id, 'source', 'web_portal')
  );

  RETURN v_entry_id;
END
$function$;

REVOKE ALL ON FUNCTION public.create_revenue_entry(uuid, numeric, date) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.create_expense_entry(uuid, numeric, date, text, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.create_revenue_entry(uuid, numeric, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_expense_entry(uuid, numeric, date, text, text) TO authenticated;

COMMIT;

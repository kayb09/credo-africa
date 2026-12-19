-- Add request-level idempotency to merchant sales and expense writes.
BEGIN;

ALTER TABLE public.revenue_entries
  ADD COLUMN IF NOT EXISTS client_request_id uuid;
ALTER TABLE public.expense_entries
  ADD COLUMN IF NOT EXISTS client_request_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS revenue_entries_business_request_uidx
  ON public.revenue_entries (business_id, client_request_id)
  WHERE client_request_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS expense_entries_business_request_uidx
  ON public.expense_entries (business_id, client_request_id)
  WHERE client_request_id IS NOT NULL;

DROP FUNCTION IF EXISTS public.create_revenue_entry(uuid, numeric, date);
DROP FUNCTION IF EXISTS public.create_expense_entry(uuid, numeric, date, text, text);

CREATE FUNCTION public.create_revenue_entry(
  p_request_id uuid,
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
  IF p_request_id IS NULL OR p_business_id IS NULL THEN
    RAISE EXCEPTION 'request_id and business_id are required' USING ERRCODE = '22023';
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

  INSERT INTO public.revenue_entries (business_id, amount, entry_date, source, client_request_id)
  VALUES (p_business_id, p_amount, p_entry_date, 'web_portal', p_request_id)
  ON CONFLICT (business_id, client_request_id) WHERE client_request_id IS NOT NULL
  DO NOTHING
  RETURNING id INTO v_entry_id;

  IF v_entry_id IS NULL THEN
    SELECT entry.id INTO v_entry_id
    FROM public.revenue_entries AS entry
    WHERE entry.business_id = p_business_id
      AND entry.client_request_id = p_request_id
      AND entry.amount = p_amount
      AND entry.entry_date = p_entry_date
      AND entry.source = 'web_portal';
    IF v_entry_id IS NULL THEN
      RAISE EXCEPTION 'request_id was already used with different revenue details' USING ERRCODE = '23505';
    END IF;
    RETURN v_entry_id;
  END IF;

  INSERT INTO public.activity_history (business_id, activity_type, metadata)
  VALUES (
    p_business_id,
    'revenue_entry_created',
    pg_catalog.jsonb_build_object('entry_id', v_entry_id, 'source', 'web_portal')
  );

  RETURN v_entry_id;
END
$function$;

CREATE FUNCTION public.create_expense_entry(
  p_request_id uuid,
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
  v_notes text := NULLIF(pg_catalog.btrim(p_notes), '');
  v_category text := pg_catalog.btrim(p_category);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;
  IF p_request_id IS NULL OR p_business_id IS NULL THEN
    RAISE EXCEPTION 'request_id and business_id are required' USING ERRCODE = '22023';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'amount must be greater than zero' USING ERRCODE = '22023';
  END IF;
  IF p_expense_date IS NULL THEN
    RAISE EXCEPTION 'expense_date is required' USING ERRCODE = '22023';
  END IF;
  IF v_category IS NULL OR v_category = '' OR pg_catalog.length(v_category) > 80 THEN
    RAISE EXCEPTION 'category must be 1-80 characters' USING ERRCODE = '22023';
  END IF;
  IF v_notes IS NOT NULL AND pg_catalog.length(v_notes) > 500 THEN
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

  INSERT INTO public.expense_entries (business_id, amount, category, notes, expense_date, client_request_id)
  VALUES (p_business_id, p_amount, v_category, v_notes, p_expense_date, p_request_id)
  ON CONFLICT (business_id, client_request_id) WHERE client_request_id IS NOT NULL
  DO NOTHING
  RETURNING id INTO v_entry_id;

  IF v_entry_id IS NULL THEN
    SELECT entry.id INTO v_entry_id
    FROM public.expense_entries AS entry
    WHERE entry.business_id = p_business_id
      AND entry.client_request_id = p_request_id
      AND entry.amount = p_amount
      AND entry.category = v_category
      AND entry.notes IS NOT DISTINCT FROM v_notes
      AND entry.expense_date = p_expense_date;
    IF v_entry_id IS NULL THEN
      RAISE EXCEPTION 'request_id was already used with different expense details' USING ERRCODE = '23505';
    END IF;
    RETURN v_entry_id;
  END IF;

  INSERT INTO public.activity_history (business_id, activity_type, metadata)
  VALUES (
    p_business_id,
    'expense_entry_created',
    pg_catalog.jsonb_build_object('entry_id', v_entry_id, 'source', 'web_portal')
  );

  RETURN v_entry_id;
END
$function$;

REVOKE ALL ON FUNCTION public.create_revenue_entry(uuid, uuid, numeric, date) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.create_expense_entry(uuid, uuid, numeric, date, text, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.create_revenue_entry(uuid, uuid, numeric, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_expense_entry(uuid, uuid, numeric, date, text, text) TO authenticated;

COMMIT;

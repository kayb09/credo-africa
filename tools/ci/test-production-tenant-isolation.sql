-- Exercises the root migration chain's actual tenant policies with disposable rows.
BEGIN;

INSERT INTO auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) VALUES
  ('10000000-0000-4000-8000-000000000001','authenticated','authenticated','tenant-a@example.invalid','',pg_catalog.now(),'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now()),
  ('10000000-0000-4000-8000-000000000002','authenticated','authenticated','tenant-b@example.invalid','',pg_catalog.now(),'{"provider":"email","providers":["email"]}'::jsonb,'{}'::jsonb,pg_catalog.now(),pg_catalog.now());

INSERT INTO public.owners (id, phone, full_name, auth_user_id) VALUES
  ('20000000-0000-4000-8000-000000000001',NULL,'Tenant A','10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002',NULL,'Tenant B','10000000-0000-4000-8000-000000000002');

INSERT INTO public.businesses (id, owner_id, business_name, business_type, location, monthly_revenue) VALUES
  ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Tenant A Shop','retail','Johannesburg',0),
  ('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','Tenant B Shop','retail','Soweto',0);

INSERT INTO public.revenue_entries (business_id, amount, entry_date, source) VALUES
  ('30000000-0000-4000-8000-000000000001',100,'2026-12-01','sales'),
  ('30000000-0000-4000-8000-000000000002',200,'2026-12-01','sales');

INSERT INTO public.expense_entries (business_id, amount, expense_date, category) VALUES
  ('30000000-0000-4000-8000-000000000001',25,'2026-12-01','stock'),
  ('30000000-0000-4000-8000-000000000002',50,'2026-12-01','stock');

SET LOCAL request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
SET LOCAL request.jwt.claim.role = 'authenticated';
SET LOCAL ROLE authenticated;

DO $tenant_a$
DECLARE
  visible_count integer;
  changed_count integer;
BEGIN
  SELECT count(*) INTO visible_count FROM public.owners;
  IF visible_count <> 1 THEN RAISE EXCEPTION 'Tenant A can see % owner rows; expected 1', visible_count; END IF;
  SELECT count(*) INTO visible_count FROM public.businesses;
  IF visible_count <> 1 THEN RAISE EXCEPTION 'Tenant A can see % business rows; expected 1', visible_count; END IF;
  SELECT count(*) INTO visible_count FROM public.current_business_ids();
  IF visible_count <> 1 THEN RAISE EXCEPTION 'Tenant A business-scope helper returned % ids; expected 1', visible_count; END IF;
  IF public.is_admin() THEN RAISE EXCEPTION 'Tenant A was incorrectly treated as an admin'; END IF;
  SELECT count(*) INTO visible_count FROM public.revenue_entries;
  IF visible_count <> 1 THEN RAISE EXCEPTION 'Tenant A can see % revenue rows; expected 1', visible_count; END IF;
  SELECT count(*) INTO visible_count FROM public.expense_entries;
  IF visible_count <> 1 THEN RAISE EXCEPTION 'Tenant A can see % expense rows; expected 1', visible_count; END IF;

  BEGIN
    INSERT INTO public.revenue_entries (business_id, amount, entry_date, source)
    VALUES ('30000000-0000-4000-8000-000000000001',999,'2026-12-02','direct_test');
    RAISE EXCEPTION 'Direct authenticated revenue insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    INSERT INTO public.expense_entries (business_id, amount, expense_date, category)
    VALUES ('30000000-0000-4000-8000-000000000001',999,'2026-12-02','direct_test');
    RAISE EXCEPTION 'Direct authenticated expense insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;


  PERFORM public.create_revenue_entry('30000000-0000-4000-8000-000000000001',125,'2026-12-02');
  PERFORM public.create_expense_entry('30000000-0000-4000-8000-000000000001',30,'2026-12-02','stock',NULL);
  BEGIN
    PERFORM public.create_revenue_entry('30000000-0000-4000-8000-000000000001',0,'2026-12-02');
    RAISE EXCEPTION 'Zero-value revenue entry unexpectedly succeeded';
  EXCEPTION WHEN invalid_parameter_value THEN
    NULL;
  END;
  BEGIN
    PERFORM public.create_expense_entry('30000000-0000-4000-8000-000000000001',30,'2026-12-02','',NULL);
    RAISE EXCEPTION 'Blank expense category unexpectedly succeeded';
  EXCEPTION WHEN invalid_parameter_value THEN
    NULL;
  END;

  BEGIN
    PERFORM public.create_revenue_entry('30000000-0000-4000-8000-000000000002',999,'2026-12-02');
    RAISE EXCEPTION 'Cross-tenant revenue insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    PERFORM public.create_expense_entry('30000000-0000-4000-8000-000000000002',999,'2026-12-02','stock',NULL);
    RAISE EXCEPTION 'Cross-tenant expense insert unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  UPDATE public.businesses SET business_name='UNAUTHORIZED CHANGE'
  WHERE id='30000000-0000-4000-8000-000000000002';
  GET DIAGNOSTICS changed_count = ROW_COUNT;
  IF changed_count <> 0 THEN RAISE EXCEPTION 'Tenant A updated another merchant business'; END IF;

  BEGIN
    UPDATE public.businesses SET owner_id='20000000-0000-4000-8000-000000000002'
    WHERE id='30000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'Tenant A changed business ownership';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$tenant_a$;

RESET ROLE;
SET LOCAL request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;

DO $tenant_b$
DECLARE visible_count integer;
BEGIN
  SELECT count(*) INTO visible_count FROM public.businesses;
  IF visible_count <> 1 THEN RAISE EXCEPTION 'Tenant B can see % business rows; expected 1', visible_count; END IF;
  SELECT count(*) INTO visible_count FROM public.current_business_ids();
  IF visible_count <> 1 THEN RAISE EXCEPTION 'Tenant B business-scope helper returned % ids; expected 1', visible_count; END IF;
  IF public.is_admin() THEN RAISE EXCEPTION 'Tenant B was incorrectly treated as an admin'; END IF;
  SELECT count(*) INTO visible_count FROM public.revenue_entries;
  IF visible_count <> 1 THEN RAISE EXCEPTION 'Tenant B can see % revenue rows; expected 1', visible_count; END IF;
END
$tenant_b$;

RESET ROLE;
SET LOCAL ROLE anon;

DO $anon$
BEGIN
  BEGIN
    PERFORM 1 FROM public.owners;
    RAISE EXCEPTION 'anon SELECT on owners unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  BEGIN
    PERFORM public.create_initial_merchant(
      pg_catalog.gen_random_uuid(),'Anon','Anon Shop','retail','Nowhere',0
    );
    RAISE EXCEPTION 'anon execution of create_initial_merchant unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$anon$;

RESET ROLE;
ROLLBACK;

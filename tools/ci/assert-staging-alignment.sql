DO $$
DECLARE
  v_stock_tables integer;
BEGIN
  IF NOT has_schema_privilege('authenticated', 'public', 'USAGE') THEN
    RAISE EXCEPTION 'authenticated is missing USAGE on public schema';
  END IF;
  IF has_schema_privilege('anon', 'public', 'USAGE') THEN
    RAISE EXCEPTION 'anon unexpectedly has USAGE on public schema';
  END IF;
  SELECT count(*) INTO v_stock_tables
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
    AND c.relname = ANY (ARRAY['inventory_items','purchase_records','stock_movements','stock_snapshots']);
  IF v_stock_tables <> 4 THEN
    RAISE EXCEPTION 'Expected all four stock/purchasing tables; found %', v_stock_tables;
  END IF;
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'verifications') THEN
    RAISE EXCEPTION 'Staging alignment must not create the verifications bucket';
  END IF;
  IF EXISTS (SELECT 1 FROM storage.objects) THEN
    RAISE EXCEPTION 'Staging alignment unexpectedly created Storage objects';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid = 'storage.objects'::regclass) THEN
    RAISE EXCEPTION 'Staging alignment unexpectedly created Storage policies';
  END IF;
END
$$;

-- Read-only assertions for the repository's production migration chain.
DO $assertions$
DECLARE
  required_table text;
  table_count integer;
BEGIN
  FOREACH required_table IN ARRAY ARRAY[
    'owners', 'businesses', 'credit_scores', 'bot_sessions', 'revenue_entries',
    'expense_entries', 'supplier_records', 'trust_signals', 'activity_history'
  ] LOOP
    IF pg_catalog.to_regclass('public.' || required_table) IS NULL THEN
      RAISE EXCEPTION 'Required application table public.% is missing', required_table;
    END IF;
  END LOOP;

  SELECT count(*) INTO table_count FROM pg_catalog.pg_tables
  WHERE schemaname = 'public' AND tablename = ANY(ARRAY[
    'owners', 'businesses', 'credit_scores', 'bot_sessions', 'revenue_entries',
    'expense_entries', 'supplier_records', 'trust_signals', 'activity_history'
  ]);
  IF table_count <> 9 THEN RAISE EXCEPTION 'Expected all nine application tables'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute a
    WHERE a.attrelid='public.owners'::regclass AND a.attname='auth_user_id' AND NOT a.attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint c
    JOIN pg_catalog.pg_attribute local_col ON local_col.attrelid=c.conrelid AND local_col.attnum=c.conkey[1]
    JOIN pg_catalog.pg_attribute ref_col ON ref_col.attrelid=c.confrelid AND ref_col.attnum=c.confkey[1]
    WHERE c.conrelid='public.owners'::regclass AND c.contype='f' AND local_col.attname='auth_user_id'
      AND c.confrelid='auth.users'::regclass AND c.confkey=ARRAY[ref_col.attnum]::smallint[] AND ref_col.attname='id' AND c.confdeltype='n'
  ) THEN RAISE EXCEPTION 'owners.auth_user_id must reference auth.users(id) ON DELETE SET NULL'; END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_index i
    WHERE i.indexrelid=pg_catalog.to_regclass('public.owners_auth_user_id_uidx') AND i.indrelid='public.owners'::regclass
    AND i.indisunique AND i.indpred IS NOT NULL AND pg_catalog.pg_get_expr(i.indpred,i.indrelid) LIKE '%auth_user_id IS NOT NULL%'
    AND i.indnkeyatts=1 AND i.indnatts=1
    AND (SELECT a.attname FROM pg_catalog.pg_attribute a WHERE a.attrelid=i.indrelid AND a.attnum=i.indkey[0])='auth_user_id')
  THEN RAISE EXCEPTION 'owners_auth_user_id_uidx must be unique and partial for non-null auth_user_id'; END IF;
  IF to_regclass('app_private.onboarding_initial_requests') IS NULL OR to_regclass('app_private.onboarding_business_requests') IS NULL
  THEN RAISE EXCEPTION 'Expected private onboarding request tables are missing'; END IF;

  IF NOT (SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid='public.owners'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid='public.businesses'::regclass)
  THEN RAISE EXCEPTION 'RLS must be enabled on owners and businesses'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.owners'::regclass AND polname='owners_select_own' AND polroles=ARRAY[(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='authenticated')]::oid[])
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.businesses'::regclass AND polname='businesses_select_own' AND polroles=ARRAY[(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='authenticated')]::oid[])
  THEN RAISE EXCEPTION 'Expected authenticated ownership SELECT policies are missing'; END IF;

  IF has_table_privilege('anon','public.owners','SELECT') OR has_table_privilege('anon','public.businesses','SELECT')
  THEN RAISE EXCEPTION 'anon must not have SELECT'; END IF;
  IF NOT has_table_privilege('authenticated','public.owners','SELECT') OR NOT has_table_privilege('authenticated','public.businesses','SELECT')
     OR has_table_privilege('authenticated','public.owners','INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated','public.businesses','INSERT,UPDATE,DELETE')
  THEN RAISE EXCEPTION 'authenticated must have SELECT only'; END IF;
  -- The WhatsApp service_role client receives only the columns and operations
  -- currently used by the bot. It must not retain table-wide write privileges.
  IF NOT has_column_privilege('service_role','public.owners','id','SELECT')
     OR NOT has_column_privilege('service_role','public.owners','phone','SELECT')
     OR NOT has_column_privilege('service_role','public.owners','phone','INSERT')
     OR NOT has_column_privilege('service_role','public.owners','full_name','INSERT')
     OR has_table_privilege('service_role','public.owners','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     OR has_column_privilege('service_role','public.owners','id','UPDATE')
  THEN RAISE EXCEPTION 'service_role owners privileges exceed the WhatsApp bot column contract'; END IF;
  IF NOT has_column_privilege('service_role','public.businesses','id','SELECT')
     OR NOT has_column_privilege('service_role','public.businesses','owner_id','SELECT')
     OR NOT has_column_privilege('service_role','public.businesses','business_name','SELECT')
     OR NOT has_column_privilege('service_role','public.businesses','location','SELECT')
     OR NOT has_column_privilege('service_role','public.businesses','monthly_revenue','SELECT')
     OR NOT has_column_privilege('service_role','public.businesses','created_at','SELECT')
     OR NOT has_column_privilege('service_role','public.businesses','owner_id','INSERT')
     OR NOT has_column_privilege('service_role','public.businesses','business_name','INSERT')
     OR NOT has_column_privilege('service_role','public.businesses','business_type','INSERT')
     OR NOT has_column_privilege('service_role','public.businesses','location','INSERT')
     OR NOT has_column_privilege('service_role','public.businesses','monthly_revenue','INSERT')
     OR NOT has_column_privilege('service_role','public.businesses','age_years','INSERT')
     OR NOT has_column_privilege('service_role','public.businesses','employee_count','INSERT')
     OR NOT has_column_privilege('service_role','public.businesses','has_bank_account','INSERT')
     OR NOT has_column_privilege('service_role','public.businesses','monthly_revenue','UPDATE')
     OR has_column_privilege('service_role','public.businesses','business_name','UPDATE')
     OR has_table_privilege('service_role','public.businesses','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  THEN RAISE EXCEPTION 'service_role businesses privileges exceed the WhatsApp bot column contract'; END IF;

  IF has_schema_privilege('anon','app_private','USAGE') OR has_schema_privilege('authenticated','app_private','USAGE') OR has_schema_privilege('service_role','app_private','USAGE')
  THEN RAISE EXCEPTION 'app_private must not be usable by anon, authenticated, or service_role'; END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles r CROSS JOIN (VALUES ('app_private.onboarding_initial_requests'), ('app_private.onboarding_business_requests')) t(rel)
    WHERE r.rolname IN ('anon','authenticated','service_role') AND has_table_privilege(r.rolname,t.rel,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
  THEN RAISE EXCEPTION 'Onboarding private tables must grant no privileges to anon, authenticated, or service_role'; END IF;

  IF EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    WHERE c.relkind IN ('r','p') AND c.relname LIKE '%recovery%case%'
      AND n.nspname IN ('public','app_private','credo_private'))
  THEN RAISE EXCEPTION 'Recovery case tables must remain absent'; END IF;
END
$assertions$;

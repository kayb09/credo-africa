-- Read-only assertions for the complete root production migration chain.
DO $assertions$
DECLARE
  required_table text;
  stock_table text;
  table_count integer;
  anon_role oid := (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = 'anon');
  authenticated_role oid := (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = 'authenticated');
BEGIN
  FOREACH required_table IN ARRAY ARRAY[
    'owners', 'businesses', 'credit_scores', 'bot_sessions', 'revenue_entries',
    'expense_entries', 'supplier_records', 'trust_signals', 'activity_history'
  ] LOOP
    IF pg_catalog.to_regclass('public.' || required_table) IS NULL THEN
      RAISE EXCEPTION 'Required application table public.% is missing', required_table;
    END IF;
    IF NOT (SELECT c.relrowsecurity FROM pg_catalog.pg_class c
            WHERE c.oid = pg_catalog.to_regclass('public.' || required_table)) THEN
      RAISE EXCEPTION 'RLS is not enabled on public.%', required_table;
    END IF;
    IF has_table_privilege('anon', 'public.' || required_table,
         'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       OR has_any_column_privilege('anon', 'public.' || required_table, 'SELECT')
       OR has_any_column_privilege('anon', 'public.' || required_table, 'INSERT')
       OR has_any_column_privilege('anon', 'public.' || required_table, 'UPDATE')
       OR has_any_column_privilege('anon', 'public.' || required_table, 'REFERENCES') THEN
      RAISE EXCEPTION 'anon retains a table or column privilege on public.%', required_table;
    END IF;
    IF NOT has_table_privilege('authenticated', 'public.' || required_table, 'SELECT') THEN
      RAISE EXCEPTION 'authenticated is missing SELECT on public.%', required_table;
    END IF;
    IF has_table_privilege('authenticated', 'public.' || required_table, 'DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN
      RAISE EXCEPTION 'authenticated has an unexpected destructive privilege on public.%', required_table;
    END IF;
    IF required_table NOT IN ('revenue_entries','expense_entries')
       AND has_table_privilege('authenticated', 'public.' || required_table, 'INSERT') THEN
      RAISE EXCEPTION 'authenticated has unexpected table INSERT on public.%', required_table;
    END IF;
    IF required_table <> 'businesses'
       AND has_table_privilege('authenticated', 'public.' || required_table, 'UPDATE') THEN
      RAISE EXCEPTION 'authenticated has unexpected table UPDATE on public.%', required_table;
    END IF;
  END LOOP;

  SELECT count(*) INTO table_count FROM pg_catalog.pg_tables
  WHERE schemaname = 'public' AND tablename = ANY(ARRAY[
    'owners', 'businesses', 'credit_scores', 'bot_sessions', 'revenue_entries',
    'expense_entries', 'supplier_records', 'trust_signals', 'activity_history'
  ]);
  IF table_count <> 9 THEN RAISE EXCEPTION 'Expected all nine application tables'; END IF;
  FOREACH stock_table IN ARRAY ARRAY[
    'inventory_items','purchase_records','stock_movements','stock_snapshots'
  ] LOOP
    IF pg_catalog.to_regclass('public.' || stock_table) IS NULL THEN
      RAISE EXCEPTION 'Required stock table public.% is missing', stock_table;
    END IF;
    IF NOT (SELECT c.relrowsecurity FROM pg_catalog.pg_class c
            WHERE c.oid=pg_catalog.to_regclass('public.' || stock_table)) THEN
      RAISE EXCEPTION 'RLS is not enabled on public.%', stock_table;
    END IF;
    IF has_table_privilege('anon','public.' || stock_table,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       OR has_any_column_privilege('anon','public.' || stock_table,'SELECT')
       OR has_any_column_privilege('anon','public.' || stock_table,'INSERT')
       OR has_any_column_privilege('anon','public.' || stock_table,'UPDATE') THEN
      RAISE EXCEPTION 'anon retains a privilege on public.%', stock_table;
    END IF;
    IF NOT has_table_privilege('authenticated','public.' || stock_table,'SELECT') THEN
      RAISE EXCEPTION 'authenticated is missing SELECT on public.%', stock_table;
    END IF;
    IF has_table_privilege('authenticated','public.' || stock_table,'DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN
      RAISE EXCEPTION 'authenticated has a destructive privilege on public.%', stock_table;
    END IF;
  END LOOP;

  IF NOT has_any_column_privilege('authenticated','public.inventory_items','INSERT')
     OR NOT has_any_column_privilege('authenticated','public.purchase_records','INSERT')
     OR NOT has_any_column_privilege('authenticated','public.stock_movements','INSERT')
     OR NOT has_any_column_privilege('authenticated','public.stock_snapshots','INSERT')
     OR NOT has_column_privilege('authenticated','public.inventory_items','item_name','UPDATE')
     OR NOT has_column_privilege('authenticated','public.inventory_items','minimum_quantity','UPDATE')
     OR has_column_privilege('authenticated','public.inventory_items','opening_quantity','UPDATE')
     OR has_table_privilege('authenticated','public.purchase_records','UPDATE,DELETE')
     OR has_table_privilege('authenticated','public.stock_movements','UPDATE,DELETE')
     OR has_table_privilege('authenticated','public.stock_snapshots','UPDATE,DELETE')
     OR has_any_column_privilege('authenticated','public.purchase_records','UPDATE')
     OR has_any_column_privilege('authenticated','public.stock_movements','UPDATE')
     OR has_any_column_privilege('authenticated','public.stock_snapshots','UPDATE')
  THEN RAISE EXCEPTION 'Stock ledger privileges do not match the append-only merchant contract'; END IF;

  IF pg_catalog.to_regclass('public.stock_balances') IS NULL
     OR NOT has_table_privilege('authenticated','public.stock_balances','SELECT')
     OR has_table_privilege('anon','public.stock_balances','SELECT')
     OR NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_class c
       WHERE c.oid='public.stock_balances'::regclass
         AND c.relkind='v'
         AND 'security_invoker=true'=ANY(c.reloptions)
     )
  THEN RAISE EXCEPTION 'stock_balances must be a security_invoker view readable only by authenticated users'; END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.inventory_items'::regclass AND polname='inventory_items_select' AND authenticated_role=ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.inventory_items'::regclass AND polname='inventory_items_insert' AND authenticated_role=ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.inventory_items'::regclass AND polname='inventory_items_update' AND authenticated_role=ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.purchase_records'::regclass AND polname='purchase_records_select' AND authenticated_role=ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.purchase_records'::regclass AND polname='purchase_records_insert' AND authenticated_role=ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.stock_movements'::regclass AND polname='stock_movements_select' AND authenticated_role=ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.stock_movements'::regclass AND polname='stock_movements_insert' AND authenticated_role=ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.stock_snapshots'::regclass AND polname='stock_snapshots_select' AND authenticated_role=ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.stock_snapshots'::regclass AND polname='stock_snapshots_insert' AND authenticated_role=ANY(polroles))
  THEN RAISE EXCEPTION 'One or more stock ownership policies are missing'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_policy p
    WHERE p.polrelid IN (
      'public.inventory_items'::regclass,'public.purchase_records'::regclass,
      'public.stock_movements'::regclass,'public.stock_snapshots'::regclass
    )
    AND (0=ANY(p.polroles) OR anon_role=ANY(p.polroles))
  ) THEN RAISE EXCEPTION 'A public or anon RLS policy remains on a stock table'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname LIKE 'stock_%'
      AND has_function_privilege('authenticated',p.oid,'EXECUTE')
  ) THEN RAISE EXCEPTION 'Authenticated users can directly execute a stock trigger/helper function'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid='public.revenue_entries'::regclass AND attname='client_request_id' AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_attribute
    WHERE attrelid='public.expense_entries'::regclass AND attname='client_request_id' AND NOT attisdropped
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_index
    WHERE indexrelid=pg_catalog.to_regclass('public.revenue_entries_business_request_uidx')
      AND indisunique AND indpred IS NOT NULL
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_index
    WHERE indexrelid=pg_catalog.to_regclass('public.expense_entries_business_request_uidx')
      AND indisunique AND indpred IS NOT NULL
  ) THEN RAISE EXCEPTION 'Merchant activity request idempotency columns/indexes are missing'; END IF;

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

  IF to_regclass('app_private.onboarding_initial_requests') IS NULL
     OR to_regclass('app_private.onboarding_business_requests') IS NULL
     OR to_regclass('app_private.admin_users') IS NULL
  THEN RAISE EXCEPTION 'Expected private onboarding and admin tables are missing'; END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.owners'::regclass AND polname='owners_select_own_or_admin' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.businesses'::regclass AND polname='businesses_select_own_or_admin' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.businesses'::regclass AND polname='businesses_update_own' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.activity_history'::regclass AND polname='activity_history_select_own_or_admin' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.bot_sessions'::regclass AND polname='bot_sessions_select_admin' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.credit_scores'::regclass AND polname='credit_scores_select_own_or_admin' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.expense_entries'::regclass AND polname='expense_entries_select_own_or_admin' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.expense_entries'::regclass AND polname='expense_entries_insert_own' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.revenue_entries'::regclass AND polname='revenue_entries_select_own_or_admin' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.revenue_entries'::regclass AND polname='revenue_entries_insert_own' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.supplier_records'::regclass AND polname='supplier_records_select_own_or_admin' AND authenticated_role = ANY(polroles))
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid='public.trust_signals'::regclass AND polname='trust_signals_select_own_or_admin' AND authenticated_role = ANY(polroles))
  THEN RAISE EXCEPTION 'One or more ownership-scoped RLS policies are missing'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_policy p
    WHERE p.polrelid IN (
      'public.owners'::regclass,'public.businesses'::regclass,'public.activity_history'::regclass,
      'public.bot_sessions'::regclass,'public.credit_scores'::regclass,'public.expense_entries'::regclass,
      'public.revenue_entries'::regclass,'public.supplier_records'::regclass,'public.trust_signals'::regclass
    )
    AND (0 = ANY(p.polroles) OR anon_role = ANY(p.polroles))
  ) THEN RAISE EXCEPTION 'A public or anon RLS policy remains on an application table'; END IF;

  IF has_table_privilege('authenticated','public.owners','INSERT,UPDATE,DELETE')
     OR has_table_privilege('authenticated','public.businesses','INSERT,UPDATE,DELETE')
     OR NOT has_column_privilege('authenticated','public.businesses','business_name','UPDATE')
     OR NOT has_column_privilege('authenticated','public.businesses','business_type','UPDATE')
     OR NOT has_column_privilege('authenticated','public.businesses','location','UPDATE')
     OR has_column_privilege('authenticated','public.businesses','owner_id','UPDATE')
     OR has_table_privilege('authenticated','public.revenue_entries','INSERT')
     OR has_table_privilege('authenticated','public.expense_entries','INSERT')
  THEN RAISE EXCEPTION 'Authenticated table/column privileges do not match the merchant contract'; END IF;

  -- WhatsApp service_role access is limited to the columns and operations used by the bot.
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

  IF has_schema_privilege('anon','app_private','USAGE')
     OR NOT has_schema_privilege('authenticated','app_private','USAGE')
     OR has_schema_privilege('service_role','app_private','USAGE')
     OR has_table_privilege('anon','app_private.admin_users','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     OR has_table_privilege('authenticated','app_private.admin_users','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
     OR has_table_privilege('service_role','app_private.admin_users','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  THEN RAISE EXCEPTION 'app_private or admin_users privileges are too broad'; END IF;

  IF has_function_privilege('anon','app_private.is_app_admin()','EXECUTE')
     OR has_function_privilege('service_role','app_private.is_app_admin()','EXECUTE')
     OR NOT has_function_privilege('authenticated','app_private.is_app_admin()','EXECUTE')
  THEN RAISE EXCEPTION 'app_private admin helper execution grants are incorrect'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND has_function_privilege('anon',p.oid,'EXECUTE')
  ) THEN RAISE EXCEPTION 'anon can still execute a public-schema function'; END IF;

  IF NOT has_function_privilege('authenticated','public.create_initial_merchant(uuid,text,text,text,text,integer)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.create_additional_business(uuid,text,text,text)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.sync_verified_owner_phone()','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.create_revenue_entry(uuid,uuid,numeric,date)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.create_expense_entry(uuid,uuid,numeric,date,text,text)','EXECUTE')
     OR has_function_privilege('anon','public.create_revenue_entry(uuid,uuid,numeric,date)','EXECUTE')
     OR has_function_privilege('anon','public.create_expense_entry(uuid,uuid,numeric,date,text,text)','EXECUTE')
     OR has_function_privilege('service_role','public.create_revenue_entry(uuid,uuid,numeric,date)','EXECUTE')
     OR has_function_privilege('service_role','public.create_expense_entry(uuid,uuid,numeric,date,text,text)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.current_business_ids()','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.is_admin()','EXECUTE')
     OR has_function_privilege('anon','public.current_business_ids()','EXECUTE')
     OR has_function_privilege('anon','public.is_admin()','EXECUTE')
     OR has_function_privilege('service_role','public.current_business_ids()','EXECUTE')
     OR has_function_privilege('service_role','public.is_admin()','EXECUTE')
  THEN RAISE EXCEPTION 'Authenticated merchant RPC grants are missing or too broad'; END IF;

  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public'
      AND p.oid NOT IN (
        'public.create_initial_merchant(uuid,text,text,text,text,integer)'::regprocedure,
        'public.create_additional_business(uuid,text,text,text)'::regprocedure,
        'public.sync_verified_owner_phone()'::regprocedure,
        'public.create_revenue_entry(uuid,uuid,numeric,date)'::regprocedure,
        'public.create_expense_entry(uuid,uuid,numeric,date,text,text)'::regprocedure,
        'public.current_business_ids()'::regprocedure,
        'public.is_admin()'::regprocedure
      )
      AND has_function_privilege('authenticated',p.oid,'EXECUTE')
  ) THEN RAISE EXCEPTION 'authenticated can execute an unapproved public-schema function'; END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) acl
    LEFT JOIN pg_catalog.pg_roles grantee ON grantee.oid=acl.grantee
    WHERE d.defaclnamespace='public'::regnamespace
      AND d.defaclrole=(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='postgres')
      AND (acl.grantee=0 OR grantee.rolname IN ('anon','authenticated'))
  ) OR EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) acl
    LEFT JOIN pg_catalog.pg_roles grantee ON grantee.oid=acl.grantee
    WHERE d.defaclnamespace='app_private'::regnamespace
      AND d.defaclrole=(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='postgres')
      AND (acl.grantee=0 OR grantee.rolname IN ('anon','authenticated','service_role'))
  ) OR EXISTS (
    SELECT 1
    FROM pg_catalog.pg_default_acl d
    CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) acl
    LEFT JOIN pg_catalog.pg_roles grantee ON grantee.oid=acl.grantee
    WHERE d.defaclnamespace=0
      AND d.defaclobjtype='f'
      AND d.defaclrole=(SELECT oid FROM pg_catalog.pg_roles WHERE rolname='postgres')
      AND (acl.grantee=0 OR grantee.rolname IN ('anon','authenticated'))
  ) THEN RAISE EXCEPTION 'Default privileges still expose public/app_private objects to client roles'; END IF;

  IF pg_catalog.to_regclass('storage.objects') IS NULL OR pg_catalog.to_regclass('storage.buckets') IS NULL
  THEN RAISE EXCEPTION 'Supabase Storage schema is missing'; END IF;

  IF EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    WHERE c.relkind IN ('r','p') AND c.relname LIKE '%recovery%case%'
      AND n.nspname IN ('public','app_private','credo_private'))
  THEN RAISE EXCEPTION 'Recovery case tables must remain absent'; END IF;
END
$assertions$;

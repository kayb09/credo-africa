-- Promote the tested public-schema security controls into the root migration chain.
-- Additive policy/privilege changes only. No merchant rows are updated or deleted.
BEGIN;

DO $preflight$
BEGIN
  IF current_user <> 'postgres'
     AND NOT pg_catalog.pg_has_role(current_user, 'postgres', 'MEMBER') THEN
    RAISE EXCEPTION 'Run this migration as postgres or a member of postgres';
  END IF;
  IF pg_catalog.to_regclass('auth.users') IS NULL
     OR pg_catalog.to_regprocedure('auth.uid()') IS NULL
     OR pg_catalog.to_regclass('storage.objects') IS NULL
     OR pg_catalog.to_regclass('storage.buckets') IS NULL THEN
    RAISE EXCEPTION 'Supabase Auth and Storage objects are required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'supabase_admin') THEN
    RAISE EXCEPTION 'Expected Supabase role supabase_admin is missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(ARRAY[
      'owners','businesses','activity_history','bot_sessions','credit_scores',
      'expense_entries','revenue_entries','supplier_records','trust_signals'
    ]) AS required(name)
    WHERE pg_catalog.to_regclass('public.' || required.name) IS NULL
  ) THEN
    RAISE EXCEPTION 'One or more required Credo application tables are missing';
  END IF;
END
$preflight$;

CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS app_private.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT pg_catalog.now()
);
REVOKE ALL ON ALL TABLES IN SCHEMA app_private FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app_private FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION app_private.is_app_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM app_private.admin_users AS admin
    WHERE admin.user_id = auth.uid()
  )
$function$;

REVOKE ALL ON FUNCTION app_private.is_app_admin() FROM PUBLIC, anon, service_role;
GRANT USAGE ON SCHEMA app_private TO authenticated;
GRANT EXECUTE ON FUNCTION app_private.is_app_admin() TO authenticated;

-- Remove legacy anonymous and broad table policies captured in the audit snapshot.
DROP POLICY IF EXISTS "Allow anon insert activity" ON public.activity_history;
DROP POLICY IF EXISTS "Allow anon select" ON public.activity_history;
DROP POLICY IF EXISTS "Allow anon select" ON public.bot_sessions;
DROP POLICY IF EXISTS "Allow anon select" ON public.businesses;
DROP POLICY IF EXISTS "Service role full access on businesses" ON public.businesses;
DROP POLICY IF EXISTS "Allow anon select" ON public.credit_scores;
DROP POLICY IF EXISTS "Allow anon select" ON public.expense_entries;
DROP POLICY IF EXISTS "Allow anon select" ON public.owners;
DROP POLICY IF EXISTS "Service role full access on owners" ON public.owners;
DROP POLICY IF EXISTS "Allow anon select" ON public.revenue_entries;
DROP POLICY IF EXISTS "Allow anon select" ON public.supplier_records;
DROP POLICY IF EXISTS "Allow anon select" ON public.trust_signals;

DROP POLICY IF EXISTS owners_select_own ON public.owners;
DROP POLICY IF EXISTS businesses_select_own ON public.businesses;
DROP POLICY IF EXISTS owners_select_own_or_admin ON public.owners;
DROP POLICY IF EXISTS businesses_select_own_or_admin ON public.businesses;
DROP POLICY IF EXISTS businesses_update_own ON public.businesses;
DROP POLICY IF EXISTS activity_history_select_own_or_admin ON public.activity_history;
DROP POLICY IF EXISTS bot_sessions_select_admin ON public.bot_sessions;
DROP POLICY IF EXISTS credit_scores_select_own_or_admin ON public.credit_scores;
DROP POLICY IF EXISTS expense_entries_select_own_or_admin ON public.expense_entries;
DROP POLICY IF EXISTS expense_entries_insert_own ON public.expense_entries;
DROP POLICY IF EXISTS revenue_entries_select_own_or_admin ON public.revenue_entries;
DROP POLICY IF EXISTS revenue_entries_insert_own ON public.revenue_entries;
DROP POLICY IF EXISTS supplier_records_select_own_or_admin ON public.supplier_records;
DROP POLICY IF EXISTS trust_signals_select_own_or_admin ON public.trust_signals;

ALTER TABLE public.owners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revenue_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trust_signals ENABLE ROW LEVEL SECURITY;

-- Revoke all client table, sequence and RPC privileges before granting the exact app contract.
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- PostgreSQL grants EXECUTE on newly-created functions to PUBLIC by default.
-- Revoke that global default for both Supabase migration-owner roles; the three
-- authenticated application RPCs are granted explicitly below.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA app_private
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA app_private
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA app_private
  REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA app_private
  REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE
  public.owners,
  public.businesses,
  public.activity_history,
  public.bot_sessions,
  public.credit_scores,
  public.expense_entries,
  public.revenue_entries,
  public.supplier_records,
  public.trust_signals
TO authenticated;

GRANT UPDATE (business_name, business_type, location)
  ON TABLE public.businesses TO authenticated;
GRANT INSERT ON TABLE public.revenue_entries, public.expense_entries
  TO authenticated;

CREATE POLICY owners_select_own_or_admin
  ON public.owners FOR SELECT TO authenticated
  USING (auth_user_id = (SELECT auth.uid()) OR app_private.is_app_admin());

CREATE POLICY businesses_select_own_or_admin
  ON public.businesses FOR SELECT TO authenticated
  USING (
    app_private.is_app_admin()
    OR EXISTS (
      SELECT 1
      FROM public.owners AS owner
      WHERE owner.id = businesses.owner_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY businesses_update_own
  ON public.businesses FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.owners AS owner
      WHERE owner.id = businesses.owner_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.owners AS owner
      WHERE owner.id = businesses.owner_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY activity_history_select_own_or_admin
  ON public.activity_history FOR SELECT TO authenticated
  USING (
    app_private.is_app_admin()
    OR EXISTS (
      SELECT 1
      FROM public.businesses AS business
      JOIN public.owners AS owner ON owner.id = business.owner_id
      WHERE business.id = activity_history.business_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY bot_sessions_select_admin
  ON public.bot_sessions FOR SELECT TO authenticated
  USING (app_private.is_app_admin());

CREATE POLICY credit_scores_select_own_or_admin
  ON public.credit_scores FOR SELECT TO authenticated
  USING (
    app_private.is_app_admin()
    OR EXISTS (
      SELECT 1
      FROM public.businesses AS business
      JOIN public.owners AS owner ON owner.id = business.owner_id
      WHERE business.id = credit_scores.business_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY expense_entries_select_own_or_admin
  ON public.expense_entries FOR SELECT TO authenticated
  USING (
    app_private.is_app_admin()
    OR EXISTS (
      SELECT 1
      FROM public.businesses AS business
      JOIN public.owners AS owner ON owner.id = business.owner_id
      WHERE business.id = expense_entries.business_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY expense_entries_insert_own
  ON public.expense_entries FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.businesses AS business
      JOIN public.owners AS owner ON owner.id = business.owner_id
      WHERE business.id = expense_entries.business_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY revenue_entries_select_own_or_admin
  ON public.revenue_entries FOR SELECT TO authenticated
  USING (
    app_private.is_app_admin()
    OR EXISTS (
      SELECT 1
      FROM public.businesses AS business
      JOIN public.owners AS owner ON owner.id = business.owner_id
      WHERE business.id = revenue_entries.business_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY revenue_entries_insert_own
  ON public.revenue_entries FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.businesses AS business
      JOIN public.owners AS owner ON owner.id = business.owner_id
      WHERE business.id = revenue_entries.business_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY supplier_records_select_own_or_admin
  ON public.supplier_records FOR SELECT TO authenticated
  USING (
    app_private.is_app_admin()
    OR EXISTS (
      SELECT 1
      FROM public.businesses AS business
      JOIN public.owners AS owner ON owner.id = business.owner_id
      WHERE business.id = supplier_records.business_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY trust_signals_select_own_or_admin
  ON public.trust_signals FOR SELECT TO authenticated
  USING (
    app_private.is_app_admin()
    OR EXISTS (
      SELECT 1
      FROM public.businesses AS business
      JOIN public.owners AS owner ON owner.id = business.owner_id
      WHERE business.id = trust_signals.business_id
        AND owner.auth_user_id = (SELECT auth.uid())
    )
  );

GRANT EXECUTE ON FUNCTION public.create_initial_merchant(uuid, text, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_additional_business(uuid, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_verified_owner_phone() TO authenticated;

-- Client-side verification uploads remain disabled until a separately reviewed consent flow exists.
DROP POLICY IF EXISTS "Allow anon upload to verifications" ON storage.objects;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE storage.objects FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE storage.buckets FROM PUBLIC, anon, authenticated;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'verifications',
  'verifications',
  false,
  8388608,
  ARRAY['image/jpeg','image/png','image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

COMMIT;

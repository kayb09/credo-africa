# Supabase Storage hardening runbook

**Status:** Operator action required; no hosted Storage changes have been made.  
**Scope:** Legacy `verifications` bucket and `storage.objects` policies.

## Why this is a gate

The historical migration `20261016053445_onboarding_upload_and_activity_policies.sql` creates the policy `Allow anon upload to verifications` for anonymous inserts into bucket `verifications`. The root hardening migration intentionally leaves Storage-owned policies and bucket visibility unchanged.

The feature branch pauses image and receipt uploads in application code, but that does not remove the hosted Storage policy. The production WhatsApp function and hosted Storage configuration remain unchanged.

## Read-only inspection

Run these queries in the intended Supabase project's SQL editor before making changes:

```sql
SELECT id, name, public, file_size_limit, allowed_mime_types
FROM storage.buckets
WHERE id = 'verifications';

SELECT
  p.polname,
  p.polcmd,
  ARRAY(
    SELECT CASE WHEN role_oid = 0 THEN 'PUBLIC' ELSE r.rolname END
    FROM unnest(p.polroles) AS role_oid
    LEFT JOIN pg_roles r ON r.oid = role_oid
  ) AS roles,
  pg_catalog.pg_get_expr(p.polqual, p.polrelid) AS using_expression,
  pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid) AS with_check_expression
FROM pg_catalog.pg_policy p
WHERE p.polrelid = 'storage.objects'::regclass
ORDER BY p.polname;

SELECT
  has_table_privilege('anon', 'storage.objects', 'SELECT') AS anon_select,
  has_table_privilege('anon', 'storage.objects', 'INSERT') AS anon_insert,
  has_table_privilege('anon', 'storage.objects', 'UPDATE') AS anon_update,
  has_table_privilege('anon', 'storage.objects', 'DELETE') AS anon_delete;

SELECT bucket_id, count(*) AS object_count
FROM storage.objects
WHERE bucket_id = 'verifications'
GROUP BY bucket_id;
```

These queries inspect bucket visibility, policies, anonymous table privileges and object count. They do not reveal the contents of stored objects and do not change data.

## Required operator actions

1. Work in staging first. Confirm the exact project and environment before changing anything.
2. In **Storage → Buckets**, locate `verifications` and ensure **Public bucket** is disabled.
3. In **Storage → Policies**, remove the legacy `Allow anon upload to verifications` policy from `storage.objects`.
4. Confirm there is no `PUBLIC` or `anon` policy allowing SELECT, INSERT, UPDATE or DELETE for the bucket.
5. Keep uploads disabled until consent, private object ownership, file validation, malware/content checks, retention, deletion and backup expiry are approved and tested.
6. Review existing objects and their access history. Do not bulk-delete evidence without an approved retention/legal-hold decision.
7. Test that anonymous upload and read attempts fail, that an authenticated merchant cannot access another merchant's objects, and that any approved signed URL expires as configured.
8. Record the operator, date, project, policy changes, test results and any retained/deleted objects.

## Do not do

- Do not make the change directly in production without an approved change window and backup/rollback plan.
- Do not make the bucket public to simplify onboarding.
- Do not re-enable document, selfie, business-photo or receipt uploads until the privacy and retention gates are complete.
- Do not claim that the feature-branch upload pause protects the currently deployed production service.

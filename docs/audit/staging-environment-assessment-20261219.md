# Credo staging environment assessment and alignment

**Updated:** 19 December 2026
**Target:** `credo-africa-staging` (`hqxgpmopjtgggldolimz`)
**Region / database:** `eu-west-1` / PostgreSQL `17.12.0.000`
**Status:** Database schema aligned and verified; hosted Auth, Storage and operational acceptance remain open.

## Project health and migration history

The project is `ACTIVE_HEALTHY`.

The migration ledger now contains the original baseline plus nine forward-only staging migrations:

| Version | Migration |
|---|---|
| 20261124135801 | staging_public_schema_baseline |
| 20261219080517 | staging_grant_authenticated_public_schema_usage |
| 20261219080525 | staging_merchant_onboarding_foundation |
| 20261219080532 | staging_sync_verified_owner_phone |
| 20261219080540 | staging_scope_service_role_identity_table_privileges |
| 20261219080547 | staging_harden_public_access_and_storage |
| 20261219080557 | staging_add_merchant_activity_entry_rpcs |
| 20261219080603 | staging_activity_entry_idempotency |
| 20261219080611 | staging_add_authenticated_business_scope_helpers |
| 20261219080619 | staging_stock_purchasing_v1 |

The forward SQL is stored under `supabase/staging/migrations/`, outside the root production migration directory. It mirrors already-tested application migrations and adds the schema-usage grant required by this staging baseline. No historical production migration chain was replayed.

## Live schema and data boundary

The aligned database contains 13 public application tables:

- The nine baseline tables: `owners`, `businesses`, `credit_scores`, `bot_sessions`, `revenue_entries`, `expense_entries`, `supplier_records`, `trust_signals`, and `activity_history`.
- Four stock/purchasing tables: `inventory_items`, `purchase_records`, `stock_movements`, and `stock_snapshots`.

All 13 public application tables have RLS enabled. The stock/purchasing tables have their ownership policies installed. The private `app_private` schema contains onboarding idempotency records and the private admin-user table; client roles do not have direct table access to these records.

The verified identity relationship is `owners.auth_user_id` to `auth.users.id`, with businesses linked through `businesses.owner_id`. Businesses do not have a separate `auth_user_id` column.

At final verification:

- All 13 public application tables contained zero rows.
- `auth.users` contained zero users.
- `storage.buckets` and `storage.objects` contained zero rows.
- No merchant test accounts or sample businesses were left in hosted staging.

## Access-control verification

Read-only live SQL checks passed:

- `authenticated` has `USAGE` on `public`; `anon` does not.
- `anon` cannot select from `owners`.
- `authenticated` has the intended owner/business reads, constrained by RLS.
- Service-role access on `owners` and `businesses` is column-scoped for the WhatsApp integration contract; the service role has no owner-row update grant, and its business update grant is limited to `monthly_revenue`.
- All four stock/purchasing tables have RLS enabled.
- No Storage bucket, object or Storage policy was created by this alignment.

## Security-linter review

The live Supabase security linter reports no critical-severity findings. It reports five warnings because signed-in users can execute these `SECURITY DEFINER` RPCs:

- `create_initial_merchant`
- `create_additional_business`
- `create_revenue_entry`
- `create_expense_entry`
- `sync_verified_owner_phone`

These are intentional application RPCs. Review of their live definitions confirmed:

- Each has an empty function `search_path` and uses qualified object references.
- Each requires a non-null `auth.uid()`.
- Initial onboarding prevents an account from linking a second owner and rejects phone collisions for manual review.
- Additional-business, revenue and expense RPCs verify that the target business belongs to the authenticated owner.
- Phone synchronization reads only the current authenticated user's confirmed Auth phone, locks that user's owner row and rejects a phone already assigned to another owner.
- Anonymous execution is denied for all five functions.

The five linter warnings are therefore documented as intentional for this staging release, not silently suppressed. They must be re-reviewed as part of the production security sign-off. This is not a blanket acceptance of future `SECURITY DEFINER` functions.

## Automated validation evidence

The dedicated staging-alignment workflow passed in [GitHub Actions run 50462951864](https://github.com/kayb09/credo-africa/actions/runs/50462951864), commit `d5b14fffded2832bd5998b5d2ae11244b1201ec4`.

It applied the captured baseline and all nine forward migrations to a disposable local Supabase database, then passed:

- Complete schema, grants, RLS and Storage-boundary assertions.
- Two-merchant tenant-isolation SQL checks.
- PostgreSQL 17 concurrency regression: **3/3**, including a 16-client, 8-second run with zero failed transactions, zero deadlocks and a reconciled stock ledger.
- Multi-item and transaction-isolation regression: **30/30**.
- Full Chromium merchant activity and stock/purchasing journey: **1/1**.

The browser journey covered business onboarding, a sale, an expense, inventory creation, supplier purchase, stock movement and physical-count variance reconciliation. The hosted staging database itself was not used as the browser-test database; these browser tests ran against the disposable local Supabase instance built from the exact staging baseline and migration files.

The separate Auth integration workflow, including email/SMS Auth and Recovery Officer MFA/authorization coverage, previously passed in [GitHub Actions run 50460899977](https://github.com/kayb09/credo-africa/actions/runs/50460899977). Hosted staging Auth configuration and SMTP delivery have not yet been acceptance-tested.

## Recovery and deployment boundary

The hosted staging database was empty immediately before the migration application: zero public application rows, zero Auth users, zero Storage buckets and zero Storage objects. All nine migrations were applied successfully and recorded in the migration ledger.

The current management connector did not expose the project's backup-retention or restore-point inventory, so a pre-change backup was not independently confirmed and no restore was performed. The migration set is forward-only. If schema recovery is required, use a verified Supabase backup; do not attempt ad-hoc object drops. Since the project had no application or Auth data at application time, the documented empty staging baseline can also be used as a rebuild reference after reviewing project-level Auth/API settings.

The following were not changed:

- Production Supabase project `mfvhurvsgnzltkwvmoki`.
- Production merchant rows, Storage buckets or objects.
- Production Edge Functions, scheduled jobs, secrets or Vercel deployment.
- The separate Mzansi Tax Assist project or files.

## Remaining staging and production gates

1. Verify hosted staging Auth settings, email confirmation/SMTP, phone OTP provider configuration and admin MFA.
2. Create controlled synthetic staging users and complete a real hosted staging browser journey; remove the test data afterward.
3. Design and test private Storage buckets, object ownership, signed URL rules, deletion and backup expiry before enabling receipt uploads. Uploads remain paused.
4. Implement and test consent capture, retention enforcement, deletion workflows, legal holds, backup expiry and access-log review.
5. Obtain South African legal review of POPIA roles, lawful basis, operator contracts, cross-border processing and any future credit-assessment or institutional data-sharing model. No POPIA-compliance certification or credit-bureau classification is claimed.
6. Complete operational controls: admin lifecycle, incident response, monitoring, restore testing and documented support.
7. Independently re-review the five intentional `SECURITY DEFINER` warnings before production approval.

## Decision

The hosted staging **database schema is now aligned and technically validated**. Credo is not thereby production-ready. Do not enable uploads, onboard real pilot merchants to this environment, merge to `main`, or deploy to production until the remaining Auth, Storage, privacy, legal and operational gates are signed off.

## Supabase documentation

Storage access control and private-bucket behavior:
https://supabase.com/docs/guides/storage/security/access-control
https://supabase.com/docs/guides/storage/buckets/fundamentals

Security-definer linter reference:
https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable

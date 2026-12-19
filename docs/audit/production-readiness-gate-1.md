# Credo Production Readiness Gate 1

**Updated:** 19 December 2026
**Branch:** `credo-merchant-identity-v1`
**Overall status:** Core technical checks passed and the hosted staging database is aligned. The production gate remains **open**.

## Completed technical work

- Added a local-only Supabase migration workflow. It refuses a hosted project link and applies the root migration chain only to a disposable local stack.
- Hardened the public database surface for anonymous and authenticated clients, including owner/business row-level security and direct-write restrictions.
- Scoped the server-side `service_role` privileges on `owners` and `businesses` to the exact column-level lookups, inserts and monthly-revenue update required by the WhatsApp bot. The schema assertion checks this contract.
- Added merchant-owned sales and expense RPCs with positive-amount validation, owner checks and request-ID idempotency.
- Added the stock and purchasing ledger: inventory items, supplier purchase records, stock movements, physical-count snapshots and a security-invoker stock-balance view.
- Added a merchant web workflow for sales, expenses, inventory, purchases, stock movements and physical counts.
- Kept recovery decisions behind individual authenticated Recovery Officer authorization and the existing tested appeal controls.
- Kept the WhatsApp image/receipt upload pause in the feature branch only; no production Edge Function was changed.

## Completed isolated CI evidence

The 19 December staging-alignment CI run passed in [GitHub Actions run 50462951864](https://github.com/kayb09/credo-africa/actions/runs/50462951864), commit `d5b14fffded2832bd5998b5d2ae11244b1201ec4`:

- Captured staging baseline plus all nine forward-only staging migrations applied successfully to disposable local Supabase.
- Full schema, privilege, RLS and Storage-boundary assertions passed.
- Two-merchant tenant-isolation SQL checks passed.
- PostgreSQL 17 concurrency regression: **3/3**, including 16 clients over 8 seconds, zero failed transactions, zero deadlocks and reconciled stock ledger.
- Multi-item and transaction-isolation regression: **30/30**.
- Chromium merchant workflow: **1/1**, covering business onboarding, sale, expense, inventory item, supplier purchase, stock movement and physical-count variance reconciliation.

The separate Auth integration workflow, including real local email/SMS Auth and Recovery Officer MFA/private role authorization, passed in [GitHub Actions run 50460899977](https://github.com/kayb09/credo-africa/actions/runs/50460899977). It uses its own isolated Supabase and Mailpit setup. Hosted staging Auth delivery/configuration has not yet been tested.

The earlier isolated security regression workflow passed in [GitHub Actions run 50323501873](https://github.com/kayb09/credo-africa/actions/runs/50323501873). At the 19 December cafÃ© workstation checkpoint, product-claims and WhatsApp security tests passed **10/10**, and Auth client plus Recovery Officer authorization unit tests passed **20/20**.

## Hosted staging database alignment

The project `credo-africa-staging` (`hqxgpmopjtgggldolimz`) was aligned using nine forward-only migrations after its documented baseline. The migration files are stored under `supabase/staging/migrations/`, outside the root production migration chain.

Live verification confirms:

- 13 public application tables, all with RLS enabled.
- Auth-linked merchant identity via `owners.auth_user_id`; businesses remain linked through `businesses.owner_id`.
- Four stock/purchasing tables and their ownership policies.
- Anonymous users have no public schema usage or owner-row SELECT access.
- Service-role identity-table access is column-scoped.
- All application tables, Auth users, Storage buckets and Storage objects were empty after alignment.
- No Storage bucket or Storage policy was created.

The linter reports no critical-severity findings. It reports five warnings for authenticated execution of the intended `SECURITY DEFINER` merchant RPCs. Their definitions were reviewed: each uses an empty search path, requires `auth.uid()`, and performs account/ownership checks; anonymous execution is denied. These warnings are documented in `docs/audit/staging-environment-assessment-20261219.md` and still require independent production sign-off.

The staging database alignment does not mean the hosted staging application has passed Auth delivery or browser acceptance. The browser workflow above ran against the disposable local database built from the exact staging baseline and migration files. No test accounts were created in hosted staging.

## Remaining production gates

1. **Hosted staging Auth acceptance:** verify email confirmation/SMTP, phone OTP provider configuration, admin MFA and the complete merchant browser journey using controlled synthetic staging users.
2. **Storage review:** design and test private buckets, object ownership, signed URL rules, old receipt/image objects, deletion and backup expiry. No staging bucket currently exists. The production Storage state has not been inspected. Uploads remain paused.
3. **Privacy operations:** implement and test consent capture, retention enforcement, deletion workflows, legal holds, backup expiry and access-log review.
4. **South African legal review:** confirm POPIA role allocation, lawful basis, operator contracts, cross-border processing and the regulatory treatment of any future credit-assessment or institutional data-sharing model. No POPIA-compliance certification or credit-bureau classification is claimed.
5. **Operational controls:** complete admin MFA and role lifecycle, incident response, monitoring, restore testing and documented support procedures.
6. **Security sign-off:** independently review the five intentional `SECURITY DEFINER` linter warnings and confirm the least-privilege RPC contract before production release.

## Deployment and data boundary

All work remains on `credo-merchant-identity-v1`. It has not been merged to `main`, deployed to the production Vercel application or applied to the production Supabase project. The staging project was the only hosted database changed. No production merchant rows, Storage buckets or objects were changed. The production WhatsApp function and its current upload behaviour remain unchanged.

## Decision

**Do not describe Credo as production-ready yet.** The core technical foundation has passed isolated CI and the hosted staging database schema is aligned. The next release candidate must pass hosted Auth/merchant acceptance and the privacy, Storage, operational and legal gates before production deployment or investor claims of production readiness.

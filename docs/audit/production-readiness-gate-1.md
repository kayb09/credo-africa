# Credo Production Readiness Gate 1

**Date:** 18 December 2026  
**Branch:** `credo-merchant-identity-v1`  
**Overall status:** Core technical checks passed in isolated CI; production gate remains **open**.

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

The completed root-chain CI run on 18 December passed:
- Full root migration chain and schema contract.
- Two-synthetic-merchant tenant isolation, including sales/expense idempotency, stock purchase, stock movement, physical-count variance posting, append-only ledger protections and cross-merchant access rejection.
- PostgreSQL 17 concurrency regression: **3/3**.
- Multi-item and transaction-isolation regression: **30/30**.
- 16-client, 8-second concurrency benchmark with zero deadlocks and reconciled stock balance.

The latest code checkpoint was validated on 19 December 2026:

- Root migration chain, schema contract, two-merchant tenant-isolation SQL, PostgreSQL 17 concurrency and multi-item regressions, and the full Chromium merchant journey all passed in [GitHub Actions run 50460899944](https://github.com/kayb09/credo-africa/actions/runs/50460899944), commit `2ce6f5ecfe6587b805fe3a9718c430f5fecb4654`.
- The separate local Supabase Auth workflow, including Recovery Officer MFA and private role authorization plus Chromium merchant-screen verification, passed in [GitHub Actions run 50460899977](https://github.com/kayb09/credo-africa/actions/runs/50460899977), on the same commit.
- The isolated security regression workflow passed in [GitHub Actions run 50323501873](https://github.com/kayb09/credo-africa/actions/runs/50323501873).
- On the café workstation at the same code checkpoint, the product-claims and WhatsApp security tests passed **10/10**, and the Auth client plus Recovery Officer authorization unit tests passed **20/20**.
- The browser workflow completed **1/1**: synthetic merchant registration, business onboarding, sale, expense, inventory item, supplier purchase, stock movement and physical count with variance reconciliation.

The only later commit in this branch is this 19 December staging-assessment document; it does not change application code or migrations. The café workstation was fast-forwarded to the branch head and its worktree was clean.

These results close the isolated technical validation portion of Gate 1. They do not close the hosted staging, Storage, privacy/legal or operational gates below.

## Remaining production gates

1. **Full stock UI end-to-end test:** run the add-item, purchase, movement and physical-count forms against a disposable local/staging merchant account. The backend SQL, RLS and concurrency contracts are tested; this is not a substitute for exercising every form in a browser.
2. **Storage review:** inspect bucket visibility, object ownership, signed URL rules, old receipt/image objects, deletion and backup expiry. Uploads remain paused in this branch.2. **Storage review:** the historical migration `20261016053445_onboarding_upload_and_activity_policies.sql` creates an anonymous `INSERT` policy on `storage.objects` for bucket `verifications`. The root hardening migration intentionally leaves Storage-owned policies unchanged. An authorized Storage operator must remove that legacy policy, confirm the bucket is private, inspect signed URL rules and existing objects, and verify deletion/backup expiry. The hosted bucket's current visibility has not been checked. Uploads remain paused in this branch only.
3. **Privacy operations:** implement and test consent capture, retention enforcement, deletion workflows, legal holds, backup expiry and access-log review.
4. **South African legal review:** confirm the POPIA role allocation, lawful basis, operator contracts, cross-border processing and the regulatory treatment of any future credit-assessment or institutional data-sharing model. No POPIA-compliance certification or credit-bureau classification is claimed.
5. **Operational controls:** complete admin MFA and role lifecycle, incident response, monitoring, restore testing and documented support procedures.
6. **Staging release:** only after the above reviews, deploy to a separate staging project with synthetic data and run a complete browser-based merchant journey.

## Deployment and data boundary

All work is on `credo-merchant-identity-v1`. It has not been merged to `main`, deployed to the production Vercel application or applied to the hosted Supabase project. No production merchant rows were changed. The production WhatsApp function and its current upload behaviour remain unchanged.

## Decision

**Do not describe Credo as production-ready yet.** The isolated technical foundation is substantially stronger, and the core merchant activity and stock workflows now exist in the feature branch. The next release candidate must pass the full browser journey in staging and the privacy, storage, operational and legal gates before production deployment or investor claims of production readiness.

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

The isolated security regression suite, inline JSX parser, merchant Auth client tests, Recovery Officer authorization tests and merchant identity tests passed. A Chromium-based merchant-screen integration run also passed.

A repeat root-chain run and a further security run are being executed after the latest documentation and UI changes. They must finish successfully before this checkpoint is treated as final.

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

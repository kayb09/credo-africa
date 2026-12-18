# Credo current product surface review

**Review date:** 18 December 2026  
**Branch:** `credo-merchant-identity-v1`  
**Scope:** repository source review only. No hosted Supabase data, live Edge Function, or production deployment was accessed or changed.

## Current web experience

The web application currently supports:

- Email/password, phone OTP, email magic-link and Google sign-in flows.
- Initial owner and basic business profile creation.
- Viewing the signed-in owner's business profiles.
- Adding another business through the authenticated RPC.

The merchant portal now supports a first daily-management workflow: merchants can record sales and expenses, view recent entries, manage stock items and balances, record supplier purchases, post stock movements, and submit physical counts. Sales and expense writes use owner-checked, request-idempotent SECURITY DEFINER RPCs; authenticated clients cannot insert directly into those tables. Stock and purchasing use RLS-scoped tables, append-only ledgers, server-side triggers, and request IDs for retry reconciliation. The portal still lacks supplier directories, purchase orders, bulk-buying coordination, shared-delivery workflows, automated demand forecasting, and a complete activity-history view.

## WhatsApp experience

The branch's WhatsApp Edge Function supports merchant-submitted sales, weekly sales, expense and stock-spend entries, and a status response. Supplier receipt-image capture is paused in this branch.

The old status response calculated a percentage and tier from entry counts and labelled it a Credo trust level. Those numbers were not a validated score. The branch now reports activity counts only, explicitly says records are merchant-submitted and unverified, and no longer writes the hard-coded confidence values into `trust_signals`.

Earlier bot versions requested an ID/passport image, selfie holding the document, stall/shop photo, owner-at-stall photo and optional receipt images. This branch now pauses all image and receipt uploads, including for sessions part-way through the old flow. The formal versioned consent record, complete retention/deletion workflow and verified cross-border/operator notice are not yet implemented. The pause must remain until those controls are approved.

## Security work in this branch

- The branch's WhatsApp Edge Function now verifies Twilio webhook signatures before processing the request.

**Storage operator gate:** the historical migration `20261016053445_onboarding_upload_and_activity_policies.sql` creates an anonymous `INSERT` policy on `storage.objects` for bucket `verifications`. The later root hardening migration deliberately does not alter Storage-owned policies or bucket visibility. The bucket's current public/private setting and existing object exposure have not been verified against hosted Supabase. Treat anonymous upload access as unresolved until an authorized Storage operator removes the legacy policy, confirms the bucket is private, and reviews existing objects and backup expiry.
- The handler fails closed if `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` or `TWILIO_WEBHOOK_URL` is missing.
- The reusable security helper contains bounded media-fetch logic for canonical HTTPS Twilio media URLs, rejects redirects and unsupported content types, and enforces an 8 MiB response limit. It is not currently called by the handler because image uploads are paused.
- TwiML output escapes untrusted message content.
- The webhook-verification helper is covered by Node tests; a source-wiring regression checks that authentication occurs before form-field or database access.
- `TWILIO_WEBHOOK_URL` must match the exact HTTPS URL configured in Twilio before a future deployment. No live secret or Twilio setting was changed.

## Public claims and notices

The landing page has been revised to describe the current account, business-profile and WhatsApp activity-record capabilities. Unsupported claims about AI risk scoring, a lender marketplace, loan offers and unverified market metrics have been removed.

The privacy notice and terms are marked under review. The former data-compliance declaration has been replaced with a status notice that does not claim full POPIA compliance. Hosting region, sub-processors, cross-border arrangements, retention and deletion procedures still require verification and South African legal review.

## Remaining production-readiness gates

1. Approve and implement versioned, auditable consent for web and WhatsApp channels.
2. Complete retention, deletion, backup-expiry, legal-hold and data-subject request workflows.
3. Verify storage bucket access, operator agreements, hosting region and cross-border safeguards.
4. Decide whether identity-document, selfie, stall-photo and receipt-image collection remains necessary; keep it disabled until the privacy controls are approved.
5. Complete the merchant web workflow for activity records and stock/purchasing with tenant-isolation and evidence-quality tests.
6. Run end-to-end tests using synthetic test merchants, then prepare a truthful investor walkthrough.


The root migration chain, schema contract and two-synthetic-merchant tenant-isolation test passed in isolated local Supabase CI on 18 December 2026. The test verified own-row visibility, cross-merchant insert rejection, blocked direct activity-table writes, idempotent sales/expense retries, stock purchases, movements, physical-count reconciliation, immutable ledger protections, and protection against cross-merchant business updates. The same root-chain CI run passed PostgreSQL 17 concurrency tests 3/3 and multi-item/isolation tests 30/30, including zero deadlocks and ledger reconciliation. This is isolated technical evidence, not a live production audit.

## Deployment boundary

All changes described in this review are on the `credo-merchant-identity-v1` feature branch. They have not been merged to `main`, deployed as the production Vercel application, or applied to the hosted Supabase project. No production merchant rows were modified. The WhatsApp image and receipt-upload pause exists only in this branch; the currently deployed WhatsApp function remains unchanged until a separately approved deployment. Do not treat the branch pause as active in production.

## Root migration security work
The existing `20261218160000_scope_service_role_identity_table_privileges.sql` migration also narrows the server-side `service_role` contract for `owners` and `businesses`: the WhatsApp bot receives only the required column-level lookups and inserts, plus `monthly_revenue` updates on businesses. It cannot update owner rows, delete either identity table, or freely update business profile columns. The schema assertion checks this exact privilege contract.


A new additive root migration, `20261218170000_harden_public_access_and_storage.sql`, is being validated in isolated local Supabase CI. It removes legacy anonymous policies, enables RLS across the nine application tables, applies owner-scoped authenticated policies, revokes anonymous/public execution on public-schema RPCs, and grants authenticated execution only to the three current merchant RPCs. It also creates an empty private admin registry and a narrowly scoped admin-check function. It does not update or delete merchant rows.

The migration intentionally does not change Storage ACLs or bucket visibility: the `postgres` migration role in the isolated Supabase environment is not the owner of `storage.objects`. Existing object visibility and Storage-owner privileges therefore remain a separate security gate. Image and receipt uploads are paused in this branch while that review and the consent work are completed.

The separate `supabase_admin` default-privilege draft is also not applied by this migration because the migration role cannot alter another role's defaults. The current repository schema snapshot shows postgres-owned defaults; any `supabase_admin`-owned public-schema defaults must be checked and handled by the authorized role owner if present.

## Deployment status

All changes described here are branch-only. They have not been merged into `main`, deployed to Vercel or Supabase, or applied to hosted merchant data. A passing CI run does not certify legal compliance or production readiness.

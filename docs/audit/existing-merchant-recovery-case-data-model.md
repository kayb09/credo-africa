# Existing merchant recovery — private case data model

**Status:** Local disposable-environment implementation candidate, 17 December 2026. Not a production migration. No hosted Supabase project was accessed or changed.

## 1. Scope

This model translates the approved no-match intake, appeal, evidence, retention, and Recovery Officer policies into private relational records. It is currently installed only in the disposable local Supabase Auth integration project.

It creates:
- private recovery cases, including recovery requests and linked appeal records;
- minimal evidence-verification metadata, without raw documents or claimant-uploaded files;
- recovery audit events;
- indexes and constraints for idempotency, one open recovery request per claimant, one appeal per rejected case, and self-decision prevention.

It does not create a claimant intake endpoint, claimant status endpoint, Recovery Officer queue, decision endpoint, role-assignment activation, owner-link operation, deletion job, or production migration.

## 2. Recovery case fields

The claimant identity is stored as the Auth UUID obtained by a future trusted endpoint. The no-match intake fields are previous business name, general trading area, business category, approximate profile-use period, historic phone status, and optional short explanation. The schema constrains lengths and allowed categories.

The private candidate owner UUID is nullable and is never returned to the claimant. It is intentionally not foreign-keyed in this isolated fixture because the local Auth-only test project does not install the merchant schema. A production migration must add and validate the appropriate FK against the actual public.owners schema after a fresh schema inspection.

Recovery cases distinguish recovery and appeal. Appeals reference their original case. A database trigger rejects appeal creation unless the parent is a rejected recovery case and the 30-day deadline has not passed. A unique index permits at most one appeal per parent case.

The parent rejected case stores rejected_at and an appeal_deadline exactly 30 days later. A separate trusted operation must set both atomically when recording a rejection.

## 3. Evidence metadata

Evidence records store class A-E, approved source category, verification method, verification timestamp, outcome, independence grouping, a short limitation note, and the Auth UUID of the recorder. They do not store OTP values, identity documents, selfies, financial statements, full supplier contact details, or unnecessary personal narratives.

The schema records evidence facts; it does not itself decide whether the approved minimum combinations are met. A future trusted decision function must enforce the evidence matrix and independence rules, including the two-independent-B-source requirement for no-match cases.

## 4. Audit events

Audit events record case reference, actor UUID and role, event type, reason code, evidence classes, optional target owner UUID, correlation UUID, and timestamp. No claimant-facing access is granted.

The current fixture grants service-role select/insert only on the audit table. Append-only enforcement, controlled retention deletion, legal holds, and backup expiry reconciliation remain required before production adoption.

## 5. Access boundary

All three tables live in credo_private, have RLS enabled, and revoke table privileges from PUBLIC, anon, and authenticated. The service role has only the specific table privileges needed by future trusted server functions. This service credential is not human Recovery Officer authority; every privileged endpoint must still validate the caller's Auth identity, AAL2, and fresh active server-side role assignment.

## 6. Important implementation gaps

Before any live recovery:
- implement narrow authenticated request creation with server-derived claimant UUID, rate limiting, and idempotency;
- implement claimant status access that returns only opaque reference and neutral status;
- implement Recovery Officer case queue/detail/decision endpoints with fresh role and MFA checks;
- enforce evidence matrix, claimant self-decision prohibition, escalation and governance holds;
- implement transactional link only after approved decision, preserving owner/business UUIDs and writing audit atomically;
- enforce audit immutability with a separately authorized retention purge path;
- implement approved expiry/retention/legal-hold controls and test backup reconciliation;
- add the production FK to the actual owners table and verify migration ordering against the complete hosted schema;
- complete security review and obtain separate authorization for any staging or production operation.

## 7. Verification boundary

The local integration test checks private-schema RLS and grants, service-role-only access, minimum evidence metadata insertion, duplicate open-case prevention, self-decision rejection, rejection-clock fields, and one-appeal-per-case enforcement. Passing tests in the disposable local project do not prove hosted configuration or production readiness.

[executed on device: DESKTOP-K9F8IL4 (63c8a34e-c165-4ab6-bb42-01002e899387)]

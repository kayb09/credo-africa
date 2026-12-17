# Existing merchant recovery — implementation architecture proposal

**Status:** Engineering proposal only. The founder has approved the Recovery Officer arrangement and evidence standard. This document proposes a technical review and decision path; it does not authorize schema changes, Edge Function deployment, live recovery, or production access.

## 1. Verified repository facts

Read-only inspection of the current feature branch on 17 December 2026 found:

- The merchant identity migration adds `owners.auth_user_id` and a unique partial index, and scopes merchant reads to the authenticated owner.
- The onboarding SQL functions derive merchant identity from `auth.uid()`; they do not accept a caller-supplied owner identity.
- A verified phone collision is deliberately stopped with a review-required error. The code does not automatically link the historical owner.
- The current Supabase Edge Functions are `whatsapp-bot` and `keep-alive`; neither is a merchant recovery operator interface.
- The repository does not yet contain a verified server-managed administrator or Recovery Officer role-assignment system.
- The former browser PIN/localStorage admin gate is not an acceptable authority mechanism and must not be reused.
- The recovery case table, decision endpoint, and link operation do not exist.

These findings describe repository files only. They do not establish the current hosted Supabase schema, policies, Auth settings, or deployed functions.

## 2. Recommended review channel

Use a private Recovery Officer screen inside Credo's authenticated administration area, backed by a dedicated Supabase Edge Function. Do not let the browser call a privileged SQL link function directly.

Proposed request and decision path:

1. The claimant signs in through Supabase Auth and submits a minimal recovery request from the merchant interface.
2. A narrow authenticated request endpoint creates an opaque case reference. It returns only a neutral pending status.
3. The Recovery Officer signs in using an individually assigned Auth identity and completes the required MFA/security controls before access to the recovery queue is granted.
4. The private admin screen calls a dedicated Edge Function with the user's access token.
5. The Edge Function validates the JWT with Supabase Auth, obtains the authenticated user ID from the verified identity, and checks a current server-managed Recovery Officer assignment from a private database table on every request.
6. The Edge Function returns only the minimum case information needed for review. It never lists candidate owners to claimants and never exposes the private schema.
7. The Recovery Officer records evidence checks and a reasoned decision. High-risk cases remain blocked until the approved evidence standard is met.
8. Only an approved decision can invoke a narrow transactional database operation that rechecks case state, owner linkage, claimant eligibility, current authority, and evidence requirements; locks the rows; updates only `owners.auth_user_id`; and writes an immutable audit event atomically.

The service-role key, if used inside the Edge Function, is only a technical database credential. It is never accepted as proof of human authority. The function must independently verify the calling human's Auth identity and current role.

## 3. Role assignment

- Store Recovery Officer assignments in a private schema inaccessible to anon and authenticated PostgREST clients.
- Store the immutable Auth user UUID, role, assignment status, assigned/revoked timestamps, and actor/audit reference.
- Check the active assignment against the database for every decision and link operation. Do not trust user-editable metadata, browser state, or a long-lived JWT role claim.
- Founder appointment is not activated until the founder's individual Auth identity is securely established and the assignment is installed through a controlled, audited administrative procedure.
- No self-service role assignment or public signup path may create an administrator or Recovery Officer.
- Revocation must take effect immediately for subsequent requests.
- The Recovery Officer cannot decide their own recovery case.

## 4. Case data and access boundaries

- Keep recovery cases, evidence metadata, role assignments, and audit events in a private schema.
- No direct table access for anon or authenticated clients.
- Claimants may create a request and read only a minimal status for their own case through narrow functions.
- Internal case details and candidate owner IDs are visible only to the authorized Recovery Officer endpoint.
- Evidence notes should describe verification outcomes and source categories, not collect unnecessary sensitive personal data.
- No identity documents, selfies, or raw financial statements in this milestone.
- All status transitions are server-controlled, validated, and audited.

## 5. Proposed separation of operations

Keep these responsibilities distinct:

- **Request intake:** authenticated claimant; no candidate selection and no approval authority.
- **Case review:** Recovery Officer Edge Function; checks active server-managed role and records evidence assessment.
- **Owner linking:** narrow transactional database function; callable only by the trusted backend after fresh authorization and policy checks.
- **Audit:** append-only records written in the same transaction as decisions and linking where applicable.

No browser JavaScript receives a service-role key. No general-purpose endpoint accepts an owner UUID from the claimant. No SQL function exposed to ordinary authenticated users can set `owners.auth_user_id`.

## 6. Release gates still required

Before implementing the recovery case schema or endpoints, approve:

1. This review-channel architecture.
2. The Recovery Officer's Auth identity establishment and secure role-assignment procedure.
3. A privacy-informed retention schedule for pending, rejected, expired, and completed cases and audit events.
4. A neutral no-match intake field list and safe response behavior.
5. A proportionate appeal/reconsideration process.
6. Security requirements for the operator screen, including MFA and session revocation.
7. A complete local test plan for RLS/private schema isolation, forged/stale tokens, role revocation, self-claim denial, evidence policy enforcement, concurrency, and audit atomicity.

Production configuration, hosted migrations, deployment, and real merchant linking require separate explicit authorization after local tests and review.


## 7. Founder decision — architecture approved

**Decision:** APPROVED by the founder on 17 December 2026.

The founder approves the review-channel architecture in this document as the direction for Credo's existing-merchant recovery system:

- private authenticated Recovery Officer screen inside Credo;
- dedicated Supabase Edge Function as the trusted review boundary;
- JWT validation and fresh server-side Recovery Officer role checks on every privileged request;
- private case, evidence-metadata, role-assignment, and audit records;
- narrow transactional owner-link operation with row locking and atomic audit;
- no browser PIN/localStorage authority, no direct browser access to privileged linking, and no automatic linking by phone match.

This approves the architecture direction only. It does not approve implementation, schema changes, Edge Function creation or deployment, hosted configuration, staging or production access, live recovery, or merchant linking. The remaining release gates in section 6 must be resolved before recovery case implementation begins. Each hosted or production action continues to require separate explicit authorization.


## 8. Related policy and readiness records

- [Retention schedule proposal](./existing-merchant-recovery-retention-proposal.md) — proposed periods only; awaiting founder approval and South African privacy/legal review.
- [Recovery Officer authorization readiness assessment](./recovery-officer-authorization-readiness.md) — read-only repository findings; confirms that no server-managed Recovery Officer role or dedicated recovery Edge Function is currently present in the inspected branch.

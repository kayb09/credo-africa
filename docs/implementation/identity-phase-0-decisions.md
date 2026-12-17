# Credo Africa Identity — Phase 0 Decisions and Readiness

> **Reconstruction notice — 14 December 2026:** The original file was not found in the accessible repository, local Git history/refs, or the scoped user project folders searched for this recovery. This is a reconstruction from the recovery brief and the Credo records available at commit 5ff9be3bf67fb9cbc5649e327a288957ddbfda17; it is not the original and must not be represented as verbatim. If the original is later recovered, reconcile this register against it, especially any recorded founder decisions, provider evidence, OTP settings, and operational approvals.

## 1. Purpose and decision status

Phase 0 is the decision and evidence gate before implementation planning becomes executable work. Credo Africa is behavioural trust infrastructure for informal businesses, not a lender.

This register distinguishes architectural direction from settings and approvals. The original decision record and separate approval evidence were not available during recovery. **No item below is newly declared founder-approved by this reconstruction.** Items described as a direction in the handover remain proposed until the founder confirms their status.

This document authorizes no implementation, SQL, migrations, Auth configuration, provider setup, hosted Supabase access, production access, or deployment.

## 2. Decision register

**Accepted architectural direction:** No direction can be independently verified as founder-accepted from the recovered evidence. Table A records proposed directions from the recovery brief; any prior acceptance must be confirmed from an approval record or by the founder.

### A. Architectural direction carried forward from the handover

| Direction | Recovered status | Decision needed before implementation |
|---|---|---|
| Supabase Auth is the proposed authority for merchant identity and sessions. | Proposed direction; original approval record not recovered. | Founder ratification and compatibility review. |
| Verified phone OTP is the proposed primary merchant sign-in method. | Proposed direction; the recovery brief explicitly says provider selection and provider-specific settings await approval. | Ratify sign-in method; then select and review an SMS provider. |
| Existing Credo owner records are preserved and linked to Auth only after a challenge plus independent evidence or manual review. | Proposed security invariant; approval record not recovered. | Ratify proof standard, reviewer authority, appeal and audit procedure. Phone matching alone is insufficient. |
| New merchant creation derives Auth identity from trusted server-side context. | Proposed security invariant; approval record not recovered. | Ratify API/RPC boundary, ownership checks, and failure handling. |
| Owner creation and initial business creation are atomic and idempotent within the database transaction boundary. | Proposed direction; approval record not recovered. | Ratify transaction semantics and idempotency key/lifecycle. Auth account creation is a separate system boundary; do not claim one transaction spans Auth and Postgres. |
| One owner may have multiple businesses. Existing owner/business identifiers remain unchanged. | Proposed data invariant; approval record not recovered. | Confirm against fresh schema baseline and product rules. |
| WhatsApp remains a separate channel with explicit linking and webhook verification. | Proposed security direction; approval record not recovered. | Ratify linking challenge, sender authorization, replay, and media controls. |
| Administrator access uses individual authenticated identities, server-managed roles, and MFA. | Proposed security direction; approval record not recovered. | Approve role matrix, MFA method, revocation expectation, emergency access, and audit scope. |
| Lost-phone recovery is controlled and reviewed, not automatic phone reassignment. | Proposed security direction; approval record not recovered. | Approve evidence standard, support authority, separation of duties, and retention. |
| CAPTCHA, rate limiting, and OTP abuse prevention are required design considerations. | Proposed controls; provider-specific design not approved. | Select measurable controls after provider and threat review. |

### B. Proposed settings awaiting approval

| Setting | Current status | Required evidence or approval |
|---|---|---|
| SMS/OTP provider | Not selected. | Coverage and delivery evidence; security/data handling terms; cost; support and incident process; founder approval. |
| OTP expiry and resend interval | Unresolved. | Provider constraints, abuse analysis, accessibility/usability review, and founder approval. |
| Attempt limits, throttling, CAPTCHA, and lockout behavior | Unresolved. | Threat model, measurable thresholds, monitoring, recovery from false positives, and founder approval. |
| Phone number normalization and supported regions | Unresolved. | Product scope and tested normalization rules; must not silently merge existing owner records. |
| Session lifetime, refresh behavior, and revocation bound | Unresolved. | Auth configuration evidence, risk assessment, usability review, and founder approval. |
| Administrator MFA method and recovery | Unresolved. | Administrator threat model, provider support, operational ownership, and founder approval. |
| Consent wording/version and lawful-basis mapping | Unresolved. | Product and qualified legal/privacy review. |
| Identity-file types, actual-byte limits, URL lifetime, retention, and deletion | Unresolved. | Privacy/security review, Storage behavior evidence, and founder approval. |

### C. Unresolved provider and operational questions

- Which SMS provider meets Credo’s country coverage, reliability, privacy, security, cost, and support requirements?
- What provider retry, delivery-status, sender-ID, and rate-limit behavior applies in the selected markets?
- Who handles OTP delivery incidents, suspected SIM swaps, lost-phone cases, and manual owner-link reviews?
- What evidence is sufficient to link a verified Auth user to a historical owner without relying on phone equality?
- How will duplicate, shared, recycled, changed, or inaccessible phone numbers be resolved?
- How are Auth success followed by database failure, duplicate requests, and retry/reconciliation handled?
- Which role may approve owner links, administrator grants, and recovery actions, and how is that approval recorded?
- What events are logged, who can access them, how long are they retained, and how are secrets and personal data excluded?
- What are the approved Storage quarantine, review, access, revocation, retention, and deletion behaviors?
- How are WhatsApp sender linking, webhook retries, idempotency keys, media redirects, DNS changes, and outbound restrictions handled?
- What synthetic test identities, isolated environment, evidence store, cleanup owner, and destruction procedure will be approved?

### D. Decisions requiring founder approval

Before implementation begins, record the founder’s decision, date, scope, and any conditions for:

1. Supabase Auth as the identity/session authority.
2. Verified phone OTP as the primary merchant authentication method.
3. SMS provider selection and provider-specific settings.
4. Existing-owner proof, manual review, appeals, and lost-phone recovery.
5. Owner/Auth mapping approach and the trusted server-side creation boundary.
6. Administrator role matrix, MFA, revocation, emergency access, and audit requirements.
7. Consent, lawful basis, identity-document collection, storage, retention, and deletion.
8. OTP abuse controls, measurable limits, monitoring, and support handling.
9. WhatsApp linking and webhook/media security requirements.
10. The scope and authorization for isolated implementation and testing.

An approval record should identify the exact decision and evidence reviewed. Silence, a proposed architecture document, a prior audit, or an unverified setting is not approval.

## 3. Baseline facts and constraints for Phase 0

The repository evidence available at the recovery baseline shows a single index.html React application using Supabase, direct prototype onboarding writes to owner/business records, an owner UUID and unique phone constraint in the reviewed owner migration, and a business owner_id foreign key. The reviewed migrations do not provide an Auth-user-to-owner link. These are static repository findings; they do not establish the current hosted database state.

The audit report at the recovery baseline records captured schema concerns and explicitly distinguishes historical/static evidence from current live state. No production security verification or remediation is claimed here.

Constraints:

- Preserve existing owner and business IDs and business relationships.
- Reconcile a fresh schema and migration baseline before selecting an additive schema design.
- Do not replay destructive historical migrations.
- Do not link records by phone matching alone.
- Keep service-role credentials out of browser code and never treat a service-role key as end-user authorization.
- Keep WhatsApp identity distinct from Supabase Auth identity.
- Do not treat a browser PIN or localStorage state as administrator authorization.
- Use synthetic records in non-production work.
- Do not describe Credo as a lender or introduce loan approval/underwriting functionality.

## 4. Phase 0 exit criteria

Phase 0 is ready to close only when:

- The founder has ratified or rejected each proposed architectural direction.
- Provider and OTP settings are either approved with supporting evidence or explicitly left as blockers.
- Owner-link proof, review authority, lost-phone recovery, and appeals are defined.
- The Auth-to-owner relationship and database transaction boundary have a reviewed design.
- Administrator authorization/MFA and revocation requirements are approved.
- Privacy, consent, document handling, and retention requirements have qualified review.
- An isolated environment, synthetic test data, evidence retention, cleanup, and destruction plan are separately authorized.
- Implementation tasks have acceptance criteria, owners, dependencies, security review, and explicit exclusions.

Passing Phase 0 authorizes only the exact next phase approved by the founder. It does not authorize production access, production changes, deployment, or any unlisted work.

## 5. Change and approval log

| Date | Decision or change | Decision-maker | Evidence/reference | Status |
|---|---|---|---|---|
| 14 December 2026 | Reconstructed this register because the original was not found in the scoped recovery search. | Codex reconstruction; not a founder decision. | Recovery brief and repository baseline 5ff9be3bf67fb9cbc5649e327a288957ddbfda17. | Proposed; founder review required. |

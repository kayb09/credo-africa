# Existing merchant account recovery and owner linking

**Status:** Engineering design in progress. Recovery authority decision approved by the founder on 17 December 2026. This approves the role arrangement only; no recovery request, approval, or owner-linking code is implemented or authorized by this document. No hosted system was accessed or changed.

**Approved authority arrangement:**
- The founder is approved as Credo's sole initial Recovery Officer, subject to a secure individual Auth identity and server-managed role assignment being implemented and verified.
- No second approver is required at this stage.
- High-risk cases must be escalated and remain blocked from linking until stronger independent evidence is established. If evidence remains insufficient, the case stays blocked or is rejected.
- The Recovery Officer must not approve their own recovery request. A founder-claimant case remains blocked until a separately approved governance process exists.
- This founder approval does not itself grant access or create an administrator account.

## 1. Objective

Allow a genuine existing Credo merchant to regain access to the original owner and business records after creating or recovering a Supabase Auth identity, without creating duplicate merchant records or allowing an unrelated person to claim an existing profile.

The existing `owners.id` and `businesses.id` values are immutable throughout recovery. Existing business-to-owner relationships must remain unchanged.

## 2. Current verified implementation boundary

The Stage 2 implementation currently:

- Uses Supabase Auth as the sign-in/session authority.
- Creates a new owner and first business atomically through `create_initial_merchant`.
- Derives a phone only from a confirmed Supabase Auth phone.
- Blocks new-account creation when the confirmed phone matches an existing `owners.phone` value.
- Does not automatically link an existing owner by phone.
- Scopes merchant reads to the Auth identity already mapped through `owners.auth_user_id`.
- Does not expose an administrator recovery interface or approved administrator role.

The PostgreSQL identity suite already checks that a verified-phone collision fails closed and leaves the historical owner unlinked. The current browser and Auth integration tests validate email and phone registration, not existing-owner recovery.

The captured schema has a unique constraint on `owners.phone`. It has no legacy email field that can reliably identify historical owners. Therefore an email-only Auth account cannot automatically discover an existing owner.

## 3. Non-negotiable security rules

1. A verified phone match is a candidate signal, not proof of ownership.
2. Email address, display name, business name, location, or knowledge of a public business fact alone is not sufficient proof.
3. Never return whether a candidate owner exists to an unverified or unauthorized claimant.
4. Never let a merchant choose or submit an `owner.id` to a linking RPC.
5. Never let a merchant directly update `owners.auth_user_id`, `owners.phone`, or business ownership.
6. Never auto-link on sign-in, OTP verification, email confirmation, or account creation.
7. Never overwrite an existing non-null `auth_user_id`.
8. Never link one Auth identity to multiple owners or one owner to multiple Auth identities.
9. Never delete/recreate historical owners or businesses to solve recovery.
10. A recovery approval must be made through a trusted server-side authority with current authorization checks. A service-role key alone is not evidence that the human operator is authorized.
11. Do not accept uploaded identity documents until the separate private Storage, consent, retention, and deletion controls are approved and implemented.
12. Do not use a browser PIN, localStorage flag, user-editable metadata, or a stale JWT claim as recovery authority.

## 4. Proposed recovery journey

### A. Sign-in and safe stop

- Merchant signs in using an approved Auth method.
- If the account already maps to an owner, continue to the existing merchant portal.
- If initial profile creation detects a verified-phone collision, do not create an owner or business.
- Show a neutral message: "We could not safely match this account to an existing Credo profile. Request an account review. Do not create another account."
- Do not disclose a candidate's name, phone, business, owner ID, or whether a match exists.

### B. Recovery request intake

A request is an application to be reviewed, not a claim that has been approved.

The future request operation should:
- derive the requesting Auth user only from `auth.uid()`;
- require a valid authenticated session;
- require a confirmed current phone only where the case relies on a phone challenge;
- generate its own opaque case ID;
- be idempotent for the same active case;
- store candidate owner references only in a private schema and never return them to the claimant;
- allow a no-phone-match case to be referred for manual review without exposing candidate discovery;
- store minimal request metadata and references to separately controlled evidence, not identity-document bytes;
- return only a generic case reference and neutral pending status;
- rate-limit case creation and attempts;
- prevent the claimant from reading internal reviewer notes or changing status.

Do not create this table or RPC until the recovery approver, evidence policy, retention period, and trusted review path are approved.

### C. Evidence assessment

Evidence must be independent of the current sign-in factor where practical. A phone OTP proves current control of that phone, not continuity of ownership of a historical Credo profile.

Potential evidence classes for a reviewer to assess:

- continuity through a previously linked, independently verified Credo channel;
- corroboration from a known supplier, market association, field agent, or institutional partner whose identity and relationship can be independently checked;
- non-public historical business facts checked against Credo records, combined with a separate corroborating source;
- in-person verification by an authorized, trained Credo representative with a recorded verification event.

Evidence policy must define acceptable combinations, how to handle shared/recycled numbers, how to handle deceased or incapacitated owners, and what happens when evidence conflicts. No single evidence item should be assumed sufficient without an approved standard.

Identity documents and selfies are not an immediate fallback. Their collection requires Stage 6 privacy and private Storage controls.

### D. Review and decision

- A reviewer sees only the minimum candidate data needed for the case.
- The Recovery Officer cannot approve their own recovery request.
- High-risk cases, including changed/recycled/shared phone numbers, conflicting evidence, multiple candidate records, or uncertain continuity, are escalated and remain blocked from linking until stronger independent evidence is assessed. A second approver is not required at this stage.
- If available evidence does not meet the approved standard, the case remains blocked, is rejected, or is referred for a future governance process; founder status must not substitute for evidence.
- The approval service checks the Recovery Officer's current server-managed role at the trusted backend boundary for every decision.
- The Recovery Officer records decision, reason, evidence references, timestamp, and escalation outcome.
- Rejections and escalations are also auditable.
- The claimant receives a neutral outcome and next step without internal notes or other merchants' data.

### E. Link operation

Only after approval, a trusted server-side operation may:

- lock the recovery case and target owner row;
- confirm the owner is still unlinked;
- confirm the requesting Auth identity is still eligible and not linked elsewhere;
- confirm no other Auth identity has claimed the owner;
- revalidate the approved evidence references and reviewer authority;
- set only `owners.auth_user_id` to the approved Auth user ID;
- preserve the existing `owners.id`, `owners.phone` and all business IDs and foreign keys;
- write an immutable audit event in the same transaction;
- mark the case completed and return only a generic success to the claimant.

The link operation must not change the historical phone number. A phone-number change is a separate, separately approved workflow.

## 5. Case states

Proposed state machine:

```text
requested
  -> awaiting_evidence
  -> under_review
  -> approved
  -> linked

requested / awaiting_evidence / under_review
  -> rejected
  -> escalated
  -> expired
```

Transitions must be server-controlled, validated, timestamped, and auditable. A completed or rejected case cannot be reopened by the claimant; a new request or authorized appeal must create a new case linked to the prior case reference.

## 6. Required private data model (proposed, not implemented)

A future private recovery-case record should contain only:

- opaque case UUID;
- requesting Auth user UUID;
- internal candidate owner UUID, nullable and never client-readable;
- request category and idempotency key;
- state and state timestamps;
- evidence references and evidence classification, not raw document content;
- Recovery Officer Auth user UUID, decision, reason, and decision timestamp;
- escalation reason and evidence outcome for high-risk cases;
- link result and immutable audit correlation ID;
- expiry and retention metadata.

The case table must not be exposed through PostgREST to anon or authenticated clients. Claimants must not have direct table privileges. A narrow request RPC may be granted to authenticated users; decision and link operations must be callable only through the trusted server path after current role verification.

A separate immutable audit record must capture actor, case, target owner reference, action, purpose, evidence references, timestamp, outcome, and second approval where required. Do not store OTPs, access tokens, passwords, or unnecessary identity-document data.

## 7. Threat and edge-case handling

| Scenario | Required behavior |
|---|---|
| One exact verified phone match | Create a pending review only; do not link automatically. |
| No phone match | Do not create a new duplicate automatically if the merchant indicates an existing profile; route to manual intake. |
| Phone belongs to a different person now | Require independent continuity evidence; reject if not established. |
| Shared/family/business phone | Escalate; phone verification alone is insufficient. |
| Owner already linked | Deny claim and disclose no owner details. |
| Auth user already linked to another owner | Deny second link. |
| Multiple claimants | Lock and resolve through evidence and approved review; no first-come auto-claim. |
| Multiple candidate owners | Escalate; no automated selection. |
| Changed phone | Keep old owner phone unchanged until separate phone-change approval. |
| Lost phone | Use approved independent recovery evidence, not a bypass. |
| Duplicate submission/retry | Return same case reference; no duplicate case or link. |
| Concurrent approvals | Row locks and uniqueness constraints allow at most one successful link. |
| Reviewer role removed during case | Re-check current authority at decision time; deny stale authorization. |
| Evidence conflict or suspected fraud | Freeze case, preserve audit evidence, escalate; do not link. |

## 8. Required automated tests

- A verified phone collision creates no owner, business, or Auth-owner link.
- A claimant cannot query private recovery cases or enumerate candidate owners.
- An unlinked claimant cannot update owner linkage fields.
- An ordinary merchant cannot approve or reject a case.
- A reviewer with stale or revoked authorization cannot decide.
- A request cannot nominate an arbitrary owner UUID.
- A request retry returns the same case and creates no duplicate.
- Two Auth users cannot claim the same owner concurrently.
- One Auth user cannot claim two owners concurrently.
- The Recovery Officer cannot approve their own recovery request.
- High-risk cases cannot link while escalated or while required independent evidence is missing.
- A rejected, expired, or escalated case cannot be linked.
- Successful approval preserves owner UUID, business UUIDs, business foreign keys, and historical phone.
- Link and audit record commit or roll back atomically.
- No endpoint reveals whether a phone, email, or owner record exists to an unauthorized claimant.
- No identity document is collected or uploaded before the privacy and Storage gate.

## 9. Decisions required before implementation

1. **Recovery authority: APPROVED.** the founder is Credo's sole initial Recovery Officer. No second approver is required at this stage. High-risk cases must be escalated and blocked until stronger independent evidence supports a decision. The Recovery Officer cannot approve their own recovery request. Role assignment must be enforced server-side and does not arise from this approval alone.
2. **Evidence standard ? APPROVED POLICY BASELINE:** see [existing-merchant-recovery-evidence-standard.md](./existing-merchant-recovery-evidence-standard.md). Approval is for the evidence policy only; technical implementation remains gated by the unresolved review channel, retention, appeal, and server-managed role controls.
3. **No-match intake:** which non-document fields may be collected to identify a historical profile without revealing candidate records?
4. **Review channel ? PROPOSED, NOT APPROVED:** see [existing-merchant-recovery-implementation-plan.md](./existing-merchant-recovery-implementation-plan.md). The recommendation is a private authenticated Recovery Officer screen backed by an Edge Function with fresh server-side role checks; the removed browser PIN cannot be reused.
5. **Retention:** how long are pending, rejected, expired, and completed recovery cases and their audit records retained?
6. **Appeal:** how may a merchant challenge a rejected decision?

### Approved starting position

Use a designated Recovery Officer role separate from ordinary support access. The founder is approved as the sole initial role holder, subject to individual Auth identity verification and secure server-managed role assignment. No second approver is required at this stage. Changed/recycled/shared phone cases, conflicting evidence, multiple candidate records, and any case where continuity is uncertain must be escalated and blocked from linking until stronger independent evidence is established. If evidence remains insufficient, do not link. The Recovery Officer cannot approve their own recovery request. Keep identity-document collection out of this milestone.

## 10. Release boundary

This design does not authorize production or staging changes. Implementation must first pass disposable PostgreSQL tests, Auth integration tests, browser tests, and a dedicated security review. Any staging change requires separate approval. No production migration, provider configuration, deployment, or merge to `main` is included.


## 11. Founder decision — recovery review architecture

**Decision:** APPROVED by the founder on 17 December 2026.

The founder approves the proposed review-channel architecture in [existing-merchant-recovery-implementation-plan.md](./existing-merchant-recovery-implementation-plan.md): a private authenticated Recovery Officer screen inside Credo, backed by a dedicated Supabase Edge Function that validates the caller's Auth identity and checks the current server-managed Recovery Officer role for each privileged request. Owner linking must occur only through a narrow transactional server-side operation with fresh authorization, row locking, and an atomic audit record.

This is approval of the architecture direction only. It does not authorize implementation, schema changes, Edge Function creation or deployment, hosted configuration, staging or production access, live recovery, or merchant linking. Retention, no-match intake, appeal, secure operator identity/MFA and the local security test plan remain release gates.


## 12. Founder decision — no-match intake and appeals

**Decision: APPROVED by the founder on 17 December 2026.**

The founder approved the no-match intake fields, privacy restrictions, one reconsideration within 30 calendar days, unchanged evidence requirements, governance holds for high-risk cases, and explicit disclosure that reconsideration by the sole initial Recovery Officer is not independent review. The complete policy is recorded in [existing-merchant-recovery-intake-and-appeals.md](./existing-merchant-recovery-intake-and-appeals.md).

The approved retention schedule continues to apply, subject to South African privacy/legal review. This policy approval does not authorize implementation, schema changes, deployment, hosted configuration, identity-document collection, live recovery, or merchant linking.

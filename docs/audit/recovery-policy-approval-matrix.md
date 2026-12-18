# Existing merchant recovery: approval and implementation matrix

**As of:** 18 December 2026. This document reconciles recorded founder decisions. It is not authorization to implement or operate recovery.

## Approved policy baselines

| Topic | Status | Source |
|---|---|---|
| Evidence classes and minimum combinations | **APPROVED POLICY BASELINE**, approved by the founder on 17 December 2026. Includes two independent class B corroborators for no-match cases, with class A where an independently verified prior channel exists. High-risk cases remain blocked until the approved evidence requirements are met. | existing-merchant-recovery-evidence-standard.md, sections 1-3 and 7, founder approval dated 17 December 2026. |
| Initial Recovery Officer authority | **APPROVED POLICY**: the founder is the sole initial Recovery Officer; no second approver is required at this stage; the officer cannot decide their own recovery request; a founder-claimant case remains blocked. Approval does not create an account or grant access. | existing-merchant-recovery-design.md, status and section 3; existing-merchant-recovery-evidence-standard.md, section 1. Founder decision dated 17 December 2026. |
| No-match intake and reconsideration | **FOUNDER-APPROVED ENGINEERING BASELINE**, approved 17 December 2026, subject to South African privacy/legal review before operational adoption or implementation. The approved policy defines the no-match intake fields and privacy restrictions, and one reconsideration within 30 calendar days of rejection notification for a material factual error, procedural error, or new evidence. The evidence threshold is unchanged and approval is never automatic. | existing-merchant-recovery-intake-and-appeals.md, sections 1-3 and 6, founder approval dated 17 December 2026. |
| Recovery retention schedule | **ENGINEERING BASELINE SUBJECT TO LEGAL REVIEW**, approved by the founder on 17 December 2026. The periods are an engineering proposal for future recovery cases only and require South African privacy/legal review before operational adoption or implementation. The three-year minimal audit period is not represented as a period prescribed by POPIA. | existing-merchant-recovery-retention-proposal.md, sections 2, 5 and 7, founder approval dated 17 December 2026. |
| Private Recovery Officer review architecture | **APPROVED ARCHITECTURE DIRECTION**, approved by the founder on 17 December 2026: a private authenticated Recovery Officer screen backed by an Edge Function that verifies the caller's Auth identity and checks the current server-managed Recovery Officer role on each privileged request. Owner linking is to occur only through a narrow transactional server-side operation with fresh authorization, row locking and atomic audit. | existing-merchant-recovery-design.md, section 11, founder decision dated 17 December 2026. Supporting readiness requirements, including AAL2 MFA and fresh role checks: recovery-officer-authorization-readiness.md, sections 2-3. |

## Approval does not authorize execution

Policy and architecture approval is **NOT AUTHORIZATION** for implementation, database schema changes, recovery RPCs, hosted/staging/production access, deployment, live recovery, identity-document collection, or owner linking. It does not create a Recovery Officer account, assign a role, activate privileges, or authorize use against real merchants.

Identity documents, selfies, bank statements and other sensitive uploads remain excluded until separate privacy, consent, private Storage, access, retention and deletion controls are approved and implemented.

## Open implementation and operational gates

- South African privacy/legal review of purposes, lawful basis, notices, data-subject rights, recordkeeping duties, dispute/limitation requirements and the proposed retention schedule before operational adoption.
- Secure individual operator Auth identity, MFA enrollment, server-managed role assignment and revocation, and tests proving current authorization is checked on every privileged request. The founder's policy approval does not itself grant access.
- Implementation and disposable-environment verification of the approved private review screen and Edge Function architecture.
- Retention and deletion jobs, legal-hold authorization and review, backup expiry, restore-time deletion reconciliation, and tests for expiry, holds and audit minimization.
- Apply the actual top-level production migration chain to a fresh disposable local Supabase instance in CI and review the result. The new workflow is a test harness; it has not yet run successfully in GitHub Actions.
- Candidate-owner lookup remains a separate, privacy-safe implementation milestone. The owner-link transaction remains separate and is not authorized for live use.
- Reconsideration by the sole initial Recovery Officer is not independent review. Claimants must be told this before submission. A separate independent appeal or governance authority would require a new, separately approved policy.
- Field representatives are not approved corroborators unless and until a documented verification procedure is separately approved. The currently approved class B categories are suppliers, market associations and institutions.
- Identity-document collection remains prohibited in this milestone.

## Superseded draft statements

The older unresolved-items paragraph in existing-merchant-recovery-evidence-standard.md, section 7, said that the review channel, retention period, appeal process and technical Recovery Officer assignment remained unresolved. Later founder decisions dated 17 December 2026 supersede that wording only to the extent that they approved the review architecture (existing-merchant-recovery-design.md, section 11), the retention engineering baseline (existing-merchant-recovery-retention-proposal.md, section 7), and no-match intake and reconsideration (existing-merchant-recovery-intake-and-appeals.md, section 6).

Those later decisions do not approve implementation, schema changes, hosted configuration, deployment, role activation, live recovery, document collection or owner linking. Legal review, operational adoption, secure role implementation and the remaining release gates above remain outstanding.

## Source index

- existing-merchant-recovery-evidence-standard.md - sections 1-7; founder approval dated 17 December 2026.
- existing-merchant-recovery-design.md - approved authority arrangement and section 11 architecture decision; founder decisions dated 17 December 2026.
- existing-merchant-recovery-intake-and-appeals.md - sections 1-6; founder approval dated 17 December 2026.
- existing-merchant-recovery-retention-proposal.md - sections 2, 5-7; founder approval dated 17 December 2026.
- recovery-officer-authorization-readiness.md - supporting identity, MFA and current-role readiness requirements; updated 17 December 2026.

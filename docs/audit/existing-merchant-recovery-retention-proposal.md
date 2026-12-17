# Existing merchant recovery — retention schedule proposal

**Status:** PROPOSED FOR FOUNDER REVIEW. Not an approved retention policy and not legal advice.
**Prepared:** 17 December 2026
**Scope:** Future Credo existing-merchant recovery cases only. This proposal does not change retention for merchant profiles, transaction/activity evidence, general security logs, backups, or other Credo services.

## 1. Design principles

1. Collect only information necessary to assess and document a recovery request.
2. Do not collect identity documents, selfies, OTP values, passwords, access tokens, or raw financial statements in this recovery milestone.
3. Keep operational case material only while it is needed to process the request and a proportionate dispute window.
4. Keep a smaller, access-restricted audit record for accountability after operational case material is deleted.
5. Apply a documented legal hold where a genuine dispute, investigation, regulatory request, or legal obligation requires preservation. Record the reason, authority, scope, reviewer, and review date.
6. Deletion must cover primary records, evidence metadata, derived copies, exports, and scheduled jobs. Backup copies must expire under the documented backup lifecycle; they must not be restored into active use without reapplying deletion obligations.
7. Retention periods are maximums, not targets. Delete sooner when the purpose ends and no hold or legal requirement applies.

## 2. Proposed schedule

| Record category | Proposed period | End-of-period action |
|---|---:|---|
| Unsubmitted/incomplete intake drafts, if any are persisted | 30 days from last activity | Delete draft and associated contact/intake metadata. Prefer not to persist drafts at all. |
| Pending requests awaiting claimant evidence | 90 days from last meaningful claimant activity | Mark expired after a neutral reminder where a safe contact channel exists; delete operational case details within 30 days after expiry. |
| Under-review or escalated cases | Review every 90 days; maximum 180 days without documented activity | Keep open only while a named review step is active. Otherwise close as expired or on hold, record the reason, and apply the closed-case schedule. |
| Rejected, withdrawn, or expired case details | 12 months from closure | Delete operational notes and evidence metadata, except minimum audit facts retained under the audit schedule or a legal hold. |
| Successfully linked case details | 12 months from completed link | Delete operational evidence notes and case detail; retain minimum link/audit record under the audit schedule. The owner/Auth relationship remains in the merchant identity system and is not deleted by this schedule. |
| Minimal recovery decision and security audit events | 3 years from the event | Delete or irreversibly de-identify when the period ends, unless a documented legal hold or confirmed legal requirement applies. |
| Recovery screen access/security logs | 90 days | Delete or aggregate; never log credentials, tokens, OTPs, full evidence notes, or unnecessary personal data. |

## 3. What the minimum audit record may contain

Subject to final schema and privacy review, retain only:
- opaque case reference;
- event type and timestamp;
- actor's Auth UUID and the role used;
- decision outcome and a short reason code;
- evidence classes checked and verification outcome, not raw evidence;
- target owner UUID only where necessary to prove which owner link was changed;
- resulting Auth UUID for a successful link, where necessary to evidence the relationship;
- immutable correlation/reference ID and outcome.

Do not copy claimant narratives, full phone numbers, identity-document data, supplier contact details, or private reviewer notes into the long-term audit record unless a separately documented necessity and lawful basis are established.

## 4. Holds, deletion and access

- A legal or investigation hold suspends deletion only for the specific records and purpose covered by the hold.
- Every hold must have an owner, reason, authority/reference, start date, scope, and review date. Review at least every 90 days.
- When the hold ends, resume the original deletion schedule; do not restart the retention clock without a documented reason.
- Deletion jobs must be idempotent, logged, least-privileged, and tested in the disposable environment.
- Access to retained audit data remains restricted to specifically authorized security/governance purposes.
- A claimant-facing status endpoint must never expose internal retention metadata, reviewer notes, candidate owner references, or audit events.

## 5. South African privacy/legal review required

This is a product-engineering proposal, not a claim that these periods satisfy every legal obligation. Before adoption, obtain a South African privacy/legal review of the purposes, lawful basis, notice wording, data-subject rights, recordkeeping duties, limitation/dispute requirements, and any applicable sector obligations. Confirm the periods against Credo's actual contractual and institutional arrangements.

The POPIA retention principle is purpose-limited: personal information should not be kept longer than necessary unless a recognized legal ground justifies retention. The proposed three-year audit period is a conservative operational starting point for review, not a statement that POPIA prescribes three years.

## 6. Implementation gates

Do not implement retention tables or deletion jobs until the founder approves the schedule and the privacy/legal review confirms the purposes and periods. Before implementation, specify:
- exact columns and data classification for each record;
- case-state timestamps that start each clock;
- handling of reopened/appealed cases and linked prior cases;
- legal-hold authorization and review workflow;
- backup expiry and restore-time deletion reconciliation;
- test cases proving deletion, hold preservation, idempotency, and audit minimization.

**Decision requested:** Founder approval or revision of the proposed periods and controls above. No schema, code, hosted configuration, or production system was changed to create this proposal.

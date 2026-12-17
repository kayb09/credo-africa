# Existing merchant recovery — proposed evidence standard

**Status:** APPROVED POLICY BASELINE. The founder approved this evidence standard on 17 December 2026. Approval establishes the policy baseline only; it does not implement recovery functionality, authorize identity-document collection, production changes, or recovery RPCs.

## 1. Purpose

Set a cautious minimum evidence standard for deciding whether a claimant is the same person or authorized business operator associated with a historical Credo owner record.

A successful phone OTP proves current control of a phone number. It does not, by itself, prove continuity with a historical merchant. A business name, public social-media page, public location, or knowledge of a public fact is also insufficient.

The founder is Credo's sole initial Recovery Officer. No second approver is required at this stage. The Recovery Officer must not decide their own recovery request. High-risk cases remain blocked until the evidence requirements below are met. If they cannot be met, do not link.

## 2. Evidence classes

Evidence must be recorded with its source, date, method of verification, relationship to the merchant, and any limitation or conflict.

- **A. Previously established channel:** continuity through a channel that was independently verified and recorded by Credo before the recovery request. A newly supplied email address or phone number is not this evidence.
- **B. Independent business corroborator:** direct confirmation from a supplier, market association, institution, or field representative whose identity and prior relationship with the merchant can be independently checked. The contact must be obtained independently of the claimant where possible.
- **C. Credo historical consistency:** non-public historical facts from the existing record, checked with the claimant without disclosing the answers first. This is supporting evidence only and cannot establish ownership by itself.
- **D. Direct prior-relationship verification:** the Recovery Officer personally recognizes and can document an established relationship with the merchant from before the recovery request. A first-time meeting or visual impression alone does not qualify.
- **E. Current phone possession:** successful OTP to the phone currently being used. This establishes control of that number only. It is never sufficient alone and is not continuity evidence when the number may have been recycled, shared, or reassigned.

## 3. Proposed decision matrix

| Case type | Minimum evidence proposed | Decision |
|---|---|---|
| Historical phone unchanged, no indication of sharing or reassignment | E plus one independently verified B source, plus C consistency checks | May be approved only if all evidence agrees and no risk signal exists |
| Phone changed, recycled, shared, or disputed | Two independent B sources from distinct relationships, with at least one source having a relationship predating the recovery request; C may support but cannot replace either source | Escalate; remain blocked until all required evidence is independently verified |
| Claimant cannot access historical phone | A if one exists, otherwise two independent B sources as above; C is supporting only | Remain blocked if the required sources are unavailable |
| No phone match and no prior Credo channel | Two independent B sources, plus D where a genuine pre-existing direct relationship exists; C may support | Manual review only; no candidate disclosure and no automatic new profile if claimant says a historical profile exists |
| Multiple candidate owners, conflicting claims, suspected fraud, deceased/incapacitated owner, or unclear legal authority | No routine approval under this proposal | Freeze and escalate to a separately approved governance/legal process; do not link |

A source is not independent if it is controlled by the claimant, supplied by the same person through another channel, or merely repeats information obtained from the claimant. Two contacts from the same business or household count as one source unless their independence is established.

## 4. Disallowed shortcuts

The following must never be treated as sufficient on their own:

- OTP to a phone number that matches a historical record.
- A newly created email address, social-media account, or WhatsApp number.
- Knowledge of a business name, public address, public trading location, or public facts.
- A claimant-provided owner UUID, screenshot, forwarded message, or document whose origin cannot be verified.
- A first-time in-person meeting or a Recovery Officer's general impression.
- Urgency, commercial pressure, personal familiarity without recorded prior relationship, or founder status.

Do not ask the claimant to upload identity documents, selfies, bank statements, or other sensitive files in this milestone. Such collection requires the separate privacy, consent, private Storage, access, retention, and deletion controls.

## 5. Required case record

For each evidence item, record only the minimum necessary:

- evidence class and short description;
- source identity and relationship category;
- how the source was independently contacted or checked;
- date and outcome of verification;
- whether the source may be dependent on another source;
- consistency result and any contradiction;
- Recovery Officer's reasoned decision.

Do not record OTP values, passwords, access tokens, unnecessary identity details, or raw identity-document content.

## 6. Decision outcomes

- **Approved:** all minimum evidence for the applicable case type is met, no conflict remains, and the Recovery Officer is not the claimant.
- **Pending / escalated:** a required source or verification is outstanding. No owner link is permitted.
- **Rejected:** evidence is contradictory, unreliable, or insufficient after reasonable review.
- **Governance hold:** legal authority, deceased/incapacitated owner, multiple claimants, or suspected fraud requires a separate process. No owner link is permitted.

A pending or escalated case must never be treated as approved by timeout, retry, or silence.

## 7. Founder approval record

On 17 December 2026, the founder explicitly approved:

1. The evidence classes and minimum combinations in the decision matrix.
2. The requirement that changed, recycled, shared, or inaccessible-phone cases remain blocked unless two genuinely independent business corroborators can be verified, subject to the specific alternatives in the matrix for a previously established channel.
3. The initial corroborator categories: suppliers, market associations, and institutions. Field representatives are excluded until a documented verification procedure is separately approved.

This approval authorizes the approved policy to guide subsequent engineering design and tests. It does not authorize production changes, identity-document collection, live recovery, or deployment. The review channel, retention period, appeal process, and technical server-managed Recovery Officer assignment remain unresolved.

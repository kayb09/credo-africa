# Existing merchant recovery — no-match intake and appeals policy

**Status:** FOUNDER-APPROVED ENGINEERING BASELINE, approved 17 December 2026. Subject to South African privacy/legal review before operational adoption or implementation. This policy does not authorize hosted changes, identity-document collection, live recovery, or owner linking.

## 1. No-match intake

Where a claimant states that they previously held a Credo profile but cannot establish continuity through a matching current phone or previously verified channel:

- Provide an authenticated, private manual-review intake route.
- Derive the claimant Auth UUID exclusively from the verified server-side session. Never accept a claimant-supplied owner UUID.
- Collect only the minimum fields:
  - previous business or trading name;
  - general trading area, not a precise home address;
  - business category;
  - approximate period when the Credo profile was used;
  - whether the historic phone is lost, changed, shared, or possibly reassigned;
  - optional short explanation.
- Do not require identity documents, selfies, bank statements, OTP values, or other sensitive uploads in this milestone.
- Do not disclose whether a candidate owner record exists, or disclose candidate names, phone numbers, business records, or identifiers.
- Do not automatically create a new owner or business while the claimant states that a historical profile exists.
- Return only an opaque case reference and neutral pending status.
- Apply rate limits and idempotency. A repeated active submission should return the existing case reference rather than create duplicate cases.
- Keep candidate owner references and reviewer notes private and inaccessible to claimants.
- Assess all claims under the already approved evidence standard. A no-match case requires two independent business corroborators, plus direct prior-relationship verification where applicable; historical consistency is supporting evidence only.
- If evidence is insufficient or conflicting, do not link. Keep the case blocked, reject it, or apply the governance hold as appropriate.

## 2. Appeals and reconsideration

- A claimant may request one reconsideration within 30 calendar days of a rejection.
- The appeal must identify a material factual error, procedural error, or provide new evidence.
- The approved evidence standard remains unchanged. An appeal does not lower the verification threshold or authorize automatic linking.
- Record the appeal as a new case linked privately to the original case reference. Preserve the original decision and audit history.
- The Recovery Officer records the appeal grounds, evidence reviewed, outcome, reason code, and timestamp.
- No deadline, timeout, silence, retry, or repeated submission can result in automatic approval.
- Conflicting claims, suspected fraud, uncertain legal authority, deceased/incapacitated owner scenarios, or other high-risk circumstances remain blocked and are placed on governance hold.
- The Recovery Officer cannot decide their own recovery request. A founder-claimant case remains blocked under the previously approved rule.

## 3. Initial single-officer limitation

Credo's founder is the sole initial Recovery Officer. Reconsideration by that same officer is not independent review and must never be described as an independent appeal tribunal. The system must disclose this limitation in the claimant-facing appeal information before submission. A separate independent governance or appeal authority requires a future, separately approved policy and must not be invented by the implementation.

## 4. Retention and privacy

Apply the founder-approved recovery retention schedule, including the applicable pending, closed-case, completed-link and minimal-audit periods. The 30-day appeal window is measured from the rejection notification date. A timely appeal must preserve the original case and appeal material under the approved linked-case retention controls. Confirm exact lawful basis, notices, data-subject rights, recordkeeping obligations, and the retention schedule through South African privacy/legal review before operational adoption.

## 5. Security and implementation constraints

- Authenticated claimant intake only; server-derived identity.
- No candidate enumeration or owner UUID input.
- No claimant access to internal notes, evidence metadata, role assignments, or audit records.
- No browser-side authority, direct owner-link update, or automatic linking.
- Current server-managed Recovery Officer role and MFA checks on every privileged action.
- All decisions and state transitions server-controlled and auditable.
- No identity-document collection until separate privacy, consent, private Storage, access and deletion controls are approved and implemented.
- No production migration, deployment, hosted configuration, or merchant linking is authorized by this policy approval.

## 6. Founder approval record

**APPROVED** by the founder on 17 December 2026:
1. The no-match intake fields and privacy/security restrictions in section 1.
2. One reconsideration within 30 calendar days, limited to material factual/procedural error or new evidence.
3. The unchanged evidence standard, no automatic approval, and governance holds for high-risk cases.
4. Explicit disclosure that reconsideration by the sole initial Recovery Officer is not independent review.
5. The existing approved retention schedule remains applicable, subject to legal review.

[executed on device: DESKTOP-K9F8IL4 (63c8a34e-c165-4ab6-bb42-01002e899387)]

# Recovery Officer decision guard

## Scope and status

This is a local integration candidate on `credo-merchant-identity-v1`. It is not deployed and does not alter hosted Supabase or merchant records.

## Decision controls

The decision Edge Function verifies the Auth bearer token, current AAL2 MFA, and a fresh active server-managed Recovery Officer assignment. The database transaction rechecks the active role, locks the case row, blocks self-review, restricts decisions to open recovery cases, records the decision assessment and immutable audit event, and updates the case state atomically.

Allowed outcomes:
- approved, only when the applicable evidence matrix is satisfied and the officer attests no conflicts, no multiple claimants, no fraud signal, clear legal authority, and independently verified sources;
- rejected, with a controlled reason code and a 30-day appeal deadline;
- escalated, with a controlled pending/high-risk/governance reason.

Appeal decisions are deliberately excluded from this endpoint and require a separately designed review path. Rejected appeals and governance holds are not silently treated as approvals.

## Evidence matrix enforced for approval

- Lost historical phone: class A previously verified Credo channel, or at least two distinct class B independent business corroborators, with at least one pre-existing relationship.
- Changed, shared, recycled or reassigned phone: at least two distinct class B corroborators, with at least one pre-existing relationship.
- No historical match: at least two distinct class B corroborators. Class D may support but does not replace either B source.
- Other request with an accessible historic phone: class E current phone control plus at least one class B corroborator and class C historical consistency.

Only supporting evidence with complete source-traceability metadata counts. A class B source must be independently sourced and have both a distinct independence group and a distinct source identity label. Any recorded pending, inconclusive or contradictory evidence blocks approval. All five officer attestations must be true. Unsupported case combinations fail closed.

These checks enforce recorded evidence metadata and officer attestations; they cannot independently prove that a human source is genuinely independent. That verification remains an operational duty and must be audited.

## Approval is not linking

An approved decision sets the case to `approved` and records the evidence assessment. It explicitly returns `owner_linked: false`. It does not accept a candidate owner UUID, query merchant records, modify `owners.auth_user_id`, or change any owner/business row. Owner selection and atomic linking remain a separate, later milestone.

## Tests

The disposable Supabase integration test covers MFA denial, missing role, one-source insufficiency, missing approval attestation, two distinct B sources with a pre-existing relationship, audit and assessment persistence, 30-day rejection appeal clock, self-review denial, and immediate denial after role revocation.

## Deployment boundary

No hosted migration, deployment, role activation, candidate owner lookup, merchant linking, or production data change is authorized or performed by this work.

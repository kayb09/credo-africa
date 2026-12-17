# Recovery Officer Case Detail Endpoint

## Scope

This is a read-only engineering candidate for the private Recovery Officer workflow. It is configured only in the disposable local Supabase integration project. It has not been deployed or applied to hosted Supabase.

## Authorization

Every request requires a bearer access token verified with Supabase Auth, current MFA assurance level AAL2, and a fresh server-side lookup confirming an active Recovery Officer assignment. Missing or failed authorization checks fail closed.

## Data returned

The endpoint returns the selected case's opaque reference, case kind and status, claimant-supplied intake fields and explanation, timestamps, and recorded evidence metadata. Evidence metadata includes class, source category, verification method, verification time, outcome, independence group, limitation note and record timestamp.

The response excludes claimant Auth UUID, candidate owner UUID, owner/business records, reviewer assignment identifiers, decision-maker identifiers, decision reason, internal notes, audit history, and evidence creator identifiers. No identity documents or uploaded evidence files are accepted or served.

## Boundaries

The endpoint cannot record evidence, add reviewer notes, change case status, approve/reject/escalate, create appeals, assign Recovery Officers, search candidate owners, or link merchant accounts. The database RPC is read-only and executable only by service_role. The Edge Function checks MFA and current role before calling it.

## Verification

The local integration test covers AAL1 denial, missing-role denial, active-role access, evidence metadata retrieval, sensitive-field omission, unknown-case 404, and immediate denial after role revocation. The integration workflow also validates the local Supabase configuration and runs the complete Auth and browser suite.

## Deployment status

Not deployed. No hosted migrations, hosted settings, role activation, merchant data, or production records were changed. Legal/privacy review and the remaining approved workflow implementation are still required before production use.

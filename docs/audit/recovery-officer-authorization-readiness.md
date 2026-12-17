# Recovery Officer identity and authorization — repository readiness assessment

**Status:** Read-only engineering assessment. Prepared 17 December 2026.
**Branch inspected:** `credo-merchant-identity-v1`
**Commit inspected:** `14e133d`
**Environment:** Local repository files only. No hosted Supabase project, live database, Auth settings, production data, or deployed function was accessed.

## 1. Finding

The repository is not yet ready to activate a Recovery Officer. Merchant authentication is implemented and tested in isolated environments, but the separate administrator/Recovery Officer identity and authorization layer is not present in the inspected active migrations or Edge Functions.

The founder has approved the architecture direction and sole initial Recovery Officer arrangement. That approval does not create a role, authenticate the founder, or grant privileged access.

## 2. Evidence observed

- Active migration files include the merchant onboarding foundation and verified-phone synchronization. They establish merchant Auth-to-owner behavior; they do not create a Recovery Officer assignment table or role-management functions.
- The merchant identity migration creates the private `app_private` schema and restricts its onboarding request tables. This is a useful precedent, not an existing recovery authorization system.
- Current repository Edge Function directories are `keep-alive` and `whatsapp-bot`. No dedicated recovery/admin Edge Function exists.
- The browser application contains the merchant Auth flows in `identity-auth.js` and the Auth UI in `index.html`. No server-managed Recovery Officer screen or recovery queue was found in the inspected source.
- The existing Auth integration and browser tests exercise merchant email/password, email magic-link, phone OTP and session behavior. They do not prove MFA enrollment/challenge, privileged operator authorization, role revocation, or Recovery Officer access control.
- The identity architecture decision record already requires current server-side authorization checks for sensitive operations and warns against trusting stale JWT role claims alone.

These are repository findings only. They do not establish hosted database grants, live Auth settings, deployed Edge Functions, or actual administrator access.

## 3. Security implications

1. Do not activate the founder as Recovery Officer yet. A verified individual Auth identity and controlled role-assignment procedure are prerequisites.
2. Do not reuse a browser PIN, localStorage flag, user-editable metadata, or a role claim in a long-lived JWT as authority.
3. Every privileged request must validate the Supabase Auth access token and then check the current active Recovery Officer assignment against a protected server-side source.
4. Role revocation must be observed on the next privileged request. If the role source cannot be checked, deny the request.
5. MFA must be enforced at the operator boundary, not merely offered as an optional sign-in method. The exact Supabase MFA assurance-level behavior and recovery path must be verified in local integration tests before implementation is accepted.
6. A service-role credential may provide database access to a trusted Edge Function; it does not identify or authorize the human caller.

## 4. Recommended next implementation sequence

After the retention, no-match intake, appeal, and operator security decisions are approved:

1. Build an isolated local test fixture for a private Recovery Officer assignment table, without touching hosted systems.
2. Define the minimum role model: one role, one initial active assignment, explicit revocation, assignment audit.
3. Implement a small Edge Function authorization skeleton that validates the JWT, derives the Auth user from the verified token, checks current role state on every request, and fails closed.
4. Add local tests for unauthenticated requests, ordinary merchant denial, authorized officer access, revoked role denial with an otherwise valid token, forged identity claims, and unavailable role storage.
5. Add MFA assurance checks and tests, including unenrolled, insufficient-assurance, enrolled, and revoked-session cases.
6. Only after security review, connect the protected review screen to read-only case data. Owner linking remains a later, separately tested operation.

## 5. Explicit exclusions

This assessment authorizes no code implementation, schema migration, role assignment, founder account lookup, MFA enrollment, Supabase project access, hosted configuration, staging/production change, deployment, or real merchant recovery. Those require separate scope approval after the remaining policy gates are settled.

## 6. Current result

**Readiness: NOT READY FOR ROLE ACTIVATION.**
**Next safe engineering increment:** local-only Recovery Officer authorization proof-of-concept and test design, after founder approval of retention and resolution of the remaining intake, appeal, and MFA/session requirements.


## 7. Local authorization proof-of-concept — 17 December 2026

A framework-neutral authorization policy gate was added in `recovery-officer-authz.js`, with tests in `tests/identity/recovery-officer-authz.test.js`. It requires, in order:

1. a Bearer access token;
2. successful verification by an injected Supabase Auth adapter;
3. current MFA assurance level `aal2`;
4. an active `recovery_officer` assignment returned by a server-side role-store adapter using only the verified Auth user UUID.

The policy fails closed when token verification, MFA assurance, or role lookup fails. A valid session with a revoked role is denied. Caller-supplied identity is not used. The module contains no credentials or network access and is not a deployable Edge Function.

**Local result:** 9/9 Node tests passed on the authorized Windows workstation using Node v24.24.0. The workstation does not have Deno installed, so no Supabase Edge Function was built or run locally. The workflow was updated to run these policy tests in CI alongside existing isolated security suites.

This is a policy proof-of-concept only. Production adapters, private role schema, MFA enrollment/recovery policy, assignment/revocation workflow, integration tests, and deployed Edge Function remain unimplemented. No Auth identity was looked up, no Recovery Officer role was assigned, and no hosted service was accessed.

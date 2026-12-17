# Recovery Officer identity and authorization — repository readiness assessment

**Status:** Engineering readiness record. Updated 17 December 2026.
**Branch:** `credo-merchant-identity-v1`
**Environment:** Repository and disposable local Supabase test design only. No hosted Supabase project, live database, production data, Auth settings, or deployed function was accessed.

## 1. Initial finding

The repository was not ready to activate a Recovery Officer. Merchant authentication was implemented and tested in isolated environments, but the separate administrator/Recovery Officer identity and authorization layer was absent from the inspected active migrations and Edge Functions.

The founder has approved the architecture direction, sole initial Recovery Officer arrangement, recovery evidence standard, and retention schedule proposal (subject to South African privacy/legal review). Those approvals do not create a role, authenticate the founder, or grant privileged access.

## 2. Repository evidence and boundaries

- Merchant identity migration adds `owners.auth_user_id` and a unique partial index, and scopes merchant reads to the authenticated owner.
- Onboarding SQL functions derive merchant identity from `auth.uid()`; they do not accept caller-supplied owner identity.
- A verified phone collision is deliberately stopped with a review-required error; it does not automatically link the historical owner.
- The deployed-function source currently present in the repository is `keep-alive` and `whatsapp-bot`; no recovery operator Edge Function is implemented.
- The former browser PIN/localStorage admin gate is not an acceptable authority mechanism.
- Recovery case intake, decision endpoint, and owner-link operation remain unimplemented.
- The Recovery Officer authorization proof-of-concept is framework-neutral and is not itself a deployable Edge Function.

These are repository findings only. They do not establish hosted database grants, live Auth settings, deployed Edge Functions, or actual administrator access.

## 3. Security requirements

1. Verify the access token with Supabase Auth; never trust a decoded but unverified JWT or caller-supplied identity.
2. Require current MFA assurance level `aal2` for privileged Recovery Officer requests.
3. Derive the operator UUID only from the verified Auth user.
4. Check the current active role assignment on every privileged request. Do not trust user-editable metadata, browser state, or a long-lived JWT role claim.
5. Fail closed if Auth, MFA assurance, or role storage cannot be checked.
6. A revoked role must be denied on the next request, even if the access token remains valid.
7. A service-role credential is a technical database credential, not proof of human authority.
8. Keep the role table in a private schema, not exposed through PostgREST; expose only a narrow service-role-only role-check function.

## 4. Local-only implementation slice added

The following files have been added for the disposable local Supabase Auth integration environment:

- `tests/identity/local-supabase/supabase/migrations/20261217150000_recovery_officer_role_store.sql`
  - Creates the private `credo_private.recovery_officer_assignments` table.
  - Records assignment status and timestamps, with a single active assignment per user and role.
  - Enables RLS and denies table access to `anon` and `authenticated`.
  - Grants the server-side service role read access only.
  - Adds `public.credo_is_active_recovery_officer(uuid)`, a narrow security-definer check that is executable only by `service_role`.
  - This migration is deliberately under `tests/identity/local-supabase`; it is not a production migration.

- `recovery-officer-supabase-adapter.js`
  - Uses Supabase Auth `getUser(token)` for remote token verification.
  - Uses `mfa.getAuthenticatorAssuranceLevel(token)` for the token's current AAL.
  - Uses a server-only service-role client to call the narrow role-check function.
  - Performs a fresh role lookup for every authorization attempt.
  - Must never be bundled into browser code or receive a service-role key from a client.

- `tests/identity/recovery-officer-supabase-integration.test.js`
  - Creates a disposable local Auth user.
  - Confirms AAL1 is denied.
  - Enrolls and verifies a local TOTP factor and confirms AAL2.
  - Inserts a test assignment directly through the disposable local database connection.
  - Confirms an active role plus AAL2 is allowed.
  - Checks database table/function privileges for `anon`, `authenticated`, and `service_role`.
  - Revokes the role and confirms the still-valid session is denied on the next authorization check.
  - Deletes the test assignment and Auth user during cleanup.

- `.github/workflows/credo-auth-integration.yml`
  - Installs pinned Supabase JS and PostgreSQL test dependencies.
  - Exposes only disposable local Supabase connection values to the test job.
  - Runs the new integration test after starting the local stack and before stopping it.

The Supabase MFA API usage follows the official JavaScript reference: `getUser(jwt)` verifies the user with the Auth server, and `getAuthenticatorAssuranceLevel(jwt)` returns the assurance level for that token. See [getUser](https://supabase.com/docs/reference/javascript/auth-getuser), [getAuthenticatorAssuranceLevel](https://supabase.com/docs/reference/javascript/auth-mfa-getauthenticatorassurancelevel), and [MFA overview](https://supabase.com/docs/guides/auth/auth-mfa).

## 5. Test status and remaining verification

The prior framework-neutral policy suite passed 9/9 tests locally, and GitHub Actions run 12 completed successfully for commit `4cc2f1d`.

The new local Supabase integration slice has been authored but is **not yet verified**. It requires CI to validate the migration, real Auth token verification, TOTP enrollment/challenge/verification, private role lookup, database privileges, and immediate revocation behavior. The connected Windows workstation has no local Docker runtime and did not have the pinned Supabase JS/PostgreSQL packages installed at initial inspection; installation was attempted, but the authoritative run will be the disposable Linux CI workflow.

## 6. Explicit exclusions

No production migration was added. No hosted Supabase project was accessed. No Recovery Officer identity was looked up or role assigned. No founder MFA was enrolled. No Edge Function was deployed. No case intake, case decision, owner-linking operation, production configuration, staging change, or live merchant recovery was implemented.

## 7. Readiness result

**Readiness: NOT READY FOR ROLE ACTIVATION OR MERCHANT RECOVERY.**

The next safe step is to pass and review the new local Supabase integration workflow. After that, implement the actual Edge Function adapter in a Deno-compatible runtime and test the HTTP boundary. Founder Auth identity establishment and controlled role assignment remain separate prerequisites. The no-match intake and appeal process remain release gates before recovery case implementation.


## 8. Deno Edge Function implementation candidate

A Deno-compatible function source has now been added at `supabase/functions/recovery-officer-authz/index.ts`.

Its deliberately narrow behavior is:
- require POST and a Bearer access token (the local/hosted gateway JWT check remains enabled);
- independently verify the token with Supabase Auth `getUser(token)`;
- require the current token assurance level to be `aal2`;
- use a server-only service-role client to call the narrow active-role lookup;
- return only an authorization result, role name, and assurance level;
- fail closed on Auth, assurance, role lookup, or configuration errors.

It does not expose case data, assign/revoke roles, approve recovery requests, inspect merchant records, or link an owner.

The disposable local configuration points to this source file and keeps `verify_jwt = true`. The local integration test now also calls the HTTP function endpoint at each state: AAL1 denied, AAL2 without role denied, AAL2 with active role allowed, and the same still-valid session denied immediately after role revocation.

The role lookup SQL was tightened from `SECURITY DEFINER` to `SECURITY INVOKER`. Execution is granted only to `service_role`; that role has explicit schema/table access. This avoids an unnecessary RLS-bypassing definer function and removes the deprecated `auth.role()` check.

**Verification status:** The local Supabase configuration validates and the Node integration test file passes syntax checking. The Deno function has not yet been executed in the Edge Runtime. The updated GitHub Actions run must pass before this implementation is treated as verified. No production migration, deployment, or hosted setting has been changed.

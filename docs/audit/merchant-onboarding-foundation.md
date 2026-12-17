# Merchant identity and onboarding implementation

This Stage 2 implementation adds browser Supabase Auth flows and database-owned
merchant onboarding. It is an isolated code change only. No hosted Auth,
database, provider, production configuration, or deployment was accessed or
changed.

## Authentication

`identity-auth.js` wraps the Supabase Auth client for phone SMS OTP, email and
password, email magic link, Google OAuth, session change notification, sign-out,
password reset/update, and verified-phone synchronization. Redirect targets
are built from the current same-origin application path. The client uses the
existing public browser key; privileged service-role credentials are not added
to browser code. Session persistence and callback detection are enabled.

The UI in `index.html` gates the merchant portal and onboarding on a Supabase
Auth session. It supports registration and sign-in for the approved methods,
generic error responses, password recovery, and a single-flight submission
guard. Production OTP/email delivery and Google OAuth still depend on provider
settings that have not been selected or configured. The integration suite uses
local Mailpit and a fixed synthetic phone OTP; no external messages were sent.

## Owner association and creation

The initial onboarding operation is `create_initial_merchant`. It derives the
caller only from `auth.uid()`, copies a phone only when Supabase Auth marks it
confirmed, and creates the owner, first business, and idempotency record in
one PostgreSQL transaction. Existing owner/business IDs are preserved. A
matching historical phone is a recovery case and is not automatically linked.
The UI reconciles retries against the caller's RLS-visible owner record before
repeating creation and after an uncertain response. The request key is stored
in tab session storage as a retry aid; the database ledger remains authoritative.

The additive `20261217090000_sync_verified_owner_phone.sql` migration updates
the initial creation RPC to persist the existing `businesses.age_years` field
and adds `sync_verified_owner_phone()`. This RPC reads the confirmed phone
from `auth.users`, resolves the owner by the authenticated subject, and fails
closed on missing mapping or collision. Execute is granted only to the
authenticated role. It does not perform historical owner linking.

Existing RLS policies scope owner and business reads to the mapped Auth user;
merchant writes are limited to reviewed RPCs. Additional business creation
continues through `create_additional_business`. WhatsApp identity and its
integration were not changed.

## Scope limits

- The onboarding form only collects fields supported by the reviewed schema.
  It does not save social-media values because the captured schema has no
  corresponding column.
- Consent is not represented as complete because no approved durable consent
  record exists in this milestone.
- Identity documents and photos are unavailable until private Storage,
  validation, retention, and review controls are implemented in the later
  privacy/storage milestone.
- The prototype PIN/localStorage administrator gate and its UI were removed.
  Administrator authorization is deferred to its separately reviewed
  server-side role milestone; no administrator access is provided here.
- Existing-owner recovery, duplicate/shared/recycled phone resolution, OTP
  abuse limits, provider selection, and provider-specific configuration remain
  open operational decisions.
- The schema has no legacy email identity to compare with Supabase Auth. A
  verified-phone collision is safely blocked, and an existing mapped owner is
  detected through RLS. A legacy owner without a matching verified phone
  cannot be reliably discovered from the available fields. The recovery
  process for that case must be defined before broad merchant signup; this
  implementation must not claim universal unlinked-owner detection. The
  proposed recovery journey, evidence controls, case lifecycle, and required
  approvals are documented in
  [existing-merchant-recovery-design.md](./existing-merchant-recovery-design.md).
  It is a design only; no recovery request or linking path has been implemented.

## Verification status

### Isolated CI verification

The GitHub Actions workflow completed successfully on 17 December 2026:

- Workflow run: [50044970720](https://github.com/kayb09/credo-africa/actions/runs/50044970720)
- Commit: `a2df68f417f91c6a636d3c0534b8850262b1febb`
- Existing PostgreSQL 17 security regression suite: passed.
- Merchant Auth client unit tests: 11 passed, 0 failed.
- Isolated PostgreSQL 17 merchant identity suite: 36 passed, 0 failed.
- Overall workflow job: completed successfully.
- Latest security-suite rerun after the Auth integration addition: [50047374738](https://github.com/kayb09/credo-africa/actions/runs/50047374738), commit `29ed37d8c9aa1cb10779ee69f0250145f4c62092`; all jobs passed.

The identity suite ran against a disposable PostgreSQL 17 container in the
GitHub Actions runner. It exercised anonymous denial, authenticated owner and
business creation, idempotent retries, tenant-scoped reads, denied direct
writes, preservation of historical IDs, verified-phone collision handling,
verified-phone synchronization, atomic rollback, and cross-owner RLS behavior.
The security suite and identity suite did not connect to hosted Supabase or
production data.

### Real Supabase Auth integration verification

A separate workflow now runs a disposable local Supabase stack with synthetic
accounts and no Credo application migrations:

- Auth workflow run: [50047374847](https://github.com/kayb09/credo-africa/actions/runs/50047374847)
- Commit: `29ed37d8c9aa1cb10779ee69f0250145f4c62092`
- Supabase CLI configuration validation: passed with CLI 3.6.0 and no warnings.
- Local Supabase stack startup and shutdown: passed.
- Real GoTrue email/password registration and confirmation: passed.
- Password sign-in and session restoration in a new client: passed.
- Email magic-link sign-in: passed.
- Password recovery, password update, and sign-in with the new password: passed.
- Phone OTP verification using a fixed local test code: passed.
- Integration tests: 2 passed, 0 failed.

The local stack used Mailpit to capture email and a fixed synthetic phone OTP.
No external email or SMS provider was called. The stack was stopped after the
run. This verifies the Auth service and Supabase client SDK, not Credo's custom
owner/business RPCs or the browser UI; those remain covered only by the separate
SQL regression tests and client unit tests at this stage.

Google OAuth initiation and callback against Google's real provider are not
covered by this integration run because no Google OAuth client credentials
were supplied or configured. The helper's request construction remains covered
by the mocked Auth client unit test. Real Google OAuth requires a separately
approved non-production provider setup.

### Browser-level Auth verification

A Playwright/Chromium browser suite was added and passed against the disposable
local Supabase stack:

- Workflow run: [50051168581](https://github.com/kayb09/credo-africa/actions/runs/50051168581)
- Commit: `652df515db79995052cf989d5c723ac3b477d7a8`
- Email registration through the actual Credo landing and Auth screens: passed.
- Captured local confirmation email opened in the browser: passed.
- Browser session established after confirmation: passed.
- Phone registration through the actual Credo Auth screen and fixed local OTP:
  passed.
- Browser session established after phone verification: passed.
- Playwright result: 2 passed, 0 failed.
- Disposable Supabase stack shutdown: passed.

The test server injects the disposable local Supabase URL and public key into
the served HTML response only. The production URL/key remain the source defaults;
the test harness does not write local test credentials into tracked app source.
No production Auth provider or database was used.

The PostgreSQL/security regression workflow also passed on commit
`c14c9a5c8fa27227eeb781c3c1a7617d0b9866de`:
[run 50051027300](https://github.com/kayb09/credo-africa/actions/runs/50051027300).
The subsequent `652df51` change only corrected the phone browser test to enter
account-creation mode and was verified by the successful browser workflow.

### Local checks and remaining verification

Previously completed local checks include:

- `node --test tests/identity/auth-client.test.js` — 11 tests passed.
- `node --test tests/security/whatsapp-security.test.mjs` — 6 tests passed.
- Static shell syntax check for `tests/identity/run.sh` — passed.
- `node --check tests/identity/auth-integration.test.js` — passed.
- Supabase local Auth configuration validation — passed with no warnings.
- Browser server configuration injection smoke check — passed.
- `git diff --check` — passed for the browser test changes.

The PostgreSQL CI tests validate Credo's custom SQL against a synthetic Auth
schema rather than applying the Credo migrations to the local Supabase Auth
stack. Google OAuth provider callbacks, reviewed existing-owner recovery, OTP
abuse controls, provider-specific production settings, and later administrator
and privacy/consent controls remain open.

The current Windows workstation has no Docker runtime, so the disposable
Supabase and PostgreSQL suites execute in GitHub Actions. No hosted Supabase
service, production database, provider configuration, or application
deployment was accessed or changed.

### Acceptance status

The implementation is committed on the feature branch. Isolated
PostgreSQL/security, real local Supabase Auth integration, and browser-level
email and phone registration gates pass. It is **not yet accepted as complete
Stage 2**. The recovery authority arrangement has now been approved: the founder is
the sole initial Recovery Officer; no second approver is required at this stage.
High-risk cases must be escalated and remain blocked from linking until stronger
independent evidence supports a decision. The Recovery Officer cannot approve
their own recovery request. Secure server-managed role assignment is not yet
implemented. The founder approved the recovery evidence standard on 17 December
2026; see the dedicated evidence-standard document. Review channel, retention,
and appeal rules remain unresolved before a secure linking path can be implemented.
Real Google OAuth provider callback verification, OTP abuse controls,
provider decisions, and the later administrator and privacy/consent controls
also remain open. No production migration or deployment is authorized by this
verification.

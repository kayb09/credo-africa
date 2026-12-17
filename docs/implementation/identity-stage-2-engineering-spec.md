# Credo Africa Identity --- Stage 2 Engineering Specification

**Status:** Engineering design for founder review. Not implementation authorization.  
**Prepared:** 16 December 2026  
**Repository baseline inspected:** `credo-merchant-identity-v1` at `28c5378`  
**Related planning records:** `identity-foundation-plan.md`, `identity-phase-0-decisions.md`  
**Related evidence:** `docs/audit/audit-report.md`, `milestone-2-security-audit.md`, `staging-baseline.md`

## 1. Purpose and authority

This specification translates the recovered ten-stage Foundation Plan, the reconstructed Phase 0 register, the founder's recorded decisions in this conversation, and the read-only Stage 1 repository baseline into a proposed Stage 2 design for founder review.

It does not replace the ten-stage roadmap. It specifies Stage 2 only: Supabase Auth foundation and the creation of a new merchant identity. Stages 3---10 remain separate future work with their own approval gates.

Credo Africa is behavioural trust infrastructure for informal businesses, not a lender. This work must not introduce lending, credit underwriting, loan eligibility, payment, wallet, or money-movement functionality.

**Authority boundary:** This is a design document. It authorizes no code changes, SQL execution, migrations, Supabase configuration, provider setup, hosted project access, production access, deployment, or use of real merchant data. Any implementation requires a separate explicit founder authorization naming its exact scope and environment.

## 2. Founder decisions and product requirements recorded

### 2.1 Confirmed founder decision

| Decision | Status | Conditions |
|---|---|---|
| Supabase Auth is Credo's official merchant identity and session authority. | **Founder approved 16 December 2026.** | Subject to approved implementation scope and safety gates. No production changes or deployment are implied. |

### 2.2 Authentication methods requested by the founder

The founder clarified that merchants must be able to sign in using all three routes:

1. Phone number with OTP verification.
2. Email sign-in.
3. Google sign-in through OAuth.

This is the product requirement for the design. It does **not** mean the detailed email method, SMS provider, OTP settings, OAuth credentials, or hosted Auth configuration have been selected or approved.

The exact email experience remains open: password plus verification, email OTP, or magic link. The engineering recommendation is to evaluate passwordless email OTP/magic link first for usability, then select one after testing the actual mobile onboarding and recovery experience. Do not implement multiple email modes without an explicit product decision.

Phone OTP is one supported route, not the only route and not automatically the primary route.

### 2.3 Decisions not yet approved

- SMS provider and provider-specific configuration.
- OTP expiry, resend interval, attempt limits, CAPTCHA, throttling, and lockout behavior.
- Exact email authentication mode and email verification/recovery settings.
- Google OAuth app, consent screen, redirect URLs, scopes, and production configuration.
- Whether a phone number is mandatory for every merchant profile or optional when email/Google is used.
- Session lifetime, refresh policy, and maximum revocation delay.
- Existing-owner proof, manual review, appeals, and lost-phone recovery.
- Final owner/Auth mapping schema and the approved database API boundary.
- Privacy, consent, document handling, and retention decisions.

## 3. Evidence baseline and limits

The computer-side repository inspection on 16 December 2026 confirmed:

- Current branch: `credo-merchant-identity-v1`.
- HEAD: `28c5378`, ---ci: add isolated merchant identity environment smoke test---.
- The two reconstructed planning documents are untracked under `docs/implementation/`; this specification must not overwrite them.
- The application is a single-page React application in `index.html`, with Supabase migrations, generated types, Edge Functions, tests, and documentation.
- Reviewed owner schema has UUID identity and a required unique phone field. Reviewed business schema has a nullable `owner_id` foreign key to `owners(id)`; the relationship permits one owner to have multiple businesses.
- No Auth-user-to-owner mapping was found in the reviewed active migrations or generated types.
- Current prototype onboarding writes owner and business separately from the browser, creating a partial-failure/orphan-owner risk.
- No complete Supabase Auth merchant signup, OTP verification, session restoration, or secure owner mapping flow was found in the reviewed source.
- The administrator frontend uses a hardcoded PIN and browser localStorage state. These are not authorization.
- The audit records historical broad anonymous policies/grants and other security concerns. Their current hosted state is **unverified**.
- The historical migration sequence includes a destructive owners/businesses rebuild. It must never be replayed as an identity implementation shortcut.
- The July keepalive migration contains a hosted Edge Function URL and must not be replayed in an isolated identity test.
- WhatsApp source findings include missing visible Twilio signature validation and insufficiently constrained media retrieval. WhatsApp remediation belongs to Stage 7, not this Stage 2 implementation.

The repository was clean of tracked modifications at inspection time; the two planning documents appeared as untracked content. No files were changed during the inspection. These findings are repository/static evidence and do not establish current hosted Supabase configuration or production behavior.

The isolated GitHub workflow run `49768645123` previously passed a disposable local Supabase service-health smoke test. It did not test Auth sign-in, OTP delivery, owner mapping, RLS isolation, or production parity.

## 4. Stage 2 objective, scope, and exclusions

**Objective:** Establish Supabase Auth as the authenticated merchant identity/session authority and define a safe, testable new-merchant bootstrap path that supports phone OTP, email sign-in, and Google OAuth.

**In scope for Stage 2 design:**
- Auth lifecycle and provider-neutral application session handling.
- New Auth user onboarding and completion/resumption behavior.
- Secure mapping from one Auth user to one Credo owner for the initial merchant release.
- Atomic and idempotent creation of a new owner and its first business within one PostgreSQL transaction.
- Safe handling of Auth-success/database-failure boundaries.
- Session restoration, sign-out, and revocation design.
- Synthetic local tests for all supported sign-in routes and failure paths.
- A clear handoff to Stage 3 existing-owner linking and Stage 4 tenant isolation.

**Explicit exclusions:**
- Existing-owner linking or bulk account migration (Stage 3).
- Complete cross-tenant RLS/grant remediation (Stage 4).
- Administrator roles and MFA (Stage 5).
- Consent/legal-basis and identity-document redesign (Stage 6).
- WhatsApp linking and webhook remediation (Stage 7).
- Trust scoring, Stock/Purchasing integration, and Credo Pay (Stages 8---10).
- Production Auth configuration, production database changes, deployment, and real merchant testing.
## 5. Target authentication experience

### 5.1 Phone OTP

1. Merchant selects phone sign-in and enters a phone number.
2. Client submits the request to Supabase Auth using the configured phone OTP flow.
3. Abuse controls are applied before or during delivery according to the approved provider and Auth configuration.
4. Merchant submits the OTP; Supabase verifies it and establishes the Auth session.
5. Client obtains the authenticated session from Supabase Auth.
6. Client requests merchant account status through a trusted backend/RPC using the user's access token.
7. If the Auth user already maps to an owner, return the authorized merchant context.
8. If no mapping exists, route to new-account setup or a controlled recovery path. Do not link to an existing owner based only on phone equality.

### 5.2 Email sign-in

1. Merchant selects email sign-in.
2. Use the single email method approved after usability review: password plus verification, email OTP, or magic link.
3. Supabase Auth verifies the email according to the selected flow and establishes the session.
4. The same account-status and owner-resolution path is used as phone sign-in.
5. A matching email in a legacy Credo record is not sufficient proof to claim that record.

### 5.3 Google sign-in

1. Merchant selects Google.
2. Supabase Auth starts Google OAuth with an exact allowlisted redirect.
3. Google returns to the approved callback; Supabase Auth validates the OAuth exchange and creates/restores the session.
4. The app resolves the Auth user through the same backend identity endpoint.
5. A Google email that matches a legacy Credo owner does not automatically link the owner or its businesses.

### 5.4 One identity across methods

The intended experience is one merchant account that can use the approved phone, email, and Google credentials, rather than three unrelated Credo accounts.

Provider identities must be linked to the same Supabase Auth user through a deliberate authenticated linking flow. Do not create automatic Credo account links based only on matching phone numbers or email addresses. Do not assume that two separately created Supabase Auth users are the same person.

For Stage 2, the design target is one Auth user mapped to one owner. One owner may have multiple businesses. Staff/multi-user access to a business is outside this initial Stage 2 model and requires a later role/membership design.

## 6. Critical phone-number product/schema decision

The reviewed `owners.phone` column is required and unique. Supporting email- or Google-first registration therefore raises a product decision:

**Must every merchant provide and verify a unique phone number before their Credo owner profile can be created, even when they choose email or Google sign-in?**

Recommended direction: do not make phone number a universal authentication prerequisite. Allow a merchant to establish an account through email or Google, and collect/verify a phone number when required for contact or WhatsApp functionality. This likely requires a carefully reviewed additive schema change making the owner phone nullable while retaining uniqueness for non-null values, if the fresh baseline and product review confirm it is safe.

Do not make this schema change in Stage 2 without:
- A fresh authorized schema baseline.
- A review of all application and WhatsApp code paths that assume phone is present.
- A duplicate/shared/recycled number policy.
- A migration and rollback/recovery design.
- Explicit founder approval.

If the founder instead requires verified phone for every owner, the product must clearly explain that requirement before account creation. Do not silently block email/Google users late in onboarding.

## 7. Identity and data model proposal

The following is a proposed logical model, not approved SQL.

### 7.1 Supabase Auth

- `auth.users.id` is the canonical authenticated principal.
- Supabase Auth owns credential verification, provider identities, sessions, token refresh, and sign-out.
- Browser-provided owner IDs, Auth user IDs, roles, and business IDs are never proof of authorization.

### 7.2 Credo owner mapping

Proposed initial relationship: a dedicated `owner_auth_links` table with:
- `owner_id` referencing `public.owners(id)`.
- `auth_user_id` referencing `auth.users(id)`.
- `status` (for example active or revoked).
- `linked_at`, `link_method`, and a non-sensitive audit/reference field.
- Unique constraint on `auth_user_id`.
- Unique constraint on `owner_id` for the initial one-owner/one-Auth-user model.
- Foreign-key deletion behavior that prevents accidental deletion of an owner or Auth identity from silently cascading through merchant history; exact referential actions require schema review.

Why a mapping table rather than changing the owner primary key: preserve all existing owner UUIDs and business foreign keys; keep authentication concerns separate from the merchant profile; and provide a place to record controlled linking provenance in Stage 3.

Provider identities (phone, email, Google) should be linked within the same Supabase Auth user where supported. They should not create separate owner mappings.

### 7.3 Business relationship

- Preserve existing `businesses.id` and `businesses.owner_id` values.
- One owner may own multiple businesses.
- Initial bootstrap creates exactly one owner and one initial business.
- Adding a second or later business is a separate authenticated operation, not a repeat of initial bootstrap.
- Every future business operation must derive the owner from trusted Auth context and validate the selected business against that owner.

### 7.4 Audit trail

Record security-relevant events such as initial owner mapping, provider linking, failed bootstrap attempts, and recovery handoff. Store event type, actor Auth ID where available, target IDs, timestamp, outcome, and a safe correlation/reference ID. Do not log OTPs, access/refresh tokens, provider secrets, full identity documents, or unnecessary personal data.

## 8. Trusted server/database boundary

Preferred design for the first isolated implementation:

- Client authenticates with Supabase Auth and sends its short-lived access token to the approved backend/database RPC.
- A narrowly scoped PostgreSQL function (or reviewed Edge Function plus transaction RPC) derives the subject from the verified JWT context using `auth.uid()`.
- The function does not accept a caller-supplied `auth_user_id` or `owner_id` as authority.
- The function validates required profile/business inputs, checks whether the Auth subject is already mapped, and creates the owner, mapping, and initial business in one database transaction.
- The function is executable only by the intended authenticated role; anonymous execution is denied.
- If implemented as `SECURITY DEFINER`, it must use a fixed safe `search_path`, fully qualified object references, strict input validation, minimal grants, and an explicit security review.
- Never place the Supabase service-role key in browser code. Prefer the caller's verified Auth context and narrowly scoped database privileges.
- Do not rely on frontend checks as the authorization boundary.

A final choice between direct authenticated RPC and an Edge Function wrapper must be made after inspecting the actual schema, role grants, PostgREST exposure, and local test behavior. Do not create a broad service-role endpoint merely for convenience.

## 9. Atomicity, idempotency, and partial failures

Supabase Auth account creation and PostgreSQL writes are separate system boundaries. No design may claim a single transaction spans both.

### 9.1 Bootstrap transaction

Within one PostgreSQL transaction, the approved bootstrap operation must:
1. Derive the Auth subject from the verified request context.
2. Check whether that Auth subject already has an active owner mapping.
3. If mapped, return the existing owner and its authorized business context without creating another owner or initial business.
4. If not mapped, validate the requested initial business fields.
5. Create the owner record.
6. Create the owner/Auth mapping.
7. Create the initial business referencing the new owner.
8. Record a safe audit event.
9. Commit all database writes together.

If any database step fails, all writes in that transaction roll back.

### 9.2 Idempotency and concurrency

- A repeated bootstrap request for the same Auth user must not create duplicate owners or initial businesses.
- Enforce the invariant with database constraints and transaction-level concurrency protection, not only a client-generated flag.
- A stable idempotency/correlation key may be used for request tracing and safe retry, but it must not replace the unique Auth mapping constraint.
- Concurrent requests from the same Auth user must converge to one result.
- A bootstrap retry must never silently create a second business.
- A separate add-business operation is required for subsequent businesses.

### 9.3 Auth succeeds, database fails

- Preserve the Auth account; do not automatically delete it as compensation.
- Show a clear ---account created, setup not finished--- state.
- Permit safe retry of the database bootstrap.
- If the Auth user is already mapped, resume the existing account rather than creating a new owner.
- If a unique phone conflict indicates a possible historical owner, fail closed and route to Stage 3 linking/review. Do not attach the Auth user automatically.
- Provide a support/reconciliation reference without exposing whether another person's account exists.

## 10. Session lifecycle and application behavior

The application must:
- Restore the Supabase Auth session on reload using the supported client behavior.
- Display loading state while session and merchant mapping are resolved.
- Distinguish unauthenticated, authenticated-but-not-onboarded, authenticated-and-mapped, recovery-required, and temporary service-error states.
- Never treat cached browser owner/business IDs as authority.
- Sign out through Supabase Auth and clear sensitive in-memory merchant context.
- Handle expired/revoked sessions and failed refresh without exposing protected data.
- Avoid logging access tokens, refresh tokens, OTPs, or OAuth authorization codes.
- Use exact allowlisted OAuth redirect URLs and validate post-auth navigation to prevent open redirects.
- Define session lifetime, refresh behavior, and revocation expectations only after provider/configuration review and founder approval.

## 11. RLS and authorization dependency

Stage 2 must not be treated as permission to expose merchant tables to authenticated users. The audit artifacts record broad historical grants and anonymous policies, while the current hosted state remains unverified.

Before any real merchant data is used, Stage 4 must establish and test the complete table/operation authorization matrix, least-privilege grants, RLS policies, and server-side checks. In isolated Stage 2 testing, use synthetic data only and keep the database endpoint private to the disposable test environment.

Any new mapping table and bootstrap function must be deny-by-default. No anonymous mapping reads or writes. No client-supplied owner selection. No broad `FOR ALL` policy without an explicit role and operation rationale.
## 12. Existing-owner linking boundary (Stage 3)

Stage 2 creates new accounts only. If an authenticated user appears to match an existing owner by phone or email, do not attach the record automatically.

Return a generic recovery-required outcome and hand off to the separately approved Stage 3 process. That process must define independent proof, challenge, reviewer authority, appeals, evidence retention, and lost-phone handling.

Do not bulk-link, merge, overwrite, or reassign existing owner/business records in Stage 2. Preserve historical UUIDs and relationships.

## 13. Proposed synthetic test plan and acceptance criteria (not authorized to run)

Proposed future tests would run against a disposable local Supabase environment with synthetic identities. Starting local Supabase, executing SQL, applying migrations, or refreshing a local database baseline also requires separate explicit founder authorization. Until that authorization is given, these are test designs only. No live OTP provider, Google production OAuth app, hosted Supabase project, or real merchant identity is included.

### 13.1 Provider/session tests

- Phone OTP request, valid verification, invalid code, expired code, resend throttling, and repeated submission.
- Email flow for the one selected email mode: successful verification, invalid/expired challenge, duplicate request, and recovery.
- Google OAuth callback with valid redirect, rejected unapproved redirect, cancellation, and invalid/expired state.
- Session restoration after reload, explicit sign-out, expired session, refresh failure, and revoked session.
- All three methods reach the same merchant-resolution path.

### 13.2 Identity mapping tests

- New synthetic Auth user can create one owner mapping and one initial business.
- Same Auth user retry returns the same mapping and does not create duplicates.
- Concurrent bootstrap requests for one Auth user result in exactly one owner and one initial business.
- A caller cannot choose another Auth user ID or owner ID.
- A mapped Auth user cannot create a second initial business by replaying bootstrap.
- One owner can have multiple businesses through the separately scoped business operation when that operation is authorized.
- Different Auth users cannot claim the same owner mapping.
- Existing owner phone/email collision fails closed and does not link automatically.
- Missing/optional phone behavior follows the founder-approved product decision.
- Failure at each database write rolls back owner, mapping, business, and audit rows together.

### 13.3 Security and boundary tests

- Anonymous callers cannot execute bootstrap or read mapping rows.
- Authenticated callers can execute only the approved function.
- Forged owner/Auth IDs in request input do not change the trusted subject.
- A user cannot read or modify another owner's businesses through the new identity flow.
- Service-role secrets are absent from browser bundles and logs.
- OTPs, tokens, OAuth codes, secrets, and document contents are absent from logs.
- SQL function search path and grants are tested.
- No destructive historical migration is run.
- No production/staging hosted endpoint is contacted by the test suite.

### 13.4 Stage 2 exit criteria

Stage 2 design is ready for implementation review when:
- The founder confirms the three supported sign-in methods and chooses the email mode.
- The phone-required-versus-optional product decision is made.
- The Auth-to-owner mapping and bootstrap transaction design are reviewed.
- OTP/provider/session settings are approved or clearly recorded as blockers.
- The exact isolated environment, synthetic fixtures, evidence retention, and cleanup plan are authorized.
- Stage 2 implementation tasks have owners, file scope, tests, rollback/recovery notes, and explicit exclusions.

Stage 2 implementation is complete only when the approved synthetic test suite passes and the evidence is reviewed. That does not close Stages 3---10 or authorize production rollout.

## 14. Proposed future implementation work packages (not approved or authorized)

| Work package | Deliverable | Dependency |
|---|---|---|
| 2.0 Baseline refresh | Local schema/migration and Auth configuration inventory for the disposable target | Explicit isolated-test authorization |
| 2.1 Auth provider configuration design | Phone, selected email mode, and Google provider configuration plan | Founder decisions; no live secrets |
| 2.2 Auth client lifecycle | Signup/sign-in/callback/session/sign-out state handling | 2.1 |
| 2.3 Owner mapping schema | Additive schema proposal and reviewed constraints | Fresh schema baseline |
| 2.4 Bootstrap boundary | Narrow RPC/Edge Function design and transaction tests | 2.3; security review |
| 2.5 Onboarding recovery states | Auth-success/database-failure retry and collision handling | 2.2---2.4 |
| 2.6 Synthetic verification | Provider simulations, concurrency, rollback, and security tests | 2.2---2.5 |
| 2.7 Evidence and review | Test report, migration review, known gaps, and Stage 3/4 handoff | 2.6 |

The exact files to change must be inventoried by Codex before implementation. No file path in this table is an instruction to modify it.

## 15. Founder decisions required before implementation

1. Confirm the three sign-in routes: phone OTP, email, and Google.
2. Choose the email mode: password plus verification, email OTP, or magic link.
3. Decide whether phone is mandatory for every merchant owner or optional for email/Google-first onboarding. Recommended: optional at account creation, verified when needed for contact/WhatsApp.
4. Approve or defer SMS provider selection after a South African coverage, cost, reliability, privacy, and support comparison.
5. Approve the existing-owner proof/review process before Stage 3.
6. Review the proposed one-Auth-user-to-one-owner mapping model.
7. Approve session/revocation expectations after a threat and usability review.
8. Separately authorize the exact disposable local implementation/test scope.

A founder approval must be recorded with date, exact scope, conditions, and evidence reviewed. This document does not infer approval from silence.

## 16. Safety gates and prohibited actions

Until separate written approval:
- Do not edit application code or migrations.
- Do not run SQL against hosted Supabase.
- Do not connect to or modify production or staging Supabase.
- Do not configure live phone, email, or Google providers.
- Do not deploy Edge Functions or frontend changes.
- Do not use real merchant identities or production data in tests.
- Do not replay the historical destructive migration or the hosted keepalive migration.
- Do not alter the protected Stock/Purchasing checkpoint.
- Do not access, inspect, execute, or modify any Mzansi Tax Assist resources.
- Do not claim that current production is secure or that any security issue has been fixed.

## 17. Ten-stage roadmap preservation

This specification is subordinate to the recovered ten-stage Foundation Plan:

1. Repository/database baseline verification --- Stage 1 read-only report completed; evidence limits remain.
2. Supabase Auth foundation and merchant identity --- this specification.
3. Existing merchant linking and account recovery --- not started.
4. Tenant isolation and owner/business authorization --- not started.
5. Secure administrator identity and authorization --- not started.
6. Privacy, consent, and identity-document protection --- not started.
7. WhatsApp account linking and webhook security --- not started.
8. Trust evidence and scoring foundations --- not started.
9. Stock and Purchasing integration --- not started.
10. Credo Pay --- not started; requires separate mandate and review.

No later stage is silently included in Stage 2.

## 18. Change log

| Date | Change | Status |
|---|---|---|
| 16 December 2026 | Created Stage 2 engineering specification from the reconstructed Foundation Plan, Phase 0 register, current repository inspection, audit evidence, and founder's Supabase Auth decision and three-method sign-in requirement. | Draft for founder review; not implementation authorization. |

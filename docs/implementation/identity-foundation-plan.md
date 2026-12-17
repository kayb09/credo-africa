# Credo Africa Identity Foundation Plan

> **Reconstruction notice — 14 December 2026:** The original file was not found in the accessible repository, local Git history/refs, or the scoped user project folders searched for this recovery. This is a reconstruction from the recovery brief and the Credo records available at commit 5ff9be3bf67fb9cbc5649e327a288957ddbfda17; it is not the original and must not be represented as verbatim. If the original is later recovered, compare and reconcile this plan, especially the approval state, acceptance criteria, privacy decisions, schema assumptions, and rollout sequence.

## 1. Purpose and status

Credo Africa is building behavioural trust infrastructure for informal African businesses. The product is intended to establish credible, evidence-based vendor profiles that institutions can use to understand business reliability and behaviour. **Credo is not a lender.**

This plan describes a staged path to a real merchant identity foundation. It is planning material only. It does not approve implementation, schema changes, access to hosted Supabase, production changes, provider selection, or deployment.

No OTP provider or provider-specific setting is treated as approved in this reconstruction. The architecture directions below are carried forward from the recovery brief as proposals whose founder-approval history could not be checked against the missing original.

## 2. Evidence basis and current limits

The repository evidence reviewed for this reconstruction is pinned to commit 5ff9be3bf67fb9cbc5649e327a288957ddbfda17:

- The application is a single index.html React application that uses Supabase and external CDN dependencies.
- The visible onboarding code directly inserts an owner and then a business. The expected Supabase Auth registration, OTP, session-restoration, and logout calls were not found in the targeted source review.
- The reviewed owner migration creates UUID owner IDs and requires a unique phone number. The reviewed business migration references owners through owner_id. No auth_user_id relationship was found in those migration files.
- Existing business ownership and historical schema constraints must be reconciled against a fresh, authorized baseline before designing additive changes. The migration history is not a substitute for the current database catalog.
- The committed audit report records captured static database findings, including broad anonymous access. It explicitly does not establish current hosted database state or a production fix.

The local prototype, committed migrations, and historical snapshots are repository evidence only. They do not prove current hosted configuration, deployed application behavior, or production security. No hosted database was accessed for this plan.

## 3. Product and security principles

1. Supabase Auth is the proposed authority for authenticated identity and sessions.
2. Verified phone OTP is the proposed primary merchant sign-in experience, subject to provider selection and founder approval.
3. A phone number is a contact and verification attribute; it is not, by itself, proof that an Auth user owns an existing Credo owner record.
4. Preserve all existing owner and business UUIDs. No destructive rebuild or silent record reassignment.
5. Derive the authenticated user from trusted server-side Auth context. Do not accept a caller-selected owner or Auth user ID as proof of authority.
6. One owner may have multiple businesses. Each business must remain associated with its verified owner.
7. Create the owner-to-Auth relationship through an auditable, least-privilege flow. The exact schema pattern is a design decision for the baseline and implementation review.
8. A verified Auth account and a database transaction are separate system boundaries. First establish the verified Auth identity; then perform owner/business database writes atomically and idempotently within the database boundary. Do not claim a transaction spans Auth and Postgres unless a design proves it.
9. Keep WhatsApp identity separate from web/Auth identity. Require explicit account linking and independently verified webhook requests.
10. Enforce administrator authorization on trusted server-side/database boundaries using individual identities and managed roles. Browser state, hidden controls, and shared PINs are not authorization.
11. Treat identity documents, selfies, consent, recovery evidence, and audit events as sensitive data with purpose limitation, least privilege, retention, and access logging.
12. Use synthetic identities for non-production verification. Do not copy production merchant data into an implementation fixture.

## 4. Delivery sequence

### Stage 1 — Repository and database baseline verification

- **Objective:** Establish the source-controlled and database starting points before proposing schema changes.
- **Scope:** Review the Credo application, active migrations, generated types, policy/grant history, and migration provenance. Under separate authorization, obtain a fresh read-only catalog inventory for the selected isolated non-production target and reconcile differences.
- **Dependencies:** Founder-approved scope and environment; access controls for any live read-only review; identified schema owner.
- **Acceptance criteria:** A dated baseline records tables, columns, keys, constraints, functions, triggers, grants, RLS policies, Auth configuration relevant to the work, Storage settings, and migration state; known drift and evidence limits are explicit; existing owner/business identifiers are accounted for.
- **Security, risks, and open decisions:** Historical migration files may be destructive or incomplete; prior snapshots may be stale. Protect outputs from secrets and personal data. Confirm how the approved isolated baseline can be obtained.
- **Explicit exclusions:** Do not replay historical migrations, apply SQL, alter hosted settings, or infer current production state from repository files.

### Stage 2 — Supabase Auth foundation and merchant identity

- **Objective:** Establish Auth as the proposed merchant identity/session authority and create a safe new-user path.
- **Scope:** Decide and implement only after approval: phone verification flow, sign-in and sign-out, session restoration and expiry handling, server-side identity propagation, and idempotent creation of a new owner plus initial business in one database transaction after Auth verification.
- **Dependencies:** Stage 1; founder approval of sign-in method and provider; reviewed request boundary and database transaction design.
- **Acceptance criteria:** A synthetic new user can complete the approved verification flow; sessions are restored and ended correctly; the server derives the Auth subject from trusted context; owner and initial business writes are atomic/idempotent within the database; retries do not create duplicate logical records; one owner can later hold multiple businesses.
- **Security, risks, and open decisions:** Provider behavior, number normalization, OTP abuse, rate limits, CAPTCHA, session lifetime, account enumeration, and Auth/database partial failures need documented handling. Do not put service credentials in browser code.
- **Explicit exclusions:** No automatic link to an existing owner by phone match; no provider assumed or selected here; no production rollout.

### Stage 3 — Existing merchant linking and account recovery

- **Objective:** Link verified Auth users to the correct pre-existing owner without changing historical identifiers.
- **Scope:** Establish a challenge-based linking process with independent evidence or a documented manual review path; reconcile duplicate, shared, changed, recycled, or inaccessible phone numbers; record decision authority and evidence reference.
- **Dependencies:** Stage 1; approved ownership proof, review authority, support process, and audit requirements; Stage 2 identity/session boundary.
- **Acceptance criteria:** Synthetic cases demonstrate that phone match alone never links an account; ambiguous cases fail closed or enter manual review; successful linking preserves owner and business IDs; retries are safe; changes are attributable and auditable.
- **Security, risks, and open decisions:** SIM swap, number reassignment, shared family/business phones, duplicate historical records, social engineering, and reviewer access can cause account takeover.
- **Explicit exclusions:** No bulk backfill, phone-only matching, silent ownership reassignment, or production account linking.

### Stage 4 — Tenant isolation and owner/business authorization

- **Objective:** Ensure every merchant operation is scoped to the authenticated owner and selected business.
- **Scope:** Design least-privilege grants, RLS policies, safe views/RPCs, immutable owner/business relationships, and business-selection authorization across all application tables and derived resources.
- **Dependencies:** Verified schema baseline; approved identity mapping; Stage 2 and Stage 3 flows.
- **Acceptance criteria:** Synthetic cross-owner read/write/delete attempts fail; own-business operations follow an approved table/operation matrix; ownership reassignment is denied; views and privileged functions have explicit security review; RLS, grants, and application behavior are tested together.
- **Security, risks, and open decisions:** Service-role credentials bypass RLS; any trusted backend must enforce tenant, purpose, input, and audit checks itself. RLS enablement alone is not proof of isolation.
- **Explicit exclusions:** No policy is assumed safe based solely on migration text or a static schema snapshot; no production policy change.

### Stage 5 — Secure administrator identity and authorization

- **Objective:** Replace browser-only administrator gating with individually attributable, server-enforced access.
- **Scope:** Define administrator identity, server-managed roles, MFA, least-privilege actions, access review, revocation, break-glass handling, and audit records.
- **Dependencies:** Founder approval of administrator roles, duties, and access scope; Stage 1 baseline; selected Auth/session design.
- **Acceptance criteria:** Ordinary merchants cannot gain admin permissions by editing browser state or user metadata; each privileged operation checks current server-side authorization and purpose; role changes and sensitive actions are attributable; removal/revocation behavior meets an approved bound.
- **Security, risks, and open decisions:** MFA method, revocation propagation, support access, emergency accounts, and separation of duties require explicit decisions.
- **Explicit exclusions:** No shared PIN, browser localStorage authorization, frontend-only role check, or unreviewed service-role access.

### Stage 6 — Privacy, consent, and identity-document protection

- **Objective:** Protect identity data and make collection/use consistent with approved purpose and retention rules.
- **Scope:** Review consent and lawful-basis records, document purpose, private Storage design, MIME/content and byte validation, quarantine/review, signed or proxied access, audit, retention, deletion, and subject requests.
- **Dependencies:** Legal/privacy review; product decisions on required documents; approved Storage architecture; Stage 1 inventory.
- **Acceptance criteria:** Each collected field/file has a defined purpose and retention; access is private and scoped; uploads are validated by actual bytes and content; unauthorized and cross-tenant access is denied; audit evidence excludes document contents and secrets; deletion/retention handling is tested against approved policy.
- **Security, risks, and open decisions:** Signed URL lifetime, immediate revocation, legal basis, consent wording/version, retention duration, encryption/key responsibilities, and human-review access remain open until approved.
- **Explicit exclusions:** No real identity documents in development fixtures; no direct public object URLs or unrestricted anonymous upload.

### Stage 7 — WhatsApp account linking and webhook security

- **Objective:** Keep WhatsApp as a distinct channel and securely connect it to an already verified owner workflow.
- **Scope:** Explicit channel-linking challenge; signature validation before privileged effects; sender authorization; replay/idempotency; constrained media retrieval; safe storage and audit.
- **Dependencies:** Approved sender-to-owner proof; Stage 3 recovery model; approved provider behavior, callback URL, network/media policy, and secrets management.
- **Acceptance criteria:** Invalid signatures and unlinked/forged senders cause no sensitive reads or writes; retries produce one logical effect; media fetches enforce allowed destinations, redirect/DNS policy, actual byte limits, and content validation; secrets remain server-side.
- **Security, risks, and open decisions:** Provider retry semantics, idempotency retention, media URL formats, allowlists, byte caps, and operational monitoring require confirmation.
- **Explicit exclusions:** A WhatsApp phone number is not automatically an Auth identity; no webhook deployment or live provider test in this plan.

### Stage 8 — Trust evidence and scoring foundations

- **Objective:** Make trust profiles evidence-based, explainable, and separate from credit/lending decisions.
- **Scope:** Define evidence provenance, freshness, correction, dispute, consent/purpose, audit, quality signals, and transparent scoring boundaries.
- **Dependencies:** Owner/business isolation; privacy/legal review; product and institutional-use review.
- **Acceptance criteria:** Every trust signal has source, time, scope, quality, and correction path; no unsupported inference is presented as fact; merchants can understand relevant data use and challenge errors; scoring changes are versioned and auditable.
- **Security, risks, and open decisions:** Bias, missing data, proxy discrimination, stale evidence, institution misuse, and model governance require review.
- **Explicit exclusions:** No lender eligibility, loan approval, credit underwriting, or automated financing decision is introduced by the identity foundation.

### Stage 9 — Stock and Purchasing integration

- **Objective:** Integrate stock/purchasing records only after identity and tenant boundaries are established.
- **Scope:** Map each business operation to its authenticated owner/business scope; preserve existing business IDs and agreed ledger semantics; assess the existing one-item-per-transaction constraint before product requirements for grouped purchases.
- **Dependencies:** Stages 1–4; accepted Stock/Purchasing design and integration plan.
- **Acceptance criteria:** Cross-business isolation, business selection, replay/idempotency, audit, and intended transaction semantics are verified in an isolated environment; integration results distinguish database tests from application behavior.
- **Security, risks, and open decisions:** Existing PostgreSQL 17 CI evidence tests draft SQL, not app integration. Multi-line purchase behavior and migration path require separate product and engineering decisions.
- **Explicit exclusions:** No change to the protected Stock/Purchasing checkpoint or production database as part of identity planning.

### Stage 10 — Credo Pay

- **Objective:** Consider Credo Pay only as a later independent product and architecture milestone.
- **Scope:** Conduct a separate business, regulatory, security, provider, ledger, reconciliation, and operational assessment before any design or implementation.
- **Dependencies:** Separate founder mandate, qualified legal/compliance review, partner/provider evidence, and a standalone approval plan.
- **Acceptance criteria:** A separately approved architecture and risk decision exists before implementation; payment permissions, settlement, reconciliation, complaints, fraud, and incident ownership are explicit.
- **Security, risks, and open decisions:** Applicable regulatory status, funds flow, custody, providers, fraud exposure, and operational capacity are unresolved here.
- **Explicit exclusions:** No payment, wallet, lending, or money-movement functionality is part of this identity foundation.

## 5. Cross-stage release gates

Before each implementation stage, record the approved scope, owner, dependencies, rollback or recovery plan, synthetic test data, evidence-retention rules, and explicit exclusions. A passing static review is not a runtime pass. A passing isolated test is not production approval.

Before any production rollout, require separate authorization and a fresh read-only production-parity inventory. Compare then-current grants, RLS, Auth, Storage, functions, secrets configuration (names and presence only), webhook controls, and operational settings against the approved staging design. Historical audit evidence is not a substitute for that review.

## 6. Decisions and evidence still needed

- Founder ratification of the architecture directions listed in the companion Phase 0 register.
- SMS/OTP provider selection and evidence for country coverage, delivery, abuse controls, data handling, cost, and support.
- Approved OTP expiry, resend interval, attempt limits, rate limits, CAPTCHA, and number normalization.
- Existing owner linking proof, manual-review authority, evidence retention, appeals, and lost-phone procedure.
- Owner/Auth mapping schema and exact database/API transaction boundary.
- Administrator roles, MFA method, revocation bound, emergency access, and audit scope.
- Privacy/legal basis, consent model, document allowlist and limits, Storage policy, URL lifetime, and retention/deletion rules.
- WhatsApp sender-linking, webhook, retry, media-fetch, and secret-rotation decisions.
- Fresh isolated schema and runtime evidence, followed by separately approved production parity work.

## 7. Explicit non-goals

This plan does not authorize code changes, migrations, SQL, tests, hosted Supabase access, provider setup, production changes, deployment, or access to real merchant data. It does not claim that current production is secure, that a provider is approved, or that any Identity feature has been implemented or tested.

# Merchant onboarding foundation

This additive milestone introduces database-owned initial merchant creation and
additional business creation. Supabase Auth remains the identity/session
authority. The database accepts no Auth user ID from callers and resolves the
caller only through `auth.uid()`. Existing owner and business UUIDs are retained;
no historical identity is inferred from phone or email equality. Phone is
nullable for new Auth registrations and existing values are untouched.

## Files and guarantees

- `supabase/migrations/20261216090000_merchant_onboarding_foundation.sql` adds
  the nullable identity mapping where missing, validates compatible existing
  mapping constraints, and ensures an `ON DELETE SET NULL` Auth FK and unique
  non-null mapping. It creates private idempotency ledgers and two
  `SECURITY DEFINER` RPCs with empty search paths. Initial owner/business writes
  are one PostgreSQL transaction; retries replay IDs and payload mismatches fail.
- `tests/identity/` creates disposable PostgreSQL 17, applies the captured static
  schema and fixtures, then invokes migration RPCs under `authenticated` with
  the synthetic JWT subject claim. It does not replay historical migrations.
- `.github/workflows/credo-stage-2-identity-tests.yml` runs both isolated
  security and identity suites with `contents: read`, no secrets, and Docker
  containers attached to `--network none`.

Direct client insert/update/delete/truncate on `owners` and `businesses` is
revoked. Authenticated reads are owner-mapped and RLS-scoped. Additional
businesses are attached only to the owner resolved from `auth.uid()`.

## Verification

Run `bash tests/identity/run.sh` and `bash tests/security/run.sh` from the
repository root. The identity suite checks unauthenticated denial, initial
creation and replay, payload mismatch, additional-business creation and replay,
null phone, stable historical UUIDs, cross-tenant read/mutation denial, direct
mutation denial, and transaction rollback after a forced business insert
failure. CI runs the same commands.

## Assumptions and limitations

The migration expects the captured `public.owners` (`full_name`, `phone`) and
`public.businesses` schema plus Supabase Auth's `auth.users` and `auth.uid()`.
The identity test harness validates the path where `auth_user_id` is absent;
the existing security regression suite separately validates the security draft
that supplies the compatible mapping. No OTP, magic-link, or Google OAuth
provider configuration, frontend, hosted Supabase, or production deployment is
included. PostgreSQL changes and Auth account creation remain separate
transaction boundaries. This migration and the 007 hardening file remain
development artifacts until independently approved for rollout.

Next milestone: design the client registration/session flow and recovery
handling across the Auth and PostgreSQL transaction boundary, with provider
configuration reviewed separately.

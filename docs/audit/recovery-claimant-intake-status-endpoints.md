# Recovery claimant intake and status endpoints

**Status:** Local implementation candidate, 17 December 2026. Functions and RPC migration are wired only into the disposable local Supabase integration project. Not deployed.

## Intake endpoint

POST /functions/v1/recovery-case-intake

- Requires a valid Supabase Auth bearer session; the function verifies it with Auth getUser.
- Derives claimant_user_id only from the verified Auth user. Any caller-supplied claimant_user_id is ignored.
- Accepts only the approved no-match intake fields and a UUID idempotency key.
- Does not accept owner UUIDs, candidate identifiers, identity documents, selfies, bank statements, or OTP values.
- Calls a service-role-only database RPC. The RPC serializes per-claimant submissions, returns the same opaque case reference for an idempotent retry or an existing open case, inserts the case and request-created audit event atomically, and never searches or reveals candidate owner records.
- Returns only case_reference and the neutral status received.
- The disposable implementation currently limits creation of new cases to five per claimant per 24-hour window. Idempotent retries and re-use of an already-open case do not consume another slot. This is an engineering default to be reviewed before operational use.

## Status endpoint

POST /functions/v1/recovery-case-status

- Requires and verifies a valid Supabase Auth bearer session.
- Accepts only an opaque case_reference.
- Database lookup is constrained by both case UUID and verified claimant Auth UUID.
- Returns only the opaque reference and a neutral public status.
- A missing case and a case owned by another claimant both return the same 404 response.
- Does not expose candidate owner, reviewer, evidence, internal notes, decision reasons, or audit data.

## Security boundary

The private RPCs are SECURITY DEFINER with an empty search_path and execute permission granted only to service_role. Edge Functions verify the caller first and pass the server-derived Auth UUID. Private tables are not directly exposed to anon or authenticated roles. The service-role key remains server-side.

## Verification required

The new local integration test exercises unauthenticated denial, malformed-input rejection, caller-supplied identity spoofing resistance, idempotent replay, existing-open-case reuse, neutral claimant status, and cross-account 404 behavior. The full GitHub Actions integration workflow must pass before these local candidates are treated as verified. The rate-limit boundary, expired-window reset, malformed UUID handling, and concurrency behavior should receive additional dedicated tests.

## Explicit exclusions

No Recovery Officer case queue, evidence upload, review/decision endpoint, appeal submission endpoint, owner-link operation, production migration, hosted configuration, or deployment is included. No real merchant data is accessed or modified.

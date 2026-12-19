# Credo hosted staging Auth readiness check

**Checked:** 19 December 2026 (SAST)
**Project:** `credo-africa-staging` (`hqxgpmopjtgggldolimz`)
**Scope:** Read-only Auth endpoint and database inspection. No Auth users were created, no provider settings were changed, and no credentials were read or written.

## Observed live results

| Check | Result | Evidence |
|---|---|---|
| Supabase project | `ACTIVE_HEALTHY` | Supabase project metadata; PostgreSQL 17.12 in `eu-west-1`. |
| Auth service health | PASS | `GET /auth/v1/health` returned HTTP 200; GoTrue v2.200.0. |
| Public Auth settings endpoint | PASS | `GET /auth/v1/settings` returned HTTP 200 using the publishable key. |
| New account signup | Enabled | `disable_signup = false`. |
| Email confirmation | Required | `external.email = true`; `mailer_autoconfirm = false`. This confirms the public Auth flags, not successful SMTP delivery. |
| Phone authentication | **BLOCKED** | `external.phone = false`; phone signup/OTP is not enabled. `phone_autoconfirm = false`. |
| SMS provider indicator | Incomplete evidence | `sms_provider = twilio` is exposed, but does not prove that Twilio credentials, sender configuration, balance, delivery or callbacks are valid. |
| Social OAuth | Not enabled | All exposed external OAuth provider flags were false. Not required for this milestone. |
| Auth / merchant data | Clean at check time | Read-only SQL returned 0 `auth.users`, 0 `public.owners`, and 0 `public.businesses`. |
| Edge Functions | None deployed to this staging project | Supabase function inventory returned an empty list. This check does not affect the independent production project. |

## Decision

Hosted staging Auth is **not accepted yet**. The service is healthy and email signup is enabled with confirmation required, but the actual email delivery path has not been verified. The public settings endpoint does not expose custom SMTP credentials or prove delivery. Phone authentication is explicitly disabled, even though the settings response names Twilio as the SMS provider.

The repository's disposable local Auth workflow remains useful evidence for the application integration, but it is not a substitute for a hosted staging delivery test. No hosted signup test was attempted because this session had no approved test mailbox/phone identity and no verified cleanup path for a newly created Auth user. This avoids leaving synthetic accounts behind or sending messages to an uncontrolled address.

## Required actions to close this gate

1. In Supabase Dashboard for `credo-africa-staging`, inspect Auth > SMTP and confirm a production-capable SMTP service, verified sender/domain, SPF/DKIM/DMARC, rate limits and confirmation template. Do not put SMTP credentials in this repository or chat.
2. Run a controlled email signup using a mailbox the project owner can access. Confirm receipt, safe redirect to the Credo app, token verification, password login, password reset and logout. Delete the test Auth user and any linked rows afterward, then verify zero test rows remain.
3. If phone OTP is part of the intended launch path, enable phone auth only after Twilio credentials, a verified sender/service, destination-country coverage, spend limits, abuse controls and rate limits are confirmed. Then run a controlled OTP signup, wrong-code, expiry, resend-throttle and replay test with an approved test number. Remove the test user and verify cleanup.
4. If phone OTP is not ready, keep it unavailable in the merchant UI and do not present it as a working signup option. Email-only staging acceptance can be assessed separately once delivery is proven.
5. Verify allowed redirect URLs and the production-like site URL in Auth settings before testing browser callbacks.

## Safety boundary

This check changed no hosted configuration, created no users, inserted no merchant data, deployed no Edge Functions, and did not touch production project `mfvhurvsgnzltkwvmoki`. It does not certify POPIA compliance or production readiness.

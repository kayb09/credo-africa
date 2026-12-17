# Recovery Officer case queue endpoint

**Status:** Read-only local implementation candidate, 17 December 2026. Runs only in the disposable local Supabase integration environment. Not deployed.

## Contract

POST /functions/v1/recovery-officer-case-queue

The endpoint:
- verifies the bearer token with Supabase Auth;
- requires the current Auth assurance level to be AAL2;
- performs a fresh server-side active Recovery Officer role lookup on every request;
- calls a service-role-only, SECURITY DEFINER queue RPC;
- returns only active review-queue cases in requested, awaiting_evidence, under_review, approved, or escalated states;
- uses stable descending timestamp/UUID cursor pagination;
- returns the minimum intake details needed for review;
- omits claimant Auth UUIDs, candidate owner IDs, evidence records, internal notes, and audit data.

The RPC accepts a page size of 1 to 51. The endpoint returns at most 50 items and uses the extra row only to determine whether another page exists. The client cannot select arbitrary statuses or access a case by supplying an owner identifier.

## Authorization

A valid authenticated session alone is insufficient. AAL2 and a current active server-side Recovery Officer assignment are required. Revocation is checked on every request; a previously valid session cannot keep queue access after role revocation.

## Exclusions

This is read-only. It does not expose case detail, evidence entry, reviewer notes, decisions, appeals, candidate-owner lookup, owner linking, role assignment, or production data. No hosted settings or production systems are changed.

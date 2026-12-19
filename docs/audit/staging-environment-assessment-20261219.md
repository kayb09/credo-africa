# Credo staging environment assessment

**Inspection date:** 19 December 2026  
**Target:** `credo-africa-staging` (`hqxgpmopjtgggldolimz`)  
**Method:** Supabase Management API and read-only SQL; no changes executed  
**Status:** Active project, but not yet a usable merchant staging environment

## Project health

- Project status: `ACTIVE_HEALTHY`
- Region: `eu-west-1`
- PostgreSQL: `17.12.0.000`
- The project is reachable for database inspection.

## Migration history

The live migration ledger contains exactly one entry:

- `20261124135801` — `staging_public_schema_baseline`

This matches the repository's documented staging bootstrap record. It is not the active root production migration chain.

## Public schema

The project contains the nine baseline application tables:

`owners`, `businesses`, `credit_scores`, `bot_sessions`, `revenue_entries`, `expense_entries`, `supplier_records`, `trust_signals`, and `activity_history`.

All nine tables report zero rows and RLS enabled. The Supabase security linter reports nine informational `rls_enabled_no_policy` findings. Separate warning- and critical-severity security checks returned no findings.

The absence of policies means ordinary `anon` and `authenticated` table requests are denied by RLS; the informational findings are not evidence that these empty tables are publicly readable. However, this also means the current merchant application cannot use this baseline as a working authenticated staging schema.

The baseline does not include the newer Auth linkage, private recovery schema, merchant activity RPCs, or stock/purchasing schema verified by the isolated root-chain CI.

## Storage

Read-only inspection of `storage.buckets`, `storage.objects`, and `pg_policy` found:

- No Storage buckets.
- No Storage policies on `storage.objects`.
- No stored objects.
- RLS enabled on `storage.objects`.
- `anon` and `authenticated` have table-level SELECT, INSERT, UPDATE and DELETE privileges on `storage.objects`; without applicable RLS policies, these grants do not permit object access.

The `verifications` bucket is absent in this staging project. This does not establish the state of the production bucket or production Storage policies. Production was not queried.

## Decision

Do not call this a production-like staging environment yet. It is an empty, locked-down baseline project.

Do not replay the historical production migration chain into this project. The repository's migration provenance notes identify historical destructive operations and a production-targeted keep-alive job in that sequence.

## Next controlled step

Prepare a forward-only staging alignment plan that compares this baseline with the tested root migration schema. Before any staging change:

1. Review the exact forward SQL and its rollback/recovery approach.
2. Confirm the staging project's current backup and restore position.
3. Add a dedicated staging validation for Auth, tenant isolation, Storage and the complete merchant browser journey.
4. Obtain explicit approval for the staging change window.
5. Keep production completely out of scope until staging passes and a separate production release is approved.

No SQL, migration, Storage bucket, policy, object, merchant record or deployment was changed during this inspection.

## Supabase documentation

Storage access control and private-bucket behavior are documented at:
https://supabase.com/docs/guides/storage/security/access-control
https://supabase.com/docs/guides/storage/buckets/fundamentals

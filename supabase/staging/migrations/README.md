# Staging-only merchant schema alignment

This directory is deliberately outside `supabase/migrations/`. It must never be
included in the production migration chain or run against production.

## Target and starting point

- Project: `credo-africa-staging`
- Ref: `hqxgpmopjtgggldolimz`
- Starting migration: `20261124135801_staging_public_schema_baseline`
- The live staging project was inspected read-only on 19 December 2026.
- All nine baseline public tables were empty; no Storage buckets or objects existed.
- The live migration ledger contained only the baseline entry.

## Forward sequence

Apply the files in filename order, after the baseline is already present:

1. Restore `USAGE` on schema `public` to authenticated users only. This is
   required because the staging baseline explicitly revoked schema traversal.
2. Add the Auth-linked merchant onboarding foundation and private idempotency
   tables.
3. Synchronize owner phone only from confirmed Auth phone claims.
4. Scope service-role access to the WhatsApp identity-table column contract.
5. Install ownership-scoped RLS, application grants and private admin helper.
6. Add merchant revenue and expense RPCs.
7. Add request-level idempotency for revenue and expense entries.
8. Add authenticated business-scope helpers.
9. Add stock and purchasing V1 tables, triggers, policies and ledger controls.

Files 2-9 are byte-for-byte copies of the corresponding migrations already
validated by the root-chain CI. They are copied here so the staging sequence
is explicit and isolated from the production migration directory.

## Intentional boundaries

- No historical production migrations are replayed.
- No production project, production data, production Edge Function or production
  deployment is part of this sequence.
- No merchant rows are seeded, updated or deleted.
- No Storage bucket, Storage policy or Storage object is created. Receipt and
  verification uploads remain a separate operator-owned gate.
- No admin user is provisioned by this migration. Admin enrollment remains a
  separate controlled operation.
- No Auth settings, SMTP settings, secrets, Edge Functions, scheduled jobs,
  Vercel deployment, or production environment variables are changed.

## Validation

`.github/workflows/staging-alignment-local.yml` applies the captured staging
baseline and these files to a disposable local Supabase instance, then runs the
schema/privilege assertions, tenant-isolation checks, stock concurrency and
multi-item regressions, and merchant browser tests. The workflow checks that
it has no hosted Supabase link and refuses a non-loopback database URL.

## Recovery and rollback

These are forward-only schema changes. There is no automatic reverse migration.
Before hosted application, confirm the staging project's backup/restore position
in the Supabase dashboard. The live inspection found zero rows in all nine
public application tables, no Storage objects, and no Storage buckets, so no
merchant data was present at inspection time. If restoration is needed, restore
a verified pre-change Supabase backup; if none exists, rebuild this empty
staging project from its documented baseline and replay this sequence after
reviewing project-level Auth and API settings. Do not attempt to reverse the
migration by dropping objects ad hoc.

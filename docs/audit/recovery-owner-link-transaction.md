# Atomic existing-owner recovery link

## Scope

This milestone implements the final owner-link transaction as a local integration candidate only. It is not deployed. The local migration creates minimal synthetic `public.owners` and `public.businesses` fixtures so the transaction can be tested without touching real merchant data. Production uses the existing Credo tables and must receive a separate reviewed migration after schema-parity verification.

## Preconditions

Every request must have:
- a valid Supabase Auth bearer session;
- current AAL2 MFA;
- a fresh active server-managed Recovery Officer assignment;
- an existing recovery case in `approved` status;
- an officer-supplied candidate owner reference;
- a claimant different from the Recovery Officer.

The database RPC independently rechecks the active role and preconditions, locks the case, claimant Auth row and candidate owner row, and rejects an already-linked candidate or claimant.

## Atomic operation

In one PostgreSQL transaction:
1. Verify the approved case and candidate owner.
2. Verify the claimant has no existing owner link.
3. Set only `owners.auth_user_id` on the existing candidate owner row.
4. Set the private case's `candidate_owner_id` and status to `linked`.
5. Insert an `owner_linked` audit event with the actor and target owner reference.

The owner UUID, phone, name and existing business rows are not changed. Business IDs and owner_id relationships remain intact. A retry for the exact same already-linked case, candidate owner and claimant returns an idempotent success without a second audit event. A different candidate or claimant conflict is rejected.

## Deliberate limits

This endpoint does not search for candidate owners, infer identity from phone numbers, disclose candidate records to claimants, accept claimant-supplied owner IDs, create or delete owners, change phone numbers, or alter businesses. The Recovery Officer must obtain the candidate reference through a separately controlled process. Candidate lookup and the officer-facing review UI remain separate work.

## Tests

The disposable integration suite covers MFA and role denial, unknown candidate, unapproved case, successful link, owner UUID preservation, unchanged business rows, private candidate reference storage, audit event, idempotent retry, already-linked candidate conflict, claimant-already-linked conflict, self-review denial and role revocation.

## Deployment boundary

No hosted migration, production owner lookup, real merchant link, role activation, deployment or production data change has been performed or authorized.

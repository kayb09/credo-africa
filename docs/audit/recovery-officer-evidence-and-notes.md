# Recovery Officer evidence capture and private review notes

## Scope

This engineering candidate adds metadata-only evidence recording and internal Recovery Officer notes to the disposable local Supabase integration environment. It does not accept files, identity documents, selfies, OTP values, bank statements, or raw contact details.

## Evidence recording

Every evidence item records:
- class A–E and its constrained source category;
- a minimal source identity label and relationship category;
- how the source was obtained (previously verified, independently sourced, historical record, direct prior relationship, or current phone control);
- whether the relationship predates the recovery request;
- verification method and date, outcome, independence group, and limitations.

The database enforces the approved class/source mapping:
- A: previously verified Credo channel;
- B: supplier, market association, or institution, independently sourced and assigned an independence group;
- C: historical consistency only;
- D: direct prior relationship that predates the request;
- E: current phone control only.

Class B evidence must have an independence group. The system records whether a source relationship predates the request; it does not infer independence merely because two labels differ. No automatic evidence sufficiency or approval is performed by these endpoints.

## Internal notes

Review notes are stored separately from evidence and are available only through the MFA-protected Recovery Officer notes endpoint. The ordinary case-detail endpoint continues to exclude internal notes. Note creation and evidence recording each create an audit event in the same database transaction.

## Authorization and restrictions

Both endpoints verify the Auth bearer token, require current AAL2, and check the active server-managed Recovery Officer role on every request. Database RPCs independently recheck the active role, lock the case row, block self-review, and allow writes only while the case is open for review.

Neither endpoint changes case status, decides a case, creates an appeal, assigns a role, searches candidate owners, or links merchant records. Identity-document storage and privacy controls remain outside this milestone.

## Verification

The local integration test covers MFA denial, missing-role denial, invalid evidence class/source combinations, successful independent supplier evidence capture, atomic audit creation, internal note creation/listing, self-review denial, and role revocation.

## Deployment status

Local-only candidate. No production migration, hosted Supabase setting, role activation, deployment, merchant data, or real recovery case was changed. Legal/privacy review and separate decision/linking implementation remain required.

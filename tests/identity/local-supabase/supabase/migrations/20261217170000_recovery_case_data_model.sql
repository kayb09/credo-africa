-- Recovery case data model candidate. Applied only to disposable local Supabase.
-- Not a hosted/production migration. Candidate owner references stay private.

create table if not exists credo_private.recovery_cases (
  id uuid primary key default gen_random_uuid(),
  case_kind text not null default 'recovery' check (case_kind in ('recovery', 'appeal')),
  claimant_user_id uuid not null references auth.users(id) on delete restrict,
  parent_case_id uuid references credo_private.recovery_cases(id) on delete restrict,
  idempotency_key uuid not null,
  request_category text not null check (request_category in ('no_match', 'phone_lost', 'phone_changed', 'phone_shared', 'phone_reassigned', 'other')),
  previous_business_name text not null check (length(btrim(previous_business_name)) between 1 and 120),
  general_trading_area text not null check (length(btrim(general_trading_area)) between 1 and 120),
  business_category text not null check (length(btrim(business_category)) between 1 and 80),
  profile_use_period text not null check (length(btrim(profile_use_period)) between 1 and 80),
  historic_phone_status text not null check (historic_phone_status in ('lost', 'changed', 'shared', 'possibly_reassigned', 'accessible', 'unknown')),
  claimant_explanation text check (claimant_explanation is null or length(claimant_explanation) <= 1000),
  status text not null default 'requested' check (status in ('requested', 'awaiting_evidence', 'under_review', 'approved', 'linked', 'rejected', 'escalated', 'expired', 'withdrawn')),
  candidate_owner_id uuid,
  assigned_officer_user_id uuid references auth.users(id) on delete restrict,
  decision_by uuid references auth.users(id) on delete restrict,
  decision_reason_code text,
  decision_at timestamptz,
  rejected_at timestamptz,
  appeal_deadline timestamptz,
  last_meaningful_claimant_activity_at timestamptz not null default now(),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recovery_case_kind_parent_check check (
    (case_kind = 'recovery' and parent_case_id is null)
    or (case_kind = 'appeal' and parent_case_id is not null)
  ),
  constraint recovery_case_not_self_decided check (decision_by is null or decision_by <> claimant_user_id),
  constraint recovery_case_decision_fields_check check (
    (decision_at is null and decision_reason_code is null)
    or (decision_at is not null and decision_reason_code is not null)
  ),
  constraint recovery_case_rejection_clock_check check (
    (status <> 'rejected' and rejected_at is null and appeal_deadline is null)
    or (status = 'rejected' and rejected_at is not null and appeal_deadline = rejected_at + interval '30 days')
  )
);

create unique index if not exists recovery_case_idempotency_per_claimant
  on credo_private.recovery_cases (claimant_user_id, idempotency_key);
create unique index if not exists recovery_one_open_recovery_per_claimant
  on credo_private.recovery_cases (claimant_user_id)
  where case_kind = 'recovery'
    and status in ('requested', 'awaiting_evidence', 'under_review', 'approved', 'escalated');
create unique index if not exists recovery_one_appeal_per_parent
  on credo_private.recovery_cases (parent_case_id)
  where case_kind = 'appeal';

create table if not exists credo_private.recovery_evidence_items (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references credo_private.recovery_cases(id) on delete restrict,
  evidence_class text not null check (evidence_class in ('A', 'B', 'C', 'D', 'E')),
  source_category text not null check (source_category in ('previously_verified_channel', 'supplier', 'market_association', 'institution', 'historical_consistency', 'prior_relationship', 'phone_otp')),
  verification_method text not null check (length(btrim(verification_method)) between 1 and 300),
  verified_at timestamptz,
  outcome text not null check (outcome in ('supports', 'contradicts', 'inconclusive', 'pending')),
  independence_group text,
  limitation_note text check (limitation_note is null or length(limitation_note) <= 500),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists credo_private.recovery_audit_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references credo_private.recovery_cases(id) on delete restrict,
  actor_user_id uuid references auth.users(id) on delete restrict,
  actor_role text not null check (actor_role in ('claimant', 'recovery_officer', 'system')),
  event_type text not null check (event_type in ('request_created', 'status_changed', 'evidence_recorded', 'decision_recorded', 'appeal_created', 'owner_linked', 'case_expired', 'case_withdrawn', 'access_event')),
  reason_code text,
  evidence_classes text[] not null default '{}',
  target_owner_id uuid,
  correlation_id uuid not null default gen_random_uuid(),
  occurred_at timestamptz not null default now()
);

create index if not exists recovery_cases_claimant_created_idx on credo_private.recovery_cases (claimant_user_id, created_at desc);
create index if not exists recovery_cases_review_queue_idx on credo_private.recovery_cases (status, created_at)
  where status in ('requested', 'awaiting_evidence', 'under_review', 'approved', 'escalated');
create index if not exists recovery_evidence_case_idx on credo_private.recovery_evidence_items (case_id, created_at);
create index if not exists recovery_audit_case_idx on credo_private.recovery_audit_events (case_id, occurred_at);

alter table credo_private.recovery_cases enable row level security;
alter table credo_private.recovery_evidence_items enable row level security;
alter table credo_private.recovery_audit_events enable row level security;
revoke all on table credo_private.recovery_cases from public, anon, authenticated;
revoke all on table credo_private.recovery_evidence_items from public, anon, authenticated;
revoke all on table credo_private.recovery_audit_events from public, anon, authenticated;
grant select, insert, update on table credo_private.recovery_cases to service_role;
grant select, insert, update on table credo_private.recovery_evidence_items to service_role;
grant select, insert on table credo_private.recovery_audit_events to service_role;

-- Enforce appeal eligibility at the database boundary, not only in UI code.
create or replace function credo_private.validate_recovery_appeal()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  parent_status text;
  parent_deadline timestamptz;
begin
  if new.case_kind <> 'appeal' then
    return new;
  end if;

  select parent.status, parent.appeal_deadline
    into parent_status, parent_deadline
  from credo_private.recovery_cases as parent
  where parent.id = new.parent_case_id
    and parent.case_kind = 'recovery'
  for update;

  if not found or parent_status <> 'rejected' or parent_deadline is null or now() > parent_deadline then
    raise exception 'appeal_not_eligible' using errcode = '22023';
  end if;

  return new;
end;
$function$;

revoke all on function credo_private.validate_recovery_appeal() from public, anon, authenticated;
create trigger recovery_appeal_eligibility_guard
before insert or update of case_kind, parent_case_id on credo_private.recovery_cases
for each row execute function credo_private.validate_recovery_appeal();

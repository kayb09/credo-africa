-- Synthetic owner-link fixtures and atomic recovery linking. Disposable local Supabase only.
-- These minimal public tables are test fixtures; production uses Credo's existing
-- owners/businesses tables and their already-approved schema.
create table if not exists public.owners (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid references auth.users(id) on delete set null
);
create unique index if not exists owners_auth_user_id_test_uidx
  on public.owners(auth_user_id) where auth_user_id is not null;
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.owners(id) on delete cascade,
  business_name text not null
);
alter table public.owners enable row level security;
alter table public.businesses enable row level security;
DO $constraint$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'credo_private.recovery_cases'::regclass
      AND conname = 'recovery_cases_candidate_owner_fkey'
  ) THEN
    ALTER TABLE credo_private.recovery_cases
      ADD CONSTRAINT recovery_cases_candidate_owner_fkey
      FOREIGN KEY (candidate_owner_id) REFERENCES public.owners(id) ON DELETE RESTRICT;
  END IF;
END
$constraint$;
revoke all on table public.owners, public.businesses from public, anon, authenticated;
revoke all on table public.owners, public.businesses from service_role;

create or replace function public.credo_link_recovered_owner(
  p_officer_user_id uuid,
  p_case_id uuid,
  p_candidate_owner_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_case credo_private.recovery_cases%rowtype;
  v_owner_auth_user_id uuid;
  v_existing_owner_id uuid;
  v_updated integer;
  v_now timestamptz := now();
begin
  if p_officer_user_id is null or not public.credo_is_active_recovery_officer(p_officer_user_id) then
    raise exception 'recovery_officer_required' using errcode = '42501';
  end if;
  if p_candidate_owner_id is null then
    raise exception 'candidate_owner_required' using errcode = '22023';
  end if;

  select * into v_case
  from credo_private.recovery_cases
  where id = p_case_id
  for update;
  if not found then raise exception 'case_not_found' using errcode = 'P0002'; end if;
  if v_case.claimant_user_id = p_officer_user_id then
    raise exception 'self_review_blocked' using errcode = '42501';
  end if;

  -- Safe retry after a lost HTTP response: return success only for the same
  -- already-linked case/owner/claimant tuple.
  if v_case.status = 'linked' then
    if v_case.candidate_owner_id = p_candidate_owner_id then
      select o.auth_user_id into v_owner_auth_user_id
      from public.owners o where o.id = p_candidate_owner_id;
      if v_owner_auth_user_id = v_case.claimant_user_id then
        return jsonb_build_object('case_reference', p_case_id, 'status', 'linked',
                                  'owner_linked', true, 'replayed', true);
      end if;
    end if;
    raise exception 'case_already_linked' using errcode = '23505';
  end if;
  if v_case.status <> 'approved' or v_case.decision_by is null or v_case.decision_at is null then
    raise exception 'case_not_approved' using errcode = '22023';
  end if;
  if v_case.decision_reason_code <> 'evidence_standard_met' or not exists (
    select 1 from credo_private.recovery_decision_assessments a
    where a.case_id = p_case_id and a.decision = 'approved'
      and a.officer_user_id = v_case.decision_by
  ) then
    raise exception 'case_approval_assessment_missing' using errcode = '22023';
  end if;
  if v_case.candidate_owner_id is not null then
    raise exception 'candidate_owner_already_selected' using errcode = '23505';
  end if;

  -- Serialize links for the claimant and candidate owner. Do not alter phone,
  -- owner UUID, name, or any business row.
  perform 1 from auth.users u where u.id = v_case.claimant_user_id for update;
  if not found then raise exception 'claimant_auth_user_missing' using errcode = 'P0002'; end if;

  select o.auth_user_id into v_owner_auth_user_id
  from public.owners o
  where o.id = p_candidate_owner_id
  for update;
  if not found then raise exception 'candidate_owner_not_found' using errcode = 'P0002'; end if;
  if v_owner_auth_user_id is not null then
    raise exception 'candidate_owner_already_linked' using errcode = '23505';
  end if;

  select o.id into v_existing_owner_id
  from public.owners o
  where o.auth_user_id = v_case.claimant_user_id
  for update;
  if v_existing_owner_id is not null then
    raise exception 'claimant_already_linked' using errcode = '23505';
  end if;

  update public.owners
  set auth_user_id = v_case.claimant_user_id
  where id = p_candidate_owner_id and auth_user_id is null;
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then raise exception 'owner_link_conflict' using errcode = '23505'; end if;

  update credo_private.recovery_cases
  set candidate_owner_id = p_candidate_owner_id,
      status = 'linked',
      updated_at = v_now
  where id = p_case_id;

  insert into credo_private.recovery_audit_events
    (case_id, actor_user_id, actor_role, event_type, reason_code, target_owner_id)
  values (p_case_id, p_officer_user_id, 'recovery_officer', 'owner_linked',
          'approved_recovery_owner_link', p_candidate_owner_id);

  return jsonb_build_object('case_reference', p_case_id, 'status', 'linked',
                            'owner_linked', true, 'replayed', false);
end;
$function$;
revoke all on function public.credo_link_recovered_owner(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.credo_link_recovered_owner(uuid, uuid, uuid) to service_role;

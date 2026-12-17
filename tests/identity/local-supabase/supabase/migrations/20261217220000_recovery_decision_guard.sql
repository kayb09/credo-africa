-- Recovery decision guard. Disposable local Supabase only.
-- Approval establishes eligibility only; it never links an owner record.
create table if not exists credo_private.recovery_decision_assessments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references credo_private.recovery_cases(id) on delete restrict,
  officer_user_id uuid not null references auth.users(id) on delete restrict,
  decision text not null check (decision in ('approved', 'rejected', 'escalated')),
  reason_code text not null,
  no_conflicts boolean not null,
  no_multiple_claimants boolean not null,
  no_fraud_signal boolean not null,
  legal_authority_clear boolean not null,
  sources_independently_verified boolean not null,
  evidence_classes text[] not null default '{}',
  supporting_b_sources integer not null default 0,
  has_predating_b_source boolean not null default false,
  has_a_source boolean not null default false,
  has_c_source boolean not null default false,
  has_e_source boolean not null default false,
  created_at timestamptz not null default now()
);
alter table credo_private.recovery_decision_assessments enable row level security;
revoke all on table credo_private.recovery_decision_assessments from public, anon, authenticated, service_role;

create or replace function public.credo_record_recovery_decision(
  p_officer_user_id uuid,
  p_case_id uuid,
  p_decision text,
  p_reason_code text,
  p_no_conflicts boolean,
  p_no_multiple_claimants boolean,
  p_no_fraud_signal boolean,
  p_legal_authority_clear boolean,
  p_sources_independently_verified boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_case credo_private.recovery_cases%rowtype;
  v_b_count integer := 0;
  v_b_identity_count integer := 0;
  v_b_predates boolean := false;
  v_a boolean := false;
  v_c boolean := false;
  v_e boolean := false;
  v_classes text[] := '{}';
  v_assessment uuid;
  v_now timestamptz := now();
begin
  if p_officer_user_id is null or not public.credo_is_active_recovery_officer(p_officer_user_id) then
    raise exception 'recovery_officer_required' using errcode = '42501';
  end if;
  select * into v_case from credo_private.recovery_cases where id = p_case_id for update;
  if not found then raise exception 'case_not_found' using errcode = 'P0002'; end if;
  if v_case.claimant_user_id = p_officer_user_id then
    raise exception 'self_review_blocked' using errcode = '42501';
  end if;
  if v_case.case_kind <> 'recovery' then
    raise exception 'appeal_decision_requires_separate_review' using errcode = '22023';
  end if;
  if (v_case.request_category = 'phone_lost' and v_case.historic_phone_status <> 'lost')
     or (v_case.request_category = 'phone_changed' and v_case.historic_phone_status <> 'changed')
     or (v_case.request_category = 'phone_shared' and v_case.historic_phone_status <> 'shared')
     or (v_case.request_category = 'phone_reassigned' and v_case.historic_phone_status <> 'possibly_reassigned') then
    raise exception 'case_phone_status_mismatch' using errcode = '22023';
  end if;
  if v_case.status not in ('requested', 'awaiting_evidence', 'under_review', 'escalated') then
    raise exception 'case_not_decidable' using errcode = '22023';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected', 'escalated') then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;
  if p_reason_code is null then
    raise exception 'invalid_decision_reason' using errcode = '22023';
  end if;
  if p_decision = 'approved' and p_reason_code <> 'evidence_standard_met' then
    raise exception 'invalid_decision_reason' using errcode = '22023';
  elsif p_decision = 'rejected' and p_reason_code not in ('insufficient_evidence', 'conflicting_evidence', 'unreliable_evidence') then
    raise exception 'invalid_decision_reason' using errcode = '22023';
  elsif p_decision = 'escalated' and p_reason_code not in ('verification_pending', 'governance_hold', 'high_risk') then
    raise exception 'invalid_decision_reason' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct e.evidence_class), '{}'::text[])
    into v_classes
  from credo_private.recovery_evidence_items e
  where e.case_id = p_case_id and e.outcome = 'supports'
    and e.source_identity_label is not null
    and (
      (e.evidence_class = 'A' and e.source_category = 'previously_verified_channel'
        and e.source_relationship_category = 'previously_verified_channel'
        and e.contact_origin = 'previously_verified')
      or (e.evidence_class = 'B' and e.source_category in ('supplier', 'market_association', 'institution')
        and e.source_relationship_category = e.source_category
        and e.contact_origin = 'independently_sourced'
        and nullif(btrim(coalesce(e.independence_group, '')), '') is not null)
      or (e.evidence_class = 'C' and e.source_category = 'historical_consistency'
        and e.source_relationship_category = 'historical_consistency'
        and e.contact_origin = 'historical_record')
      or (e.evidence_class = 'D' and e.source_category = 'prior_relationship'
        and e.source_relationship_category = 'prior_relationship'
        and e.contact_origin = 'direct_prior_relationship'
        and e.relationship_predates_request)
      or (e.evidence_class = 'E' and e.source_category = 'phone_otp'
        and e.source_relationship_category = 'current_phone_control'
        and e.contact_origin = 'current_phone_control')
    );

  select count(distinct e.independence_group)::integer,
         count(distinct e.source_identity_label)::integer,
         coalesce(bool_or(e.relationship_predates_request), false)
    into v_b_count, v_b_identity_count, v_b_predates
  from credo_private.recovery_evidence_items e
  where e.case_id = p_case_id and e.evidence_class = 'B'
    and e.outcome = 'supports'
    and e.source_category in ('supplier', 'market_association', 'institution')
    and e.source_relationship_category = e.source_category
    and e.contact_origin = 'independently_sourced'
    and e.source_identity_label is not null
    and nullif(btrim(coalesce(e.independence_group, '')), '') is not null;

  select coalesce(bool_or(e.evidence_class = 'A' and e.source_category = 'previously_verified_channel'
           and e.source_relationship_category = 'previously_verified_channel' and e.contact_origin = 'previously_verified'), false),
         coalesce(bool_or(e.evidence_class = 'C' and e.source_category = 'historical_consistency'
           and e.source_relationship_category = 'historical_consistency' and e.contact_origin = 'historical_record'), false),
         coalesce(bool_or(e.evidence_class = 'E' and e.source_category = 'phone_otp'
           and e.source_relationship_category = 'current_phone_control' and e.contact_origin = 'current_phone_control'), false)
    into v_a, v_c, v_e
  from credo_private.recovery_evidence_items e
  where e.case_id = p_case_id and e.outcome = 'supports'
    and e.source_identity_label is not null;
  if p_decision = 'approved' then
    if not coalesce(p_no_conflicts, false)
       or not coalesce(p_no_multiple_claimants, false)
       or not coalesce(p_no_fraud_signal, false)
       or not coalesce(p_legal_authority_clear, false)
       or not coalesce(p_sources_independently_verified, false) then
      raise exception 'approval_attestations_incomplete' using errcode = '22023';
    end if;
    if exists (
      select 1 from credo_private.recovery_evidence_items e
      where e.case_id = p_case_id and e.outcome <> 'supports'
    ) then
      raise exception 'evidence_conflict_or_unresolved' using errcode = '22023';
    end if;
    if v_case.request_category = 'phone_lost' then
      if not v_a and not (v_b_count >= 2 and v_b_identity_count >= 2 and v_b_predates) then
        raise exception 'evidence_standard_not_met' using errcode = '22023';
      end if;
    elsif v_case.request_category in ('phone_changed', 'phone_shared', 'phone_reassigned') then
      if not (v_b_count >= 2 and v_b_identity_count >= 2 and v_b_predates) then
        raise exception 'evidence_standard_not_met' using errcode = '22023';
      end if;
    elsif v_case.request_category = 'no_match' then
      if not (v_b_count >= 2 and v_b_identity_count >= 2) then
        raise exception 'evidence_standard_not_met' using errcode = '22023';
      end if;
    elsif v_case.request_category = 'other'
       and v_case.historic_phone_status = 'accessible' then
      if not (v_e and v_b_count >= 1 and v_c) then
        raise exception 'evidence_standard_not_met' using errcode = '22023';
      end if;
    else
      raise exception 'evidence_standard_not_met' using errcode = '22023';
    end if;
  end if;

  insert into credo_private.recovery_decision_assessments (
    case_id, officer_user_id, decision, reason_code,
    no_conflicts, no_multiple_claimants, no_fraud_signal,
    legal_authority_clear, sources_independently_verified,
    evidence_classes, supporting_b_sources, has_predating_b_source,
    has_a_source, has_c_source, has_e_source
  ) values (
    p_case_id, p_officer_user_id, p_decision, p_reason_code,
    coalesce(p_no_conflicts, false), coalesce(p_no_multiple_claimants, false),
    coalesce(p_no_fraud_signal, false), coalesce(p_legal_authority_clear, false),
    coalesce(p_sources_independently_verified, false),
    coalesce(v_classes, '{}'), least(v_b_count, v_b_identity_count), v_b_predates, v_a, v_c, v_e
  ) returning id into v_assessment;

  update credo_private.recovery_cases
  set status = p_decision,
      decision_by = p_officer_user_id,
      decision_at = v_now,
      decision_reason_code = p_reason_code,
      rejected_at = case when p_decision = 'rejected' then v_now else null end,
      appeal_deadline = case when p_decision = 'rejected' then v_now + interval '30 days' else null end,
      updated_at = v_now
  where id = p_case_id;

  insert into credo_private.recovery_audit_events
    (case_id, actor_user_id, actor_role, event_type, reason_code, evidence_classes)
  values (p_case_id, p_officer_user_id, 'recovery_officer', 'decision_recorded',
          p_reason_code, coalesce(v_classes, '{}'));

  return jsonb_build_object(
    'case_reference', p_case_id,
    'status', p_decision,
    'assessment_reference', v_assessment,
    'owner_linked', false
  );
end;
$function$;
revoke all on function public.credo_record_recovery_decision(uuid, uuid, text, text, boolean, boolean, boolean, boolean, boolean) from public, anon, authenticated;
grant execute on function public.credo_record_recovery_decision(uuid, uuid, text, text, boolean, boolean, boolean, boolean, boolean) to service_role;

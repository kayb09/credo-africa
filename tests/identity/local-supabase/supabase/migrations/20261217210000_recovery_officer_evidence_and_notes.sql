-- Recovery Officer evidence capture and private review notes.
-- Disposable local Supabase only; no raw documents or uploads are stored.
alter table credo_private.recovery_evidence_items
  add column if not exists source_identity_label text,
  add column if not exists source_relationship_category text,
  add column if not exists contact_origin text,
  add column if not exists relationship_predates_request boolean not null default false;

alter table credo_private.recovery_evidence_items
  add constraint recovery_evidence_source_identity_check
    check (source_identity_label is null or length(btrim(source_identity_label)) between 1 and 160),
  add constraint recovery_evidence_source_relationship_check
    check (source_relationship_category is null or source_relationship_category in (
      'previously_verified_channel', 'supplier', 'market_association', 'institution',
      'historical_consistency', 'prior_relationship', 'current_phone_control'
    )),
  add constraint recovery_evidence_contact_origin_check
    check (contact_origin is null or contact_origin in (
      'previously_verified', 'independently_sourced', 'historical_record',
      'direct_prior_relationship', 'current_phone_control'
    )),
  add constraint recovery_evidence_capture_consistency_check
    check (
      source_identity_label is null
      or (
        source_relationship_category is not null
        and contact_origin is not null
        and (
          (evidence_class = 'A' and source_category = 'previously_verified_channel'
            and source_relationship_category = 'previously_verified_channel'
            and contact_origin = 'previously_verified')
          or (evidence_class = 'B' and source_category in ('supplier', 'market_association', 'institution')
            and source_relationship_category = source_category
            and contact_origin = 'independently_sourced'
            and nullif(btrim(coalesce(independence_group, '')), '') is not null)
          or (evidence_class = 'C' and source_category = 'historical_consistency'
            and source_relationship_category = 'historical_consistency'
            and contact_origin = 'historical_record')
          or (evidence_class = 'D' and source_category = 'prior_relationship'
            and source_relationship_category = 'prior_relationship'
            and contact_origin = 'direct_prior_relationship'
            and relationship_predates_request)
          or (evidence_class = 'E' and source_category = 'phone_otp'
            and source_relationship_category = 'current_phone_control'
            and contact_origin = 'current_phone_control')
        )
      )
    );

create table if not exists credo_private.recovery_officer_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references credo_private.recovery_cases(id) on delete restrict,
  author_user_id uuid not null references auth.users(id) on delete restrict,
  note_text text not null check (length(btrim(note_text)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists recovery_officer_notes_case_idx
  on credo_private.recovery_officer_notes (case_id, created_at, id);
alter table credo_private.recovery_officer_notes enable row level security;
revoke all on table credo_private.recovery_officer_notes from public, anon, authenticated;
grant select, insert on table credo_private.recovery_officer_notes to service_role;

alter table credo_private.recovery_audit_events
  drop constraint if exists recovery_audit_events_event_type_check;
alter table credo_private.recovery_audit_events
  add constraint recovery_audit_events_event_type_check
  check (event_type in (
    'request_created', 'status_changed', 'evidence_recorded', 'review_note_recorded',
    'decision_recorded', 'appeal_created', 'owner_linked', 'case_expired',
    'case_withdrawn', 'access_event'
  ));

create or replace function public.credo_record_recovery_evidence(
  p_officer_user_id uuid,
  p_case_id uuid,
  p_evidence_class text,
  p_source_category text,
  p_source_identity_label text,
  p_source_relationship_category text,
  p_contact_origin text,
  p_relationship_predates_request boolean,
  p_verification_method text,
  p_verified_at timestamptz,
  p_outcome text,
  p_independence_group text default null,
  p_limitation_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  claimant_id uuid;
  case_status text;
  evidence_id uuid;
begin
  if p_officer_user_id is null or not public.credo_is_active_recovery_officer(p_officer_user_id) then
    raise exception 'recovery_officer_required' using errcode = '42501';
  end if;
  select c.claimant_user_id, c.status into claimant_id, case_status
  from credo_private.recovery_cases c where c.id = p_case_id for update;
  if not found then raise exception 'case_not_found' using errcode = 'P0002'; end if;
  if claimant_id = p_officer_user_id then raise exception 'self_review_blocked' using errcode = '42501'; end if;
  if case_status not in ('requested', 'awaiting_evidence', 'under_review', 'escalated') then
    raise exception 'case_not_open_for_evidence' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_source_identity_label, ''))) not between 1 and 160
     or length(btrim(coalesce(p_verification_method, ''))) not between 1 and 300
     or (p_limitation_note is not null and length(p_limitation_note) > 500)
     or (p_evidence_class = 'B' and length(btrim(coalesce(p_independence_group, ''))) = 0) then
    raise exception 'invalid_evidence' using errcode = '22023';
  end if;
  insert into credo_private.recovery_evidence_items (
    case_id, evidence_class, source_category, verification_method, verified_at,
    outcome, independence_group, limitation_note, created_by,
    source_identity_label, source_relationship_category, contact_origin,
    relationship_predates_request
  ) values (
    p_case_id, p_evidence_class, p_source_category, btrim(p_verification_method), p_verified_at,
    p_outcome, nullif(btrim(coalesce(p_independence_group, '')), ''),
    nullif(btrim(coalesce(p_limitation_note, '')), ''), p_officer_user_id,
    btrim(p_source_identity_label), p_source_relationship_category, p_contact_origin,
    coalesce(p_relationship_predates_request, false)
  ) returning id into evidence_id;

  insert into credo_private.recovery_audit_events
    (case_id, actor_user_id, actor_role, event_type, reason_code, evidence_classes)
  values (p_case_id, p_officer_user_id, 'recovery_officer', 'evidence_recorded',
          'recovery_evidence_capture', array[p_evidence_class]);
  return evidence_id;
end;
$function$;

create or replace function public.credo_add_recovery_officer_note(
  p_officer_user_id uuid,
  p_case_id uuid,
  p_note_text text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  claimant_id uuid;
  case_status text;
  note_id uuid;
begin
  if p_officer_user_id is null or not public.credo_is_active_recovery_officer(p_officer_user_id) then
    raise exception 'recovery_officer_required' using errcode = '42501';
  end if;
  select c.claimant_user_id, c.status into claimant_id, case_status
  from credo_private.recovery_cases c where c.id = p_case_id for update;
  if not found then raise exception 'case_not_found' using errcode = 'P0002'; end if;
  if claimant_id = p_officer_user_id then raise exception 'self_review_blocked' using errcode = '42501'; end if;
  if case_status not in ('requested', 'awaiting_evidence', 'under_review', 'escalated') then
    raise exception 'case_not_open_for_review' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_note_text, ''))) not between 1 and 2000 then
    raise exception 'invalid_note' using errcode = '22023';
  end if;
  insert into credo_private.recovery_officer_notes (case_id, author_user_id, note_text)
  values (p_case_id, p_officer_user_id, btrim(p_note_text))
  returning id into note_id;
  insert into credo_private.recovery_audit_events
    (case_id, actor_user_id, actor_role, event_type, reason_code)
  values (p_case_id, p_officer_user_id, 'recovery_officer', 'review_note_recorded', 'internal_review_note');
  return note_id;
end;
$function$;

create or replace function public.credo_list_recovery_officer_notes(
  p_officer_user_id uuid,
  p_case_id uuid
)
returns table(note_reference uuid, note_text text, recorded_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if p_officer_user_id is null or not public.credo_is_active_recovery_officer(p_officer_user_id) then
    raise exception 'recovery_officer_required' using errcode = '42501';
  end if;
  if exists (
    select 1 from credo_private.recovery_cases c
    where c.id = p_case_id and c.claimant_user_id = p_officer_user_id
  ) then
    raise exception 'self_review_blocked' using errcode = '42501';
  end if;
  return query
  select n.id, n.note_text, n.created_at
  from credo_private.recovery_officer_notes n
  where n.case_id = p_case_id
  order by n.created_at, n.id;
end;
$function$;

revoke all on function public.credo_record_recovery_evidence(uuid, uuid, text, text, text, text, text, boolean, text, timestamptz, text, text, text) from public, anon, authenticated;
revoke all on function public.credo_add_recovery_officer_note(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.credo_list_recovery_officer_notes(uuid, uuid) from public, anon, authenticated;
grant execute on function public.credo_record_recovery_evidence(uuid, uuid, text, text, text, text, text, boolean, text, timestamptz, text, text, text) to service_role;
grant execute on function public.credo_add_recovery_officer_note(uuid, uuid, text) to service_role;
grant execute on function public.credo_list_recovery_officer_notes(uuid, uuid) to service_role;

-- Extend the Officer-only case detail response with the source traceability
-- fields required by the approved evidence standard. Internal notes remain separate.
create or replace function public.credo_get_recovery_case_detail(p_case_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'case_reference', c.id,
    'case_kind', c.case_kind,
    'request_category', c.request_category,
    'previous_business_name', c.previous_business_name,
    'general_trading_area', c.general_trading_area,
    'business_category', c.business_category,
    'profile_use_period', c.profile_use_period,
    'historic_phone_status', c.historic_phone_status,
    'claimant_explanation', c.claimant_explanation,
    'status', c.status,
    'created_at', c.created_at,
    'last_activity_at', c.last_meaningful_claimant_activity_at,
    'evidence', coalesce((
      select jsonb_agg(jsonb_build_object(
        'evidence_reference', e.id,
        'evidence_class', e.evidence_class,
        'source_category', e.source_category,
        'source_identity_label', e.source_identity_label,
        'source_relationship_category', e.source_relationship_category,
        'contact_origin', e.contact_origin,
        'relationship_predates_request', e.relationship_predates_request,
        'verification_method', e.verification_method,
        'verified_at', e.verified_at,
        'outcome', e.outcome,
        'independence_group', e.independence_group,
        'limitation_note', e.limitation_note,
        'recorded_at', e.created_at
      ) order by e.created_at, e.id)
      from credo_private.recovery_evidence_items as e
      where e.case_id = c.id
    ), '[]'::jsonb)
  )
  from credo_private.recovery_cases as c
  where c.id = p_case_id;
$function$;
revoke all on function public.credo_get_recovery_case_detail(uuid) from public, anon, authenticated;
grant execute on function public.credo_get_recovery_case_detail(uuid) to service_role;

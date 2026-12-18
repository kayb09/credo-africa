-- Claimant appeal intake. Disposable local Supabase only.
create or replace function public.credo_create_recovery_appeal(
  p_claimant_user_id uuid,
  p_parent_case_id uuid,
  p_idempotency_key uuid,
  p_claimant_explanation text
)
returns table(case_id uuid, reused boolean)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_parent credo_private.recovery_cases%rowtype;
  v_existing_id uuid;
  v_existing_parent_id uuid;
  v_appeal_id uuid;
begin
  if p_claimant_user_id is null or p_parent_case_id is null or p_idempotency_key is null
     or length(btrim(coalesce(p_claimant_explanation, ''))) not between 1 and 1000 then
    raise exception 'invalid_appeal' using errcode = '22023';
  end if;

  -- Serialize use of a claimant-scoped idempotency key across different
  -- parent cases before taking the parent-specific lock. This prevents
  -- concurrent requests racing the unique index and returning a generic 503.
  perform pg_advisory_xact_lock(
    hashtextextended(p_claimant_user_id::text || ':appeal-key:' || p_idempotency_key::text, 0)
  );
  perform pg_advisory_xact_lock(
    hashtextextended(p_claimant_user_id::text || ':appeal-parent:' || p_parent_case_id::text, 0)
  );

  select * into v_parent
  from credo_private.recovery_cases c
  where c.id = p_parent_case_id
    and c.claimant_user_id = p_claimant_user_id
    and c.case_kind = 'recovery'
  for update;
  if not found then raise exception 'appeal_not_found' using errcode = 'P0002'; end if;

  -- An exact retry returns the same appeal, including after the filing window
  -- closes. An idempotency key cannot be reused for a different parent case.
  select c.id, c.parent_case_id into v_existing_id, v_existing_parent_id
  from credo_private.recovery_cases c
  where c.claimant_user_id = p_claimant_user_id
    and c.idempotency_key = p_idempotency_key
  limit 1;
  if v_existing_id is not null then
    if v_existing_parent_id is distinct from p_parent_case_id then
      raise exception 'idempotency_key_conflict' using errcode = '23505';
    end if;
    return query select v_existing_id, true;
    return;
  end if;

  -- Only one appeal may be filed for a rejected recovery case.
  select c.id into v_existing_id
  from credo_private.recovery_cases c
  where c.case_kind = 'appeal' and c.parent_case_id = p_parent_case_id
  limit 1;
  if v_existing_id is not null then
    return query select v_existing_id, true;
    return;
  end if;

  if v_parent.status <> 'rejected' or v_parent.appeal_deadline is null
     or now() > v_parent.appeal_deadline then
    raise exception 'appeal_not_eligible' using errcode = '22023';
  end if;

  insert into credo_private.recovery_cases (
    case_kind, claimant_user_id, parent_case_id, idempotency_key,
    request_category, previous_business_name, general_trading_area,
    business_category, profile_use_period, historic_phone_status,
    claimant_explanation, status, last_meaningful_claimant_activity_at
  ) values (
    'appeal', p_claimant_user_id, p_parent_case_id, p_idempotency_key,
    v_parent.request_category, v_parent.previous_business_name, v_parent.general_trading_area,
    v_parent.business_category, v_parent.profile_use_period, v_parent.historic_phone_status,
    btrim(p_claimant_explanation), 'requested', now()
  ) returning id into v_appeal_id;

  insert into credo_private.recovery_audit_events
    (case_id, actor_user_id, actor_role, event_type, reason_code)
  values (v_appeal_id, p_claimant_user_id, 'claimant', 'appeal_created', 'claimant_appeal_submitted');

  return query select v_appeal_id, false;
end;
$function$;
revoke all on function public.credo_create_recovery_appeal(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.credo_create_recovery_appeal(uuid, uuid, uuid, text) to service_role;

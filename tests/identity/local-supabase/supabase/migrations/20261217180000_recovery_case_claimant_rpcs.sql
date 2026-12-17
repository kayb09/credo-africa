-- Trusted claimant intake/status RPCs. Disposable local integration project only.
-- Edge Functions must verify Auth tokens before calling these service-role-only RPCs.

create table if not exists credo_private.recovery_intake_rate_limits (
  claimant_user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0),
  updated_at timestamptz not null default now()
);
alter table credo_private.recovery_intake_rate_limits enable row level security;
revoke all on table credo_private.recovery_intake_rate_limits from public, anon, authenticated, service_role;

create or replace function public.credo_create_recovery_case(
  p_claimant_user_id uuid,
  p_idempotency_key uuid,
  p_request_category text,
  p_previous_business_name text,
  p_general_trading_area text,
  p_business_category text,
  p_profile_use_period text,
  p_historic_phone_status text,
  p_claimant_explanation text default null
)
returns table(case_id uuid, reused boolean)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  existing_id uuid;
  rate_window timestamptz;
  rate_count integer;
  created_id uuid;
begin
  if p_claimant_user_id is null or p_idempotency_key is null then
    raise exception 'invalid_intake' using errcode = '22023';
  end if;
  if p_request_category not in ('no_match', 'phone_lost', 'phone_changed', 'phone_shared', 'phone_reassigned', 'other')
     or p_historic_phone_status not in ('lost', 'changed', 'shared', 'possibly_reassigned', 'accessible', 'unknown')
     or length(btrim(coalesce(p_previous_business_name, ''))) not between 1 and 120
     or length(btrim(coalesce(p_general_trading_area, ''))) not between 1 and 120
     or length(btrim(coalesce(p_business_category, ''))) not between 1 and 80
     or length(btrim(coalesce(p_profile_use_period, ''))) not between 1 and 80
     or (p_claimant_explanation is not null and length(p_claimant_explanation) > 1000) then
    raise exception 'invalid_intake' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_claimant_user_id::text, 0));

  select c.id into existing_id
  from credo_private.recovery_cases as c
  where c.claimant_user_id = p_claimant_user_id
    and c.idempotency_key = p_idempotency_key
  limit 1;
  if existing_id is not null then
    return query select existing_id, true;
    return;
  end if;

  select c.id into existing_id
  from credo_private.recovery_cases as c
  where c.claimant_user_id = p_claimant_user_id
    and c.case_kind = 'recovery'
    and c.status in ('requested', 'awaiting_evidence', 'under_review', 'approved', 'escalated')
  order by c.created_at desc
  limit 1;
  if existing_id is not null then
    return query select existing_id, true;
    return;
  end if;

  select l.window_started_at, l.request_count
    into rate_window, rate_count
  from credo_private.recovery_intake_rate_limits as l
  where l.claimant_user_id = p_claimant_user_id
  for update;

  if not found then
    insert into credo_private.recovery_intake_rate_limits
      (claimant_user_id, window_started_at, request_count)
    values (p_claimant_user_id, now(), 1);
  elsif rate_window <= now() - interval '24 hours' then
    update credo_private.recovery_intake_rate_limits
    set window_started_at = now(), request_count = 1, updated_at = now()
    where claimant_user_id = p_claimant_user_id;
  elsif rate_count >= 5 then
    raise exception 'intake_rate_limited' using errcode = 'P0001';
  else
    update credo_private.recovery_intake_rate_limits
    set request_count = request_count + 1, updated_at = now()
    where claimant_user_id = p_claimant_user_id;
  end if;

  insert into credo_private.recovery_cases (
    claimant_user_id, idempotency_key, request_category,
    previous_business_name, general_trading_area, business_category,
    profile_use_period, historic_phone_status, claimant_explanation
  ) values (
    p_claimant_user_id, p_idempotency_key, p_request_category,
    btrim(p_previous_business_name), btrim(p_general_trading_area), btrim(p_business_category),
    btrim(p_profile_use_period), p_historic_phone_status, nullif(btrim(coalesce(p_claimant_explanation, '')), '')
  )
  returning id into created_id;

  insert into credo_private.recovery_audit_events
    (case_id, actor_user_id, actor_role, event_type, reason_code)
  values (created_id, p_claimant_user_id, 'claimant', 'request_created', 'no_match_intake');

  return query select created_id, false;
end;
$function$;

create or replace function public.credo_get_recovery_case_status(
  p_claimant_user_id uuid,
  p_case_id uuid
)
returns table(case_id uuid, public_status text)
language sql
stable
security definer
set search_path = ''
as $function$
  select c.id,
    case
      when c.status in ('requested', 'awaiting_evidence') then 'received'
      when c.status in ('under_review', 'escalated') then 'under_review'
      when c.status = 'approved' then 'review_complete'
      when c.status = 'linked' then 'complete'
      else 'closed'
    end as public_status
  from credo_private.recovery_cases as c
  where c.id = p_case_id
    and c.claimant_user_id = p_claimant_user_id;
$function$;

revoke all on function public.credo_create_recovery_case(uuid, uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.credo_get_recovery_case_status(uuid, uuid) from public, anon, authenticated;
grant execute on function public.credo_create_recovery_case(uuid, uuid, text, text, text, text, text, text, text) to service_role;
grant execute on function public.credo_get_recovery_case_status(uuid, uuid) to service_role;

-- Read-only Recovery Officer queue RPC. Local disposable Supabase only.
create or replace function public.credo_list_recovery_cases(
  p_limit integer default 26,
  p_before_created_at timestamptz default null,
  p_before_case_id uuid default null
)
returns table(
  case_id uuid,
  case_kind text,
  request_category text,
  previous_business_name text,
  general_trading_area text,
  business_category text,
  profile_use_period text,
  historic_phone_status text,
  case_status text,
  created_at timestamptz,
  last_meaningful_claimant_activity_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if p_limit is null or p_limit < 1 or p_limit > 51
     or ((p_before_created_at is null) <> (p_before_case_id is null)) then
    raise exception 'invalid_queue_query' using errcode = '22023';
  end if;

  return query
  select c.id, c.case_kind, c.request_category, c.previous_business_name,
         c.general_trading_area, c.business_category, c.profile_use_period,
         c.historic_phone_status, c.status, c.created_at,
         c.last_meaningful_claimant_activity_at
  from credo_private.recovery_cases as c
  where c.status in ('requested', 'awaiting_evidence', 'under_review', 'approved', 'escalated')
    and (p_before_created_at is null or (c.created_at, c.id) < (p_before_created_at, p_before_case_id))
  order by c.created_at desc, c.id desc
  limit p_limit;
end;
$function$;

revoke all on function public.credo_list_recovery_cases(integer, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.credo_list_recovery_cases(integer, timestamptz, uuid) to service_role;

-- Read-only Recovery Officer case detail. Disposable local Supabase only.
-- Return only claimant-supplied intake and evidence metadata; never candidate owner IDs,
-- claimant Auth IDs, internal notes, decision records, or audit history.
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
  where c.id = p_case_id
    and c.status in ('requested', 'awaiting_evidence', 'under_review', 'approved', 'escalated', 'rejected', 'linked', 'expired', 'withdrawn');
$function$;
revoke all on function public.credo_get_recovery_case_detail(uuid) from public, anon, authenticated;
grant execute on function public.credo_get_recovery_case_detail(uuid) to service_role;

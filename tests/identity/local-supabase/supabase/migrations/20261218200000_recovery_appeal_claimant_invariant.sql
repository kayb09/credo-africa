-- Strengthen the database invariant for claimant appeals.
-- Disposable local Supabase migration only; never apply to hosted production.
create or replace function credo_private.validate_recovery_appeal()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  parent_status text;
  parent_deadline timestamptz;
  parent_claimant_user_id uuid;
begin
  if new.case_kind <> 'appeal' then
    return new;
  end if;

  select parent.status, parent.appeal_deadline, parent.claimant_user_id
    into parent_status, parent_deadline, parent_claimant_user_id
  from credo_private.recovery_cases as parent
  where parent.id = new.parent_case_id
    and parent.case_kind = 'recovery'
  for update;

  if not found
     or parent_claimant_user_id is distinct from new.claimant_user_id
     or parent_status <> 'rejected'
     or parent_deadline is null
     or now() > parent_deadline then
    raise exception 'appeal_not_eligible' using errcode = '23514';
  end if;

  return new;
end;
$function$;

drop trigger if exists recovery_appeal_eligibility_guard on credo_private.recovery_cases;
create trigger recovery_appeal_eligibility_guard
before insert or update of case_kind, parent_case_id, claimant_user_id
on credo_private.recovery_cases
for each row execute function credo_private.validate_recovery_appeal();

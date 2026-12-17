-- Private Recovery Officer role store. This migration is applied only in the
-- disposable local Supabase Auth integration environment at this stage.
create schema if not exists credo_private;

revoke all on schema credo_private from public, anon, authenticated;
grant usage on schema credo_private to service_role;

create table if not exists credo_private.recovery_officer_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  role text not null check (role = 'recovery_officer'),
  status text not null check (status in ('active', 'revoked')),
  assigned_at timestamptz not null default now(),
  assigned_by uuid references auth.users(id) on delete restrict,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete restrict,
  constraint recovery_officer_revocation_state_check check (
    (status = 'active' and revoked_at is null and revoked_by is null)
    or
    (status = 'revoked' and revoked_at is not null)
  )
);

create unique index if not exists recovery_officer_one_active_assignment_per_user
  on credo_private.recovery_officer_assignments (user_id, role)
  where status = 'active';

alter table credo_private.recovery_officer_assignments enable row level security;
revoke all on table credo_private.recovery_officer_assignments from public, anon, authenticated;
grant select on table credo_private.recovery_officer_assignments to service_role;

create or replace function public.credo_is_active_recovery_officer(p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.role() <> 'service_role' then
    raise insufficient_privilege using message = 'service role required';
  end if;

  return exists (
    select 1
    from credo_private.recovery_officer_assignments as assignment
    where assignment.user_id = p_user_id
      and assignment.role = 'recovery_officer'
      and assignment.status = 'active'
  );
end;
$function$;

revoke all on function public.credo_is_active_recovery_officer(uuid) from public, anon, authenticated;
grant execute on function public.credo_is_active_recovery_officer(uuid) to service_role;

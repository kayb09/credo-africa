#!/usr/bin/env bash
set -Eeuo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
command -v docker >/dev/null 2>&1 || { echo 'ERROR: docker is required' >&2; exit 2; }
CONTAINER="credo-identity-test-$$"
cleanup() { docker stop "$CONTAINER" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker run --rm --detach --name "$CONTAINER" --network none \
  --tmpfs /var/lib/postgresql/data:rw,noexec,nosuid,size=1g \
  --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17 >/dev/null
ready=false
for attempt in $(seq 1 60); do
  if docker exec "$CONTAINER" pg_isready -U postgres -d postgres >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
[[ $ready == true ]] || { echo 'ERROR: isolated PostgreSQL 17 did not become ready' >&2; exit 2; }
psql_exec() { docker exec -i "$CONTAINER" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
psql_exec -f - < "$ROOT/tests/identity/bootstrap.sql"
psql_exec -f - < "$ROOT/docs/audit/live-public-schema.sql"
psql_exec -f - < "$ROOT/tests/identity/fixtures.sql"
psql_exec -f - < "$ROOT/supabase/migrations/20261216090000_merchant_onboarding_foundation.sql"
psql_exec -f - < "$ROOT/supabase/migrations/20261217090000_sync_verified_owner_phone.sql"
pass() { printf 'PASS %s\n' "$1"; }
tests_passed=0
pass_counted() { pass "$1"; tests_passed=$((tests_passed + 1)); }
value() {
  local label=$1 expected=$2 sql=$3 output actual
  output=$(psql_exec -qAt -c "$sql")
  actual=$(printf '%s\n' "$output" | tail -n 1)
  [[ $actual == "$expected" ]] || { printf 'FAIL %s: expected %s got %s\n' "$label" "$expected" "$actual" >&2; exit 1; }
  pass_counted "$label"
}
denied() {
  local label=$1 expected_sqlstate=$2 sql=$3 output
  if output=$(psql_exec -qAt -v VERBOSITY=verbose -c "$sql" 2>&1); then
    printf 'FAIL %s: unexpectedly succeeded\n' "$label" >&2
    exit 1
  fi
  if ! grep -Eq "ERROR:[[:space:]]+${expected_sqlstate}:" <<< "$output"; then
    printf 'FAIL %s: expected SQLSTATE %s, got a different failure\n' "$label" "$expected_sqlstate" >&2
    exit 1
  fi
  pass_counted "$label (SQLSTATE $expected_sqlstate)"
}
ua=00000000-0000-4000-8000-000000000011
ub=00000000-0000-4000-8000-000000000012
uc=00000000-0000-4000-8000-000000000013
reqa=30000000-0000-4000-8000-000000000001
reqa2=30000000-0000-4000-8000-000000000002
reqb=30000000-0000-4000-8000-000000000004
reqd=30000000-0000-4000-8000-000000000005
value 'anonymous cannot execute initial RPC' t "SELECT NOT has_function_privilege('anon','public.create_initial_merchant(uuid,text,text,text,text,integer)','EXECUTE')"
value 'anonymous cannot execute verified-phone sync' t "SELECT NOT has_function_privilege('anon','public.sync_verified_owner_phone()','EXECUTE')"
denied 'anonymous initial RPC call is rejected' 42501 "SET ROLE anon; SELECT * FROM public.create_initial_merchant('30000000-0000-4000-8000-000000000009','Anon Owner','Anon Shop')"
denied 'anonymous cannot read owners' 42501 "SET ROLE anon; SELECT count(*) FROM public.owners"
denied 'anonymous cannot read businesses' 42501 "SET ROLE anon; SELECT count(*) FROM public.businesses"
a=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT * FROM public.create_initial_merchant('$reqa','Owner Alpha','Alpha Shop','retail','Durban')" | tail -n 1)
owner_a=${a%%|*}; business_a=${a##*|}
pass_counted 'user A creates initial owner and business'
value 'verified phone is derived from the Auth user' t "SELECT phone = '+19999999011' FROM public.owners WHERE id='$owner_a'"
# Simulate the idempotency payload written by the preceding migration.
psql_exec -c "UPDATE app_private.onboarding_initial_requests SET payload=payload-'age_years' WHERE auth_user_id='$ua' AND request_id='$reqa'"
replay=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT * FROM public.create_initial_merchant('$reqa','Owner Alpha','Alpha Shop','retail','Durban')" | tail -n 1)
[[ "$replay" == "$owner_a|$business_a" ]] || { echo 'FAIL initial retry returned different IDs' >&2; exit 1; }
pass_counted 'initial retry returns original IDs'
denied 'initial idempotency payload mismatch rejected' 22023 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT * FROM public.create_initial_merchant('$reqa','Changed Name','Alpha Shop','retail','Durban')"
value 'RPC does not accept caller Auth user ID' t "SELECT NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.create_initial_merchant(uuid,text,text,text,text,integer)'::regprocedure AND pg_get_function_arguments(oid) ILIKE '%auth_user_id%')"
business_a2=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT public.create_additional_business('$reqa2','Second Shop','services','Cape Town')" | tail -n 1)
pass_counted 'user A creates second business'
replay_a2=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT public.create_additional_business('$reqa2','Second Shop','services','Cape Town')" | tail -n 1)
[[ "$business_a2" == "$replay_a2" ]] || { echo 'FAIL additional retry returned different ID' >&2; exit 1; }
pass_counted 'additional business retry returns original ID'
denied 'additional-business idempotency payload mismatch rejected' 22023 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT public.create_additional_business('$reqa2','Changed Shop','services','Cape Town')"
b=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT * FROM public.create_initial_merchant('$reqb','Owner Beta','Beta Shop','retail','Pretoria')" | tail -n 1)
owner_b=${b%%|*}; business_b=${b##*|}
pass_counted 'user B creates independent owner and business'
value 'unverified email user keeps owner phone null' t "SELECT phone IS NULL FROM public.owners WHERE id='$owner_b'"
value 'user A sees only own owner' 1 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT count(*) FROM public.owners"
value 'user A sees only own businesses' 2 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT count(*) FROM public.businesses"
value 'user B sees only own owner' 1 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT count(*) FROM public.owners"
value 'user B sees only own business' 1 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT count(*) FROM public.businesses"
value 'user B cannot read A owner' 0 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT count(*) FROM public.owners WHERE id='$owner_a'"
value 'user B cannot read A business' 0 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT count(*) FROM public.businesses WHERE id='$business_a'"
denied 'authenticated direct owner update denied' 42501 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); UPDATE public.owners SET full_name='forged' WHERE id='$owner_a'"
denied 'authenticated direct business update denied' 42501 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); UPDATE public.businesses SET business_name='forged' WHERE id='$business_a'"
denied 'user A cannot mutate user B business' 42501 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); UPDATE public.businesses SET business_name='forged' WHERE id='$business_b'"
value 'historical owner and business UUIDs preserved' t "SELECT EXISTS(SELECT 1 FROM public.owners WHERE id='10000000-0000-4000-8000-000000000091' AND phone='+19999999991' AND auth_user_id IS NULL) AND EXISTS(SELECT 1 FROM public.businesses WHERE id='20000000-0000-4000-8000-000000000091')"
denied 'verified phone matching historical owner fails closed' 23505 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$uc',false); SELECT * FROM public.create_initial_merchant('30000000-0000-4000-8000-000000000006','Review Owner','Review Shop')"
value 'phone collision does not link the historical owner' t "SELECT auth_user_id IS NULL FROM public.owners WHERE id='10000000-0000-4000-8000-000000000091'"

d=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000014',false); SELECT * FROM public.create_initial_merchant('$reqd','Owner Delta','Delta Shop','retail','Gqeberha',4)" | tail -n 1)
owner_d=${d%%|*}
value 'unconfirmed Auth phone is not copied and age is preserved' t "SELECT phone IS NULL AND EXISTS (SELECT 1 FROM public.businesses WHERE owner_id='$owner_d' AND age_years=4) FROM public.owners WHERE id='$owner_d'"
denied 'unconfirmed Auth phone cannot be synchronized' 22023 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000014',false); SELECT public.sync_verified_owner_phone()"
psql_exec -c "UPDATE auth.users SET phone_confirmed_at=now() WHERE id='00000000-0000-4000-8000-000000000014'"
psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000014',false); SELECT public.sync_verified_owner_phone()" >/dev/null
value 'verified Auth phone sync updates the mapped owner' t "SELECT phone='+19999999014' AND auth_user_id='00000000-0000-4000-8000-000000000014' FROM public.owners WHERE id='$owner_d'"
psql_exec -c "UPDATE auth.users SET phone='+19999999015', phone_confirmed_at=now() WHERE id='$ub'"
denied 'verified phone collision fails closed during sync' 23505 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT public.sync_verified_owner_phone()"
value 'phone collision leaves existing owner unchanged' t "SELECT phone IS NULL FROM public.owners WHERE id='$owner_b'"
denied 'unlinked Auth user cannot synchronize an owner phone' P0002 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$uc',false); SELECT public.sync_verified_owner_phone()"
psql_exec -c "UPDATE auth.users SET phone=NULL, phone_confirmed_at=NULL WHERE id='$uc'"
psql_exec -c "ALTER TABLE public.businesses ADD CONSTRAINT identity_test_fail_business CHECK (business_name <> 'Force Failure')"
before=$(psql_exec -qAt -c 'SELECT count(*) FROM public.owners')
denied 'failed business insert aborts owner creation' 23514 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$uc',false); SELECT * FROM public.create_initial_merchant('30000000-0000-4000-8000-000000000003','Rollback Owner','Force Failure')"
after=$(psql_exec -qAt -c 'SELECT count(*) FROM public.owners')
[[ "$before" == "$after" ]] || { echo 'FAIL failed business insert left an owner row' >&2; exit 1; }
pass_counted 'owner and business creation rolls back atomically'

# Temporarily grant UPDATE in this disposable database to distinguish an RLS
# zero-row result from an SQL error; restore the normal grant state afterward.
psql_exec -c 'GRANT UPDATE ON public.businesses TO authenticated'
rls_rows=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); WITH changed AS (UPDATE public.businesses SET business_name='Cross Tenant Attempt' WHERE id='$business_b' RETURNING id) SELECT count(*) FROM changed" | tail -n 1)
[[ "$rls_rows" == '0' ]] || { echo "FAIL cross-tenant RLS update returned $rls_rows rows" >&2; exit 1; }
value 'cross-owner RLS update affects zero rows without SQL error' 0 "SELECT count(*) FROM public.businesses WHERE id='$business_b' AND business_name='Cross Tenant Attempt'"
psql_exec -c 'REVOKE UPDATE ON public.businesses FROM authenticated'

printf 'IDENTITY TESTS PASSED: %s\n' "$tests_passed"

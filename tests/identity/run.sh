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
pass() { printf 'PASS %s\n' "$1"; }
value() {
  local label=$1 expected=$2 sql=$3 output actual
  output=$(psql_exec -qAt -c "$sql")
  actual=$(printf '%s\n' "$output" | tail -n 1)
  [[ $actual == "$expected" ]] || { printf 'FAIL %s: expected %s got %s\n' "$label" "$expected" "$actual" >&2; exit 1; }
  pass "$label"
}
denied() {
  local label=$1 sql=$2 output
  if output=$(psql_exec -qAt -c "$sql" 2>&1); then printf 'FAIL %s: unexpectedly succeeded\n' "$label" >&2; exit 1; fi
  pass "$label"
}
ua=00000000-0000-4000-8000-000000000011
ub=00000000-0000-4000-8000-000000000012
uc=00000000-0000-4000-8000-000000000013
reqa=30000000-0000-4000-8000-000000000001
reqa2=30000000-0000-4000-8000-000000000002
reqb=30000000-0000-4000-8000-000000000004
value 'anonymous cannot execute initial RPC' true "SELECT NOT has_function_privilege('anon','public.create_initial_merchant(uuid,text,text,text,text)','EXECUTE')"
denied 'anonymous cannot read owners' "SET ROLE anon; SELECT count(*) FROM public.owners"
denied 'anonymous cannot read businesses' "SET ROLE anon; SELECT count(*) FROM public.businesses"
a=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT * FROM public.create_initial_merchant('$reqa','Owner Alpha','Alpha Shop','retail','Durban')" | tail -n 1)
owner_a=${a%%|*}; business_a=${a##*|}
pass 'user A creates initial owner and business'
value 'phone nullable for Auth registration' true "SELECT phone IS NULL FROM public.owners WHERE id='$owner_a'"
replay=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT * FROM public.create_initial_merchant('$reqa','Owner Alpha','Alpha Shop','retail','Durban')" | tail -n 1)
[[ "$replay" == "$owner_a|$business_a" ]] || { echo 'FAIL initial retry returned different IDs' >&2; exit 1; }
pass 'initial retry returns original IDs'
denied 'initial idempotency payload mismatch rejected' "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT * FROM public.create_initial_merchant('$reqa','Changed Name','Alpha Shop','retail','Durban')"
value 'RPC does not accept caller Auth user ID' true "SELECT NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid='public.create_initial_merchant(uuid,text,text,text,text)'::regprocedure AND pg_get_function_arguments(oid) ILIKE '%auth_user_id%')"
business_a2=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT public.create_additional_business('$reqa2','Second Shop','services','Cape Town')" | tail -n 1)
pass 'user A creates second business'
replay_a2=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT public.create_additional_business('$reqa2','Second Shop','services','Cape Town')" | tail -n 1)
[[ "$business_a2" == "$replay_a2" ]] || { echo 'FAIL additional retry returned different ID' >&2; exit 1; }
pass 'additional business retry returns original ID'
denied 'additional-business idempotency payload mismatch rejected' "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT public.create_additional_business('$reqa2','Changed Shop','services','Cape Town')"
b=$(psql_exec -qAt -c "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT * FROM public.create_initial_merchant('$reqb','Owner Beta','Beta Shop','retail','Pretoria')" | tail -n 1)
owner_b=${b%%|*}; business_b=${b##*|}
pass 'user B creates independent owner and business'
value 'user A sees only own owner' 1 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT count(*) FROM public.owners"
value 'user A sees only own businesses' 2 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); SELECT count(*) FROM public.businesses"
value 'user B sees only own owner' 1 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT count(*) FROM public.owners"
value 'user B sees only own business' 1 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT count(*) FROM public.businesses"
value 'user B cannot read A owner' 0 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT count(*) FROM public.owners WHERE id='$owner_a'"
value 'user B cannot read A business' 0 "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ub',false); SELECT count(*) FROM public.businesses WHERE id='$business_a'"
denied 'authenticated direct owner update denied' "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); UPDATE public.owners SET full_name='forged' WHERE id='$owner_a'"
denied 'authenticated direct business update denied' "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); UPDATE public.businesses SET business_name='forged' WHERE id='$business_a'"
denied 'user A cannot mutate user B business' "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$ua',false); UPDATE public.businesses SET business_name='forged' WHERE id='$business_b'"
value 'historical owner and business UUIDs preserved' true "SELECT EXISTS(SELECT 1 FROM public.owners WHERE id='10000000-0000-4000-8000-000000000091' AND phone='+19999999991') AND EXISTS(SELECT 1 FROM public.businesses WHERE id='20000000-0000-4000-8000-000000000091')"
psql_exec -c "ALTER TABLE public.businesses ADD CONSTRAINT identity_test_fail_business CHECK (business_name <> 'Force Failure')"
before=$(psql_exec -qAt -c 'SELECT count(*) FROM public.owners')
denied 'failed business insert aborts owner creation' "SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','$uc',false); SELECT * FROM public.create_initial_merchant('30000000-0000-4000-8000-000000000003','Rollback Owner','Force Failure')"
after=$(psql_exec -qAt -c 'SELECT count(*) FROM public.owners')
[[ "$before" == "$after" ]] || { echo 'FAIL failed business insert left an owner row' >&2; exit 1; }
pass 'owner and business creation rolls back atomically'
printf 'IDENTITY TESTS PASSED: 21\n'
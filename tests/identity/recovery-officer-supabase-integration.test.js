"use strict";

const assert = require("node:assert/strict");
const { createHmac, randomUUID } = require("node:crypto");
const { Client } = require("pg");
const test = require("node:test");
const { createClient } = require("@supabase/supabase-js");
const { authorizeRecoveryOfficer } = require("../../recovery-officer-authz.js");
const { createRecoveryOfficerSupabaseAdapters } = require("../../recovery-officer-supabase-adapter.js");

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SERVICE_ROLE_KEY;
const DB_URL = process.env.DB_URL;
const FUNCTION_URL = process.env.RECOVERY_OFFICER_FUNCTION_URL;

for (const [name, value] of Object.entries({
  SUPABASE_URL, SUPABASE_KEY, SERVICE_ROLE_KEY, DB_URL, FUNCTION_URL,
})) {
  assert.ok(value, `${name} must point to the disposable local Supabase stack`);
}

function decodeBase32(value) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of value.toUpperCase().replace(/=+$/, "")) {
    const index = alphabet.indexOf(char);
    assert.notEqual(index, -1, "Supabase returned a valid Base32 TOTP secret");
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) {
    bytes.push(parseInt(bits.slice(offset, offset + 8), 2));
  }
  return Buffer.from(bytes);
}

function totp(secret, timestamp = Date.now()) {
  const counter = BigInt(Math.floor(timestamp / 1000 / 30));
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(counter);
  const digest = createHmac("sha1", decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, "0");
}

function createPublicClient() {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function invokeEdge(accessToken) {
  const response = await fetch(FUNCTION_URL, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  return { status: response.status, body: await response.json() };
}
test("local Supabase Auth + verified TOTP + private role store enforce Recovery Officer access and revocation", async () => {
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const email = `credo-recovery-officer-${randomUUID()}@example.test`;
  const password = `Credo-Local-MFA-${randomUUID()}!Aa1`;
  let userId;
  let assignmentId;

  try {
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    assert.ifError(created.error);
    userId = created.data.user.id;

    const userClient = createPublicClient();
    const login = await userClient.auth.signInWithPassword({ email, password });
    assert.ifError(login.error);
    assert.ok(login.data.session?.access_token);

    const adapters = createRecoveryOfficerSupabaseAdapters({
      createClient,
      supabaseUrl: SUPABASE_URL,
      publishableKey: SUPABASE_KEY,
      serviceRoleKey: SERVICE_ROLE_KEY,
    });

    const aal1 = await authorizeRecoveryOfficer({
      authorization: `Bearer ${login.data.session.access_token}`,
      ...adapters,
    });
    assert.equal(aal1.allowed, false);
    assert.equal(aal1.code, "mfa_required");

    const edgeAal1 = await invokeEdge(login.data.session.access_token);
    assert.equal(edgeAal1.status, 403);
    assert.equal(edgeAal1.body.error, "mfa_required");

    const enrolled = await userClient.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Credo local integration test",
    });
    assert.ifError(enrolled.error);
    const challenge = await userClient.auth.mfa.challenge({ factorId: enrolled.data.id });
    assert.ifError(challenge.error);
    const verified = await userClient.auth.mfa.verify({
      factorId: enrolled.data.id,
      challengeId: challenge.data.id,
      code: totp(enrolled.data.totp.secret),
    });
    assert.ifError(verified.error);
    assert.ok(verified.data.access_token, "Successful TOTP verification must return an AAL2 session");

    const assurance = await userClient.auth.mfa.getAuthenticatorAssuranceLevel(verified.data.access_token);
    assert.ifError(assurance.error);
    assert.equal(assurance.data.currentLevel, "aal2");

    const edgeWithoutRole = await invokeEdge(verified.data.access_token);
    assert.equal(edgeWithoutRole.status, 403);
    assert.equal(edgeWithoutRole.body.error, "recovery_officer_required");

    const assignment = await db.query(
      `insert into credo_private.recovery_officer_assignments
        (user_id, role, status)
       values ($1, 'recovery_officer', 'active')
       returning id`,
      [userId],
    );
    assignmentId = assignment.rows[0].id;

    const allowed = await authorizeRecoveryOfficer({
      authorization: `Bearer ${verified.data.access_token}`,
      ...adapters,
    });
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.principal.userId, userId);
    assert.equal(allowed.principal.assuranceLevel, "aal2");

    const edgeAllowed = await invokeEdge(verified.data.access_token);
    assert.equal(edgeAllowed.status, 200);
    assert.deepEqual(edgeAllowed.body, { authorized: true, role: "recovery_officer", assuranceLevel: "aal2" });

    const privileges = await db.query(`
      select
        has_table_privilege('anon', 'credo_private.recovery_officer_assignments', 'select') as anon_can_read,
        has_table_privilege('authenticated', 'credo_private.recovery_officer_assignments', 'select') as authenticated_can_read,
        has_table_privilege('service_role', 'credo_private.recovery_officer_assignments', 'select') as service_role_can_read,
        has_function_privilege('anon', 'public.credo_is_active_recovery_officer(uuid)', 'execute') as anon_can_check,
        has_function_privilege('authenticated', 'public.credo_is_active_recovery_officer(uuid)', 'execute') as authenticated_can_check,
        has_function_privilege('service_role', 'public.credo_is_active_recovery_officer(uuid)', 'execute') as service_role_can_check
    `);
    assert.deepEqual(privileges.rows[0], {
      anon_can_read: false,
      authenticated_can_read: false,
      service_role_can_read: true,
      anon_can_check: false,
      authenticated_can_check: false,
      service_role_can_check: true,
    });

    await db.query(
      "update credo_private.recovery_officer_assignments set status = 'revoked', revoked_at = now() where id = $1",
      [assignmentId],
    );
    const revoked = await authorizeRecoveryOfficer({
      authorization: `Bearer ${verified.data.access_token}`,
      ...adapters,
    });
    assert.equal(revoked.allowed, false);
    assert.equal(revoked.code, "recovery_officer_required");

    const edgeRevoked = await invokeEdge(verified.data.access_token);
    assert.equal(edgeRevoked.status, 403);
    assert.equal(edgeRevoked.body.error, "recovery_officer_required");
  } finally {
    if (assignmentId) {
      await db.query("delete from credo_private.recovery_officer_assignments where id = $1", [assignmentId]);
    }
    if (userId) await admin.auth.admin.deleteUser(userId);
    await db.end();
  }
});

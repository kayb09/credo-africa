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
const INTAKE_URL = process.env.RECOVERY_CASE_INTAKE_URL;
const STATUS_URL = process.env.RECOVERY_CASE_STATUS_URL;
const QUEUE_URL = process.env.RECOVERY_OFFICER_QUEUE_URL;

for (const [name, value] of Object.entries({
  SUPABASE_URL, SUPABASE_KEY, SERVICE_ROLE_KEY, DB_URL, FUNCTION_URL, INTAKE_URL, STATUS_URL, QUEUE_URL,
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
async function invokeQueue(accessToken, body) {
  const response = await fetch(QUEUE_URL, {
    method: "POST",
    headers: { Authorization: "Bearer " + accessToken, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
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
  let reviewerUserId;
  let assignmentId;
  let caseId;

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

    const queuedCase = await db.query(
      `insert into credo_private.recovery_cases
        (claimant_user_id, idempotency_key, request_category, previous_business_name,
         general_trading_area, business_category, profile_use_period, historic_phone_status)
       values ($1, $2, 'no_match', 'Queue Test', 'Diepkloof', 'retail', '2026', 'lost')
       returning id`,
      [userId, randomUUID()],
    );
    caseId = queuedCase.rows[0].id;
    const queueWithoutRole = await invokeQueue(verified.data.access_token, { limit: 10 });
    assert.equal(queueWithoutRole.status, 403);
    assert.equal(queueWithoutRole.body.error, "recovery_officer_required");

    const assignment = await db.query(
      `insert into credo_private.recovery_officer_assignments
        (user_id, role, status)
       values ($1, 'recovery_officer', 'active')
       returning id`,
      [userId],
    );
    assignmentId = assignment.rows[0].id;

    const queueAllowed = await invokeQueue(verified.data.access_token, { limit: 10 });
    assert.equal(queueAllowed.status, 200);
    assert.equal(queueAllowed.body.items.length, 1);
    assert.equal(queueAllowed.body.items[0].case_reference, caseId);
    assert.equal(queueAllowed.body.items[0].previous_business_name, "Queue Test");
    assert.equal(Object.hasOwn(queueAllowed.body.items[0], "claimant_user_id"), false);
    assert.equal(Object.hasOwn(queueAllowed.body.items[0], "candidate_owner_id"), false);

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
    const queueRevoked = await invokeQueue(verified.data.access_token, { limit: 10 });
    assert.equal(queueRevoked.status, 403);
    assert.equal(queueRevoked.body.error, "recovery_officer_required");
  } finally {
    if (assignmentId) {
      await db.query("delete from credo_private.recovery_officer_assignments where id = $1", [assignmentId]);
    }
    if (caseId) {
      await db.query("delete from credo_private.recovery_audit_events where case_id = $1", [caseId]);
      await db.query("delete from credo_private.recovery_cases where id = $1", [caseId]);
    }
    if (userId) await admin.auth.admin.deleteUser(userId);
    if (reviewerUserId) await admin.auth.admin.deleteUser(reviewerUserId);
    await db.end();
  }
});


test("private recovery case schema enforces isolation, minimal evidence metadata, idempotency and appeal eligibility", async () => {
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const email = `credo-recovery-case-${randomUUID()}@example.test`;
  let userId;
  let reviewerUserId;
  let caseId;
  let appealId;

  try {
    const created = await admin.auth.admin.createUser({ email, email_confirm: true });
    assert.ifError(created.error);
    userId = created.data.user.id;
    const reviewer = await admin.auth.admin.createUser({ email: 'credo-recovery-reviewer-' + randomUUID() + '@example.test', email_confirm: true });
    assert.ifError(reviewer.error);
    reviewerUserId = reviewer.data.user.id;

    const access = await db.query(`
      select
        has_table_privilege('anon', 'credo_private.recovery_cases', 'select') as anon_case_read,
        has_table_privilege('authenticated', 'credo_private.recovery_cases', 'select') as user_case_read,
        has_table_privilege('anon', 'credo_private.recovery_evidence_items', 'select') as anon_evidence_read,
        has_table_privilege('authenticated', 'credo_private.recovery_evidence_items', 'select') as user_evidence_read,
        has_table_privilege('anon', 'credo_private.recovery_audit_events', 'select') as anon_audit_read,
        has_table_privilege('authenticated', 'credo_private.recovery_audit_events', 'select') as user_audit_read,
        has_table_privilege('service_role', 'credo_private.recovery_cases', 'insert') as service_case_insert,
        has_table_privilege('service_role', 'credo_private.recovery_evidence_items', 'insert') as service_evidence_insert,
        has_table_privilege('service_role', 'credo_private.recovery_audit_events', 'insert') as service_audit_insert
    `);
    assert.deepEqual(access.rows[0], {
      anon_case_read: false,
      user_case_read: false,
      anon_evidence_read: false,
      user_evidence_read: false,
      anon_audit_read: false,
      user_audit_read: false,
      service_case_insert: true,
      service_evidence_insert: true,
      service_audit_insert: true,
    });

    const rls = await db.query(`
      select
        (select relrowsecurity from pg_class where oid='credo_private.recovery_cases'::regclass) as cases_rls,
        (select relrowsecurity from pg_class where oid='credo_private.recovery_evidence_items'::regclass) as evidence_rls,
        (select relrowsecurity from pg_class where oid='credo_private.recovery_audit_events'::regclass) as audit_rls
    `);
    assert.deepEqual(rls.rows[0], { cases_rls: true, evidence_rls: true, audit_rls: true });

    const inserted = await db.query(`
      insert into credo_private.recovery_cases
        (claimant_user_id, idempotency_key, request_category, previous_business_name,
         general_trading_area, business_category, profile_use_period, historic_phone_status)
      values ($1, $2, 'no_match', 'Old Trading Name', 'Diepkloof', 'retail',
              'Around 2024', 'lost')
      returning id
    `, [userId, randomUUID()]);
    caseId = inserted.rows[0].id;

    await db.query(`
      insert into credo_private.recovery_evidence_items
        (case_id, evidence_class, source_category, verification_method, outcome, independence_group, created_by)
      values ($1, 'B', 'supplier', 'Independently contacted using a known business channel', 'pending', 'supplier-network-1', $2)
    `, [caseId, userId]);

    await db.query(`
      insert into credo_private.recovery_audit_events
        (case_id, actor_user_id, actor_role, event_type, reason_code)
      values ($1, $2, 'claimant', 'request_created', 'no_match_intake')
    `, [caseId, userId]);

    await assert.rejects(
      db.query(`
        insert into credo_private.recovery_cases
          (claimant_user_id, idempotency_key, request_category, previous_business_name,
           general_trading_area, business_category, profile_use_period, historic_phone_status)
        values ($1, $2, 'no_match', 'Second Profile', 'Diepkloof', 'retail',
                'Around 2024', 'lost')
      `, [userId, randomUUID()]),
      (error) => error.code === "23505",
      "a claimant cannot open a second active recovery case",
    );

    await assert.rejects(
      db.query(`
        update credo_private.recovery_cases
        set status='rejected', decision_by=$2, decision_at=now(),
            decision_reason_code='insufficient_evidence',
            rejected_at=now(), appeal_deadline=now() + interval '30 days'
        where id=$1
      `, [caseId, userId]),
      (error) => error.code === "23514",
      "the claimant cannot be recorded as their own decision-maker",
    );

    await db.query(`
      update credo_private.recovery_cases
      set status='rejected', decision_by=$2, decision_at=now(),
          decision_reason_code='insufficient_evidence',
          rejected_at=now(), appeal_deadline=now() + interval '30 days'
      where id=$1
    `, [caseId, reviewerUserId]);

    const appeal = await db.query(`
      insert into credo_private.recovery_cases
        (case_kind, claimant_user_id, parent_case_id, idempotency_key, request_category,
         previous_business_name, general_trading_area, business_category, profile_use_period,
         historic_phone_status)
      values ('appeal', $1, $2, $3, 'no_match', 'Old Trading Name', 'Diepkloof',
              'retail', 'Around 2024', 'lost')
      returning id
    `, [userId, caseId, randomUUID()]);
    appealId = appeal.rows[0].id;

    await assert.rejects(
      db.query(`
        insert into credo_private.recovery_cases
          (case_kind, claimant_user_id, parent_case_id, idempotency_key, request_category,
           previous_business_name, general_trading_area, business_category, profile_use_period,
           historic_phone_status)
        values ('appeal', $1, $2, $3, 'no_match', 'Old Trading Name', 'Diepkloof',
                'retail', 'Around 2024', 'lost')
      `, [reviewerUserId, caseId, randomUUID()]),
      (error) => error.code === "23514",
      "an appeal claimant must match the rejected parent claimant",
    );

    await assert.rejects(
      db.query(`
        insert into credo_private.recovery_cases
          (case_kind, claimant_user_id, parent_case_id, idempotency_key, request_category,
           previous_business_name, general_trading_area, business_category, profile_use_period,
           historic_phone_status)
        values ('appeal', $1, $2, $3, 'no_match', 'Old Trading Name', 'Diepkloof',
                'retail', 'Around 2024', 'lost')
      `, [userId, caseId, randomUUID()]),
      (error) => error.code === "23505",
      "only one appeal may be opened against a rejected case",
    );

    const privateRows = await db.query(
      "select count(*)::int as count from credo_private.recovery_cases where id=$1 and claimant_user_id=$2",
      [caseId, userId],
    );
    assert.equal(privateRows.rows[0].count, 1);
  } finally {
    if (caseId) {
      await db.query("delete from credo_private.recovery_audit_events where case_id = $1", [caseId]);
      await db.query("delete from credo_private.recovery_evidence_items where case_id = $1", [caseId]);
      await db.query("delete from credo_private.recovery_cases where parent_case_id = $1", [caseId]);
      await db.query("delete from credo_private.recovery_cases where id = $1", [caseId]);
    }
    if (appealId) {
      await db.query("delete from credo_private.recovery_cases where id = $1", [appealId]);
    }
    if (userId) await admin.auth.admin.deleteUser(userId);
    if (reviewerUserId) await admin.auth.admin.deleteUser(reviewerUserId);
    await db.end();
  }
});


test("claimant recovery intake and status endpoints enforce authentication, idempotency and claimant-only visibility", async () => {
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const email = `credo-intake-${randomUUID()}@example.test`;
  const password = `Credo-Intake-${randomUUID()}!Aa1`;
  const otherEmail = `credo-intake-other-${randomUUID()}@example.test`;
  const otherPassword = `Credo-Other-${randomUUID()}!Aa1`;
  let userId;
  let otherUserId;
  let caseId;

  async function call(url, token, body) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        apikey: SUPABASE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  try {
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(created.error);
    userId = created.data.user.id;
    const other = await admin.auth.admin.createUser({
      email: otherEmail,
      password: otherPassword,
      email_confirm: true,
    });
    assert.ifError(other.error);
    otherUserId = other.data.user.id;

    const claimant = createPublicClient();
    const login = await claimant.auth.signInWithPassword({ email, password });
    assert.ifError(login.error);
    const token = login.data.session.access_token;
    const payload = {
      idempotency_key: randomUUID(),
      claimant_user_id: otherUserId,
      request_category: "no_match",
      previous_business_name: "Old Trading Name",
      general_trading_area: "Diepkloof",
      business_category: "retail",
      profile_use_period: "Around 2024",
      historic_phone_status: "lost",
      claimant_explanation: "I used Credo previously and lost access to my old phone.",
    };

    const unauthenticated = await call(INTAKE_URL, null, payload);
    assert.equal(unauthenticated.status, 401);

    const invalid = await call(INTAKE_URL, token, { ...payload, claimant_user_id: userId, previous_business_name: "" });
    assert.equal(invalid.status, 400);

    const first = await call(INTAKE_URL, token, payload);
    assert.equal(first.status, 202);
    assert.equal(first.body.status, "received");
    assert.deepEqual(Object.keys(first.body).sort(), ["case_reference", "status"]);
    assert.ok(first.body.case_reference);
    caseId = first.body.case_reference;

    const replay = await call(INTAKE_URL, token, payload);
    assert.equal(replay.status, 202);
    assert.equal(replay.body.case_reference, caseId);

    const secondKeySameOpenCase = await call(INTAKE_URL, token, { ...payload, idempotency_key: randomUUID() });
    assert.equal(secondKeySameOpenCase.status, 202);
    assert.equal(secondKeySameOpenCase.body.case_reference, caseId);

    const status = await call(STATUS_URL, token, { case_reference: caseId });
    assert.equal(status.status, 200);
    assert.deepEqual(status.body, { case_reference: caseId, status: "received" });

    const otherClient = createPublicClient();
    const otherLogin = await otherClient.auth.signInWithPassword({ email: otherEmail, password: otherPassword });
    assert.ifError(otherLogin.error);
    const crossAccount = await call(STATUS_URL, otherLogin.data.session.access_token, { case_reference: caseId });
    assert.equal(crossAccount.status, 404);
    assert.deepEqual(crossAccount.body, { error: "case_not_found" });

    const rows = await db.query(
      "select count(*)::int as count from credo_private.recovery_cases where claimant_user_id=$1 and case_kind='recovery'",
      [userId],
    );
    assert.equal(rows.rows[0].count, 1);
    const audit = await db.query(
      "select count(*)::int as count from credo_private.recovery_audit_events where case_id=$1 and event_type='request_created'",
      [caseId],
    );
    assert.equal(audit.rows[0].count, 1);
  } finally {
    if (caseId) {
      await db.query("delete from credo_private.recovery_audit_events where case_id=$1", [caseId]);
      await db.query("delete from credo_private.recovery_cases where id=$1", [caseId]);
    }
    if (userId) await admin.auth.admin.deleteUser(userId);
    if (otherUserId) await admin.auth.admin.deleteUser(otherUserId);
    await db.end();
  }
});

test("Recovery Officer case detail requires MFA and active role and returns only review-safe intake and evidence metadata", async () => {
  const detailUrl = process.env.RECOVERY_OFFICER_DETAIL_URL;
  assert.ok(detailUrl, "RECOVERY_OFFICER_DETAIL_URL must point to disposable local Supabase");
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const email = `credo-detail-${randomUUID()}@example.test`;
  const password = `Credo-Detail-${randomUUID()}!Aa1`;
  let userId;
  let caseId;
  let evidenceId;
  let assignmentId;
  let accessToken;

  async function invokeDetail(token, caseReference) {
    const response = await fetch(detailUrl, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        apikey: SUPABASE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ case_reference: caseReference }),
    });
    return { status: response.status, body: await response.json() };
  }

  try {
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(created.error);
    userId = created.data.user.id;
    const claimant = createPublicClient();
    const login = await claimant.auth.signInWithPassword({ email, password });
    assert.ifError(login.error);
    const aal1Token = login.data.session.access_token;

    const inserted = await db.query(`
      insert into credo_private.recovery_cases
        (claimant_user_id, idempotency_key, request_category, previous_business_name,
         general_trading_area, business_category, profile_use_period, historic_phone_status,
         claimant_explanation)
      values ($1, $2, 'no_match', 'Detail Test Business', 'Diepkloof', 'retail',
              '2025', 'lost', 'I lost access to my previous number.')
      returning id
    `, [userId, randomUUID()]);
    caseId = inserted.rows[0].id;

    const noMfa = await invokeDetail(aal1Token, caseId);
    assert.equal(noMfa.status, 403);
    assert.equal(noMfa.body.error, "mfa_required");

    const enrolled = await claimant.auth.mfa.enroll({ factorType: "totp", friendlyName: "Credo detail test" });
    assert.ifError(enrolled.error);
    const challenge = await claimant.auth.mfa.challenge({ factorId: enrolled.data.id });
    assert.ifError(challenge.error);
    const verified = await claimant.auth.mfa.verify({
      factorId: enrolled.data.id,
      challengeId: challenge.data.id,
      code: totp(enrolled.data.totp.secret),
    });
    assert.ifError(verified.error);
    accessToken = verified.data.access_token;

    const noRole = await invokeDetail(accessToken, caseId);
    assert.equal(noRole.status, 403);
    assert.equal(noRole.body.error, "recovery_officer_required");

    const assignment = await db.query(`
      insert into credo_private.recovery_officer_assignments (user_id, role, status)
      values ($1, 'recovery_officer', 'active') returning id
    `, [userId]);
    assignmentId = assignment.rows[0].id;

    const evidence = await db.query(`
      insert into credo_private.recovery_evidence_items
        (case_id, evidence_class, source_category, verification_method, outcome,
         independence_group, limitation_note, created_by)
      values ($1, 'B', 'supplier', 'Contacted supplier using independently sourced contact details',
              'pending', 'supplier-group-1', 'Awaiting confirmation', $2)
      returning id
    `, [caseId, userId]);
    evidenceId = evidence.rows[0].id;

    const allowed = await invokeDetail(accessToken, caseId);
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.case.case_reference, caseId);
    assert.equal(allowed.body.case.claimant_explanation, "I lost access to my previous number.");
    assert.equal(allowed.body.case.evidence.length, 1);
    assert.equal(allowed.body.case.evidence[0].evidence_class, "B");
    assert.equal(allowed.body.case.evidence[0].source_category, "supplier");
    for (const forbidden of ["claimant_user_id", "candidate_owner_id", "decision_by", "decision_reason_code", "assigned_officer_user_id", "internal_notes", "audit_events"]) {
      assert.equal(Object.hasOwn(allowed.body.case, forbidden), false, `case detail must not expose ${forbidden}`);
    }
    assert.equal(Object.hasOwn(allowed.body.case.evidence[0], "created_by"), false);
    assert.equal(Object.hasOwn(allowed.body.case.evidence[0], "target_owner_id"), false);

    const missing = await invokeDetail(accessToken, randomUUID());
    assert.equal(missing.status, 404);
    assert.deepEqual(missing.body, { error: "case_not_found" });

    await db.query("update credo_private.recovery_officer_assignments set status='revoked', revoked_at=now() where id=$1", [assignmentId]);
    const revoked = await invokeDetail(accessToken, caseId);
    assert.equal(revoked.status, 403);
    assert.equal(revoked.body.error, "recovery_officer_required");
  } finally {
    if (assignmentId) await db.query("delete from credo_private.recovery_officer_assignments where id=$1", [assignmentId]);
    if (caseId) {
      await db.query("delete from credo_private.recovery_audit_events where case_id=$1", [caseId]);
      await db.query("delete from credo_private.recovery_evidence_items where case_id=$1", [caseId]);
      await db.query("delete from credo_private.recovery_cases where id=$1", [caseId]);
    }
    if (userId) await admin.auth.admin.deleteUser(userId);
    await db.end();
  }
});

test("Recovery Officer evidence capture and private notes enforce evidence classes, MFA, active role and self-review protection", async () => {
  const evidenceUrl = process.env.RECOVERY_OFFICER_EVIDENCE_URL;
  const notesUrl = process.env.RECOVERY_OFFICER_NOTES_URL;
  assert.ok(evidenceUrl, "RECOVERY_OFFICER_EVIDENCE_URL must point to disposable local Supabase");
  assert.ok(notesUrl, "RECOVERY_OFFICER_NOTES_URL must point to disposable local Supabase");
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const officerEmail = `credo-evidence-officer-${randomUUID()}@example.test`;
  const claimantEmail = `credo-evidence-claimant-${randomUUID()}@example.test`;
  const password = `Credo-Evidence-${randomUUID()}!Aa1`;
  let officerId;
  let claimantId;
  let caseId;
  let selfCaseId;
  let assignmentId;

  async function invoke(url, token, body) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        apikey: SUPABASE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  try {
    const officer = await admin.auth.admin.createUser({ email: officerEmail, password, email_confirm: true });
    assert.ifError(officer.error);
    officerId = officer.data.user.id;
    const claimant = await admin.auth.admin.createUser({ email: claimantEmail, password, email_confirm: true });
    assert.ifError(claimant.error);
    claimantId = claimant.data.user.id;

    const officerClient = createPublicClient();
    const login = await officerClient.auth.signInWithPassword({ email: officerEmail, password });
    assert.ifError(login.error);
    const aal1Token = login.data.session.access_token;

    const createdCase = await db.query(`
      insert into credo_private.recovery_cases
        (claimant_user_id, idempotency_key, request_category, previous_business_name,
         general_trading_area, business_category, profile_use_period, historic_phone_status)
      values ($1, $2, 'phone_lost', 'Evidence Test Business', 'Diepkloof', 'retail', '2025', 'lost')
      returning id
    `, [claimantId, randomUUID()]);
    caseId = createdCase.rows[0].id;
    const selfCase = await db.query(`
      insert into credo_private.recovery_cases
        (claimant_user_id, idempotency_key, request_category, previous_business_name,
         general_trading_area, business_category, profile_use_period, historic_phone_status)
      values ($1, $2, 'no_match', 'Officer Own Case', 'Diepkloof', 'retail', '2025', 'unknown')
      returning id
    `, [officerId, randomUUID()]);
    selfCaseId = selfCase.rows[0].id;

    const baseEvidence = {
      case_reference: caseId,
      evidence_class: "B",
      source_category: "supplier",
      source_identity_label: "Independent supplier contact A",
      source_relationship_category: "supplier",
      contact_origin: "independently_sourced",
      relationship_predates_request: true,
      verification_method: "Contacted using independently sourced supplier business contact details",
      verified_at: new Date().toISOString(),
      outcome: "supports",
      independence_group: "supplier-network-A",
      limitation_note: "Confirmation is limited to ongoing supplier relationship",
    };

    const noMfa = await invoke(evidenceUrl, aal1Token, baseEvidence);
    assert.equal(noMfa.status, 403);
    assert.equal(noMfa.body.error, "mfa_required");

    const enrolled = await officerClient.auth.mfa.enroll({ factorType: "totp", friendlyName: "Credo evidence test" });
    assert.ifError(enrolled.error);
    const challenge = await officerClient.auth.mfa.challenge({ factorId: enrolled.data.id });
    assert.ifError(challenge.error);
    const verified = await officerClient.auth.mfa.verify({
      factorId: enrolled.data.id,
      challengeId: challenge.data.id,
      code: totp(enrolled.data.totp.secret),
    });
    assert.ifError(verified.error);
    const token = verified.data.access_token;

    const noRole = await invoke(evidenceUrl, token, baseEvidence);
    assert.equal(noRole.status, 403);
    assert.equal(noRole.body.error, "recovery_officer_required");

    const assignment = await db.query(`
      insert into credo_private.recovery_officer_assignments (user_id, role, status)
      values ($1, 'recovery_officer', 'active') returning id
    `, [officerId]);
    assignmentId = assignment.rows[0].id;

    const invalidClass = await invoke(evidenceUrl, token, {
      ...baseEvidence,
      contact_origin: "historical_record",
    });
    assert.equal(invalidClass.status, 400);
    assert.equal(invalidClass.body.error, "invalid_evidence");

    const recorded = await invoke(evidenceUrl, token, baseEvidence);
    assert.equal(recorded.status, 201);
    assert.ok(recorded.body.evidence_reference);

    const audit = await db.query(`
      select count(*)::int as count
      from credo_private.recovery_audit_events
      where case_id=$1 and actor_user_id=$2 and event_type='evidence_recorded'
    `, [caseId, officerId]);
    assert.equal(audit.rows[0].count, 1);

    const selfEvidence = await invoke(evidenceUrl, token, { ...baseEvidence, case_reference: selfCaseId });
    assert.equal(selfEvidence.status, 403);
    assert.equal(selfEvidence.body.error, "self_review_blocked");

    const note = await invoke(notesUrl, token, {
      action: "add",
      case_reference: caseId,
      note_text: "Supplier confirmation received; independent relationship predates the recovery request.",
    });
    assert.equal(note.status, 201);
    assert.ok(note.body.note_reference);

    const listed = await invoke(notesUrl, token, { action: "list", case_reference: caseId });
    assert.equal(listed.status, 200);
    assert.equal(listed.body.notes.length, 1);
    assert.equal(listed.body.notes[0].note_text, "Supplier confirmation received; independent relationship predates the recovery request.");

    const selfNote = await invoke(notesUrl, token, {
      action: "add", case_reference: selfCaseId, note_text: "Self review should be blocked.",
    });
    assert.equal(selfNote.status, 403);
    assert.equal(selfNote.body.error, "self_review_blocked");

    const detail = await invoke(process.env.RECOVERY_OFFICER_DETAIL_URL, token, { case_reference: caseId });
    assert.equal(detail.status, 200);
    assert.equal(Object.hasOwn(detail.body.case, "internal_notes"), false);

    await db.query("update credo_private.recovery_officer_assignments set status='revoked', revoked_at=now() where id=$1", [assignmentId]);
    const revokedNotes = await invoke(notesUrl, token, { action: "list", case_reference: caseId });
    assert.equal(revokedNotes.status, 403);
    assert.equal(revokedNotes.body.error, "recovery_officer_required");
  } finally {
    if (assignmentId) await db.query("delete from credo_private.recovery_officer_assignments where id=$1", [assignmentId]);
    for (const id of [caseId, selfCaseId]) {
      if (id) {
        await db.query("delete from credo_private.recovery_audit_events where case_id=$1", [id]);
        await db.query("delete from credo_private.recovery_evidence_items where case_id=$1", [id]);
        await db.query("delete from credo_private.recovery_officer_notes where case_id=$1", [id]);
        await db.query("delete from credo_private.recovery_cases where id=$1", [id]);
      }
    }
    if (officerId) await admin.auth.admin.deleteUser(officerId);
    if (claimantId) await admin.auth.admin.deleteUser(claimantId);
    await db.end();
  }
});

test("Recovery Officer decisions enforce the evidence matrix, attestations, audit trail and no-link approval boundary", async () => {
  const decisionUrl = process.env.RECOVERY_OFFICER_DECISION_URL;
  assert.ok(decisionUrl, "RECOVERY_OFFICER_DECISION_URL must point to disposable local Supabase");
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const officerEmail = `credo-decision-officer-${randomUUID()}@example.test`;
  const claimantEmail = `credo-decision-claimant-${randomUUID()}@example.test`;
  const rejectionClaimantEmail = `credo-decision-rejection-claimant-${randomUUID()}@example.test`;
  const password = `Credo-Decision-${randomUUID()}!Aa1`;
  let officerId;
  let claimantId;
  let rejectionClaimantId;
  let assignmentId;
  const caseIds = [];

  async function invokeDecision(token, body) {
    const response = await fetch(decisionUrl, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  const attestations = {
    no_conflicts: true,
    no_multiple_claimants: true,
    no_fraud_signal: true,
    legal_authority_clear: true,
    sources_independently_verified: true,
  };
  async function makeCase(category, phoneStatus, name, ownerId = claimantId) {
    const result = await db.query(`
      insert into credo_private.recovery_cases
        (claimant_user_id, idempotency_key, request_category, previous_business_name,
         general_trading_area, business_category, profile_use_period, historic_phone_status)
      values ($1, $2, $3, $4, 'Diepkloof', 'retail', '2025-2026', $5)
      returning id
    `, [ownerId, randomUUID(), category, name, phoneStatus]);
    caseIds.push(result.rows[0].id);
    return result.rows[0].id;
  }
  async function addB(caseId, group, predates, sourceLabel) {
    await db.query(`
      insert into credo_private.recovery_evidence_items
        (case_id, evidence_class, source_category, verification_method, verified_at,
         outcome, independence_group, created_by, source_identity_label,
         source_relationship_category, contact_origin, relationship_predates_request)
      values ($1, 'B', 'supplier', 'Independently sourced business contact verified directly',
              now(), 'supports', $2, $3, $4, 'supplier', 'independently_sourced', $5)
    `, [caseId, group, officerId, sourceLabel, predates]);
  }

  try {
    const officer = await admin.auth.admin.createUser({ email: officerEmail, password, email_confirm: true });
    assert.ifError(officer.error);
    officerId = officer.data.user.id;
    const claimant = await admin.auth.admin.createUser({ email: claimantEmail, password, email_confirm: true });
    assert.ifError(claimant.error);
    claimantId = claimant.data.user.id;
    const rejectionClaimant = await admin.auth.admin.createUser({ email: rejectionClaimantEmail, password, email_confirm: true });
    assert.ifError(rejectionClaimant.error);
    rejectionClaimantId = rejectionClaimant.data.user.id;
    const officerClient = createPublicClient();
    const login = await officerClient.auth.signInWithPassword({ email: officerEmail, password });
    assert.ifError(login.error);
    const aal1 = await invokeDecision(login.data.session.access_token, {
      case_reference: randomUUID(), decision: "approved", reason_code: "evidence_standard_met", ...attestations,
    });
    assert.equal(aal1.status, 403);
    assert.equal(aal1.body.error, "mfa_required");

    const enrolled = await officerClient.auth.mfa.enroll({ factorType: "totp", friendlyName: "Credo decision test" });
    assert.ifError(enrolled.error);
    const challenge = await officerClient.auth.mfa.challenge({ factorId: enrolled.data.id });
    assert.ifError(challenge.error);
    const verified = await officerClient.auth.mfa.verify({
      factorId: enrolled.data.id, challengeId: challenge.data.id, code: totp(enrolled.data.totp.secret),
    });
    assert.ifError(verified.error);
    const token = verified.data.access_token;

    const approvalCase = await makeCase("phone_changed", "changed", "Decision Approval Test");
    let rejectionCase;
    let selfCase;

    const noRole = await invokeDecision(token, {
      case_reference: approvalCase, decision: "approved", reason_code: "evidence_standard_met", ...attestations,
    });
    assert.equal(noRole.status, 403);
    assert.equal(noRole.body.error, "recovery_officer_required");

    const assignment = await db.query(`
      insert into credo_private.recovery_officer_assignments (user_id, role, status)
      values ($1, 'recovery_officer', 'active') returning id
    `, [officerId]);
    assignmentId = assignment.rows[0].id;

    await addB(approvalCase, "independent-supplier-A", true, "Supplier A");
    await addB(approvalCase, "independent-association-B", false, "Supplier A");
    const duplicateIdentity = await invokeDecision(token, {
      case_reference: approvalCase, decision: "approved", reason_code: "evidence_standard_met", ...attestations,
    });
    assert.equal(duplicateIdentity.status, 409);
    assert.equal(duplicateIdentity.body.error, "evidence_standard_not_met");
    const insufficient = await invokeDecision(token, {
      case_reference: approvalCase, decision: "approved", reason_code: "evidence_standard_met", ...attestations,
    });
    assert.equal(insufficient.status, 409);
    assert.equal(insufficient.body.error, "evidence_standard_not_met");

    await addB(approvalCase, "independent-association-B", false, "Association B");
    const incompleteAttestation = await invokeDecision(token, {
      case_reference: approvalCase, decision: "approved", reason_code: "evidence_standard_met",
      ...attestations, no_conflicts: false,
    });
    assert.equal(incompleteAttestation.status, 409);
    assert.equal(incompleteAttestation.body.error, "approval_attestations_incomplete");

    const approved = await invokeDecision(token, {
      case_reference: approvalCase, decision: "approved", reason_code: "evidence_standard_met", ...attestations,
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.status, "approved");
    assert.equal(approved.body.owner_linked, false);
    assert.equal(Object.hasOwn(approved.body, "candidate_owner_id"), false);

    const decisionRows = await db.query(`
      select decision, supporting_b_sources, has_predating_b_source
      from credo_private.recovery_decision_assessments where case_id=$1
    `, [approvalCase]);
    assert.equal(decisionRows.rows.length, 1);
    assert.equal(decisionRows.rows[0].decision, "approved");
    assert.equal(decisionRows.rows[0].supporting_b_sources, 2);
    assert.equal(decisionRows.rows[0].has_predating_b_source, true);

    rejectionCase = await makeCase("phone_lost", "lost", "Decision Rejection Test", rejectionClaimantId);
    selfCase = await makeCase("phone_changed", "changed", "Officer Own Recovery Case", officerId);

    const auditRows = await db.query(`
      select count(*)::int as count from credo_private.recovery_audit_events
      where case_id=$1 and event_type='decision_recorded' and actor_user_id=$2
    `, [approvalCase, officerId]);
    assert.equal(auditRows.rows[0].count, 1);

    const rejected = await invokeDecision(token, {
      case_reference: rejectionCase, decision: "rejected",
      reason_code: "insufficient_evidence",
      no_conflicts: true, no_multiple_claimants: true, no_fraud_signal: true,
      legal_authority_clear: true, sources_independently_verified: true,
    });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.status, "rejected");
    const rejectionClock = await db.query(`
      select status, rejected_at, appeal_deadline,
             abs(extract(epoch from (appeal_deadline - rejected_at)) - 2592000) < 1 as thirty_days
      from credo_private.recovery_cases where id=$1
    `, [rejectionCase]);
    assert.equal(rejectionClock.rows[0].status, "rejected");
    assert.equal(rejectionClock.rows[0].thirty_days, true);

    const selfDecision = await invokeDecision(token, {
      case_reference: selfCase, decision: "rejected", reason_code: "insufficient_evidence",
      no_conflicts: true, no_multiple_claimants: true, no_fraud_signal: true,
      legal_authority_clear: true, sources_independently_verified: true,
    });
    assert.equal(selfDecision.status, 403);
    assert.equal(selfDecision.body.error, "self_review_blocked");

    await db.query("update credo_private.recovery_officer_assignments set status='revoked', revoked_at=now() where id=$1", [assignmentId]);
    const revoked = await invokeDecision(token, {
      case_reference: selfCase, decision: "rejected", reason_code: "insufficient_evidence",
      no_conflicts: true, no_multiple_claimants: true, no_fraud_signal: true,
      legal_authority_clear: true, sources_independently_verified: true,
    });
    assert.equal(revoked.status, 403);
    assert.equal(revoked.body.error, "recovery_officer_required");
  } finally {
    if (assignmentId) await db.query("delete from credo_private.recovery_officer_assignments where id=$1", [assignmentId]);
    for (const id of caseIds) {
      await db.query("delete from credo_private.recovery_audit_events where case_id=$1", [id]);
      await db.query("delete from credo_private.recovery_decision_assessments where case_id=$1", [id]);
      await db.query("delete from credo_private.recovery_evidence_items where case_id=$1", [id]);
      await db.query("delete from credo_private.recovery_officer_notes where case_id=$1", [id]);
      await db.query("delete from credo_private.recovery_cases where id=$1", [id]);
    }
    if (officerId) await admin.auth.admin.deleteUser(officerId);
    if (claimantId) await admin.auth.admin.deleteUser(claimantId);
    if (rejectionClaimantId) await admin.auth.admin.deleteUser(rejectionClaimantId);
    await db.end();
  }
});

test("Recovery Officer owner linking is atomic, approved-only, idempotent and preserves owner/business IDs", async () => {
  const linkUrl = process.env.RECOVERY_OFFICER_LINK_URL;
  assert.ok(linkUrl, "RECOVERY_OFFICER_LINK_URL must point to disposable local Supabase");
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const password = `Credo-Link-${randomUUID()}!Aa1`;
  const emails = Array.from({ length: 6 }, (_, i) => `credo-link-${i}-${randomUUID()}@example.test`);
  const userIds = [];
  const caseIds = [];
  const ownerIds = [];
  let assignmentId;
  let officerToken;
  let aal1Token;
  const businessIds = [];

  async function createUser(email) {
    const result = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(result.error);
    userIds.push(result.data.user.id);
    return result.data.user.id;
  }
  async function makeCase(claimantId, reviewerId, status = "approved") {
    const result = await db.query(`
      insert into credo_private.recovery_cases
        (claimant_user_id, idempotency_key, request_category, previous_business_name,
         general_trading_area, business_category, profile_use_period, historic_phone_status,
         status, decision_by, decision_at, decision_reason_code)
      values ($1, $2, 'phone_lost', 'Owner Link Test', 'Diepkloof', 'retail', '2025-2026', 'lost',
              $3, $4, case when $3='approved' then now() else null end,
              case when $3='approved' then 'evidence_standard_met' else null end)
      returning id
    `, [claimantId, randomUUID(), status, status === "approved" ? reviewerId : null]);
    caseIds.push(result.rows[0].id);
    if (status === "approved") {
      await db.query(`
        insert into credo_private.recovery_decision_assessments
          (case_id, officer_user_id, decision, reason_code, no_conflicts,
           no_multiple_claimants, no_fraud_signal, legal_authority_clear,
           sources_independently_verified)
        values ($1, $2, 'approved', 'evidence_standard_met', true, true, true, true, true)
      `, [result.rows[0].id, reviewerId]);
    }
    return result.rows[0].id;
  }
  async function makeOwner(authUserId = null) {
    const result = await db.query("insert into public.owners(auth_user_id) values ($1) returning id", [authUserId]);
    ownerIds.push(result.rows[0].id);
    return result.rows[0].id;
  }
  async function invokeLink(token, caseId, ownerId) {
    const response = await fetch(linkUrl, {
      method: "POST",
      headers: { Authorization: "Bearer " + token, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ case_reference: caseId, candidate_owner_reference: ownerId }),
    });
    return { status: response.status, body: await response.json() };
  }

  try {
    const officerId = await createUser(emails[0]);
    const claimantId = await createUser(emails[1]);
    const linkedElsewhereId = await createUser(emails[2]);
    const secondClaimantId = await createUser(emails[3]);
    const reviewerId = await createUser(emails[4]);
    const missingAssessmentClaimantId = await createUser(emails[5]);

    const officerClient = createPublicClient();
    const login = await officerClient.auth.signInWithPassword({ email: emails[0], password });
    assert.ifError(login.error);
    aal1Token = login.data.session.access_token;

    const successCase = await makeCase(claimantId, reviewerId);
    const notApprovedCase = await makeCase(secondClaimantId, reviewerId, "requested");
    const claimantAlreadyLinkedCase = await makeCase(linkedElsewhereId, reviewerId);
    const selfCase = await makeCase(officerId, reviewerId);
    const missingAssessmentCase = await makeCase(missingAssessmentClaimantId, reviewerId);
    await db.query("delete from credo_private.recovery_decision_assessments where case_id=$1", [missingAssessmentCase]);

    const candidateOwner = await makeOwner();
    const alreadyLinkedOwner = await makeOwner(linkedElsewhereId);
    const secondCandidateOwner = await makeOwner();
    const missingAssessmentOwner = await makeOwner();

    const businessesBefore = await db.query(`
      insert into public.businesses(owner_id, business_name)
      values ($1, 'Existing business one'), ($1, 'Existing business two')
      returning id, owner_id, business_name
    `, [candidateOwner]);
    businessIds.push(...businessesBefore.rows.map((row) => row.id));

    const noMfa = await invokeLink(aal1Token, successCase, candidateOwner);
    assert.equal(noMfa.status, 403);
    assert.equal(noMfa.body.error, "mfa_required");

    const enrolled = await officerClient.auth.mfa.enroll({ factorType: "totp", friendlyName: "Credo owner link test" });
    assert.ifError(enrolled.error);
    const challenge = await officerClient.auth.mfa.challenge({ factorId: enrolled.data.id });
    assert.ifError(challenge.error);
    const verified = await officerClient.auth.mfa.verify({
      factorId: enrolled.data.id, challengeId: challenge.data.id, code: totp(enrolled.data.totp.secret),
    });
    assert.ifError(verified.error);
    officerToken = verified.data.access_token;

    const noRole = await invokeLink(officerToken, successCase, candidateOwner);
    assert.equal(noRole.status, 403);
    assert.equal(noRole.body.error, "recovery_officer_required");

    const assignment = await db.query(`
      insert into credo_private.recovery_officer_assignments (user_id, role, status)
      values ($1, 'recovery_officer', 'active') returning id
    `, [officerId]);
    assignmentId = assignment.rows[0].id;

    const unknownOwner = await invokeLink(officerToken, successCase, randomUUID());
    assert.equal(unknownOwner.status, 404);
    assert.equal(unknownOwner.body.error, "recovery_target_not_found");

    const missingAssessment = await invokeLink(officerToken, missingAssessmentCase, missingAssessmentOwner);
    assert.equal(missingAssessment.status, 409);
    assert.equal(missingAssessment.body.error, "case_approval_assessment_missing");

    const notApproved = await invokeLink(officerToken, notApprovedCase, secondCandidateOwner);
    assert.equal(notApproved.status, 409);
    assert.equal(notApproved.body.error, "case_not_approved");

    const linked = await invokeLink(officerToken, successCase, candidateOwner);
    assert.equal(linked.status, 200);
    assert.equal(linked.body.status, "linked");
    assert.equal(linked.body.owner_linked, true);
    assert.equal(linked.body.replayed, false);

    const ownerState = await db.query("select id, auth_user_id from public.owners where id=$1", [candidateOwner]);
    assert.equal(ownerState.rows[0].id, candidateOwner);
    assert.equal(ownerState.rows[0].auth_user_id, claimantId);
    const caseState = await db.query("select status, candidate_owner_id from credo_private.recovery_cases where id=$1", [successCase]);
    assert.equal(caseState.rows[0].status, "linked");
    assert.equal(caseState.rows[0].candidate_owner_id, candidateOwner);

    const businessesAfter = await db.query("select id, owner_id, business_name from public.businesses where owner_id=$1 order by id", [candidateOwner]);
    assert.deepEqual(businessesAfter.rows.map((row) => row.id).sort(), businessIds.sort());
    assert.ok(businessesAfter.rows.every((row) => row.owner_id === candidateOwner));

    const audit = await db.query(`
      select count(*)::int as count, bool_or(target_owner_id = $3) as target_owner_matches
      from credo_private.recovery_audit_events
      where case_id=$1 and event_type='owner_linked' and actor_user_id=$2
    `, [successCase, officerId, candidateOwner]);
    assert.equal(audit.rows[0].count, 1);
    assert.equal(audit.rows[0].target_owner_matches, true);

    const replay = await invokeLink(officerToken, successCase, candidateOwner);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.replayed, true);
    const replayAudit = await db.query(`
      select count(*)::int as count from credo_private.recovery_audit_events
      where case_id=$1 and event_type='owner_linked'
    `, [successCase]);
    assert.equal(replayAudit.rows[0].count, 1);

    const ownerAlreadyLinked = await invokeLink(officerToken, claimantAlreadyLinkedCase, alreadyLinkedOwner);
    assert.equal(ownerAlreadyLinked.status, 409);
    assert.equal(ownerAlreadyLinked.body.error, "owner_link_conflict");

    const claimantAlreadyLinked = await invokeLink(officerToken, claimantAlreadyLinkedCase, secondCandidateOwner);
    assert.equal(claimantAlreadyLinked.status, 409);
    assert.equal(claimantAlreadyLinked.body.error, "owner_link_conflict");

    const selfReview = await invokeLink(officerToken, selfCase, secondCandidateOwner);
    assert.equal(selfReview.status, 403);
    assert.equal(selfReview.body.error, "self_review_blocked");

    await db.query("update credo_private.recovery_officer_assignments set status='revoked', revoked_at=now() where id=$1", [assignmentId]);
    const revoked = await invokeLink(officerToken, successCase, candidateOwner);
    assert.equal(revoked.status, 403);
    assert.equal(revoked.body.error, "recovery_officer_required");
  } finally {
    if (assignmentId) await db.query("delete from credo_private.recovery_officer_assignments where id=$1", [assignmentId]);
    for (const id of caseIds) {
      await db.query("delete from credo_private.recovery_audit_events where case_id=$1", [id]);
      await db.query("delete from credo_private.recovery_decision_assessments where case_id=$1", [id]);
      await db.query("delete from credo_private.recovery_evidence_items where case_id=$1", [id]);
      await db.query("delete from credo_private.recovery_officer_notes where case_id=$1", [id]);
      await db.query("delete from credo_private.recovery_cases where id=$1", [id]);
    }
    if (businessIds.length) await db.query("delete from public.businesses where id = any($1::uuid[])", [businessIds]);
    if (ownerIds.length) await db.query("delete from public.owners where id = any($1::uuid[])", [ownerIds]);
    for (const id of userIds) await admin.auth.admin.deleteUser(id);
    await db.end();
  }
});

test("Claimant appeals are authenticated, claimant-scoped, deadline-bound and idempotent", async () => {
  const appealUrl = process.env.RECOVERY_CASE_APPEAL_URL;
  assert.ok(appealUrl, "RECOVERY_CASE_APPEAL_URL must point to disposable local Supabase");
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const password = `Credo-Appeal-${randomUUID()}!Aa1`;
  const emails = Array.from({ length: 4 }, (_, i) => `credo-appeal-${i}-${randomUUID()}@example.test`);
  const userIds = [];
  const parentIds = [];
  const appealIds = [];
  let claimantToken;
  let otherToken;

  async function createUser(email) {
    const result = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(result.error);
    userIds.push(result.data.user.id);
    return result.data.user.id;
  }
  async function makeParent(claimantId, reviewerId, state) {
    const rejected = state === "rejected" || state === "rejected_expired";
    const expiredRejection = state === "rejected_expired";
    const parentStatus = rejected ? "rejected" : state;
    const result = await db.query(`
      insert into credo_private.recovery_cases
        (claimant_user_id, idempotency_key, request_category, previous_business_name,
         general_trading_area, business_category, profile_use_period, historic_phone_status,
         status, decision_by, decision_at, decision_reason_code, rejected_at, appeal_deadline)
      values ($1, $2, 'phone_lost', 'Appeal Test Business', 'Diepkloof', 'retail', '2025-2026', 'lost',
        $3,
        case when $3='rejected' then $4::uuid else null::uuid end,
        case when $3='rejected' then now() else null end,
        case when $3='rejected' then 'insufficient_evidence' else null end,
        case when $5 then now()-interval '40 days' when $3='rejected' then now() else null end,
        case when $5 then now()-interval '10 days' when $3='rejected' then now()+interval '30 days' else null end)
      returning id
    `, [claimantId, randomUUID(), parentStatus, reviewerId, expiredRejection]);
    parentIds.push(result.rows[0].id);
    return result.rows[0].id;
  }
  async function invoke(token, body) {
    const response = await fetch(appealUrl, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: "Bearer " + token } : {}),
        apikey: SUPABASE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  try {
    const claimantId = await createUser(emails[0]);
    const otherId = await createUser(emails[1]);
    const activeClaimantId = await createUser(emails[2]);
    const expiredClaimantId = await createUser(emails[3]);
    const reviewerId = await createUser(`credo-appeal-reviewer-${randomUUID()}@example.test`);

    const claimantClient = createPublicClient();
    const claimantLogin = await claimantClient.auth.signInWithPassword({ email: emails[0], password });
    assert.ifError(claimantLogin.error);
    claimantToken = claimantLogin.data.session.access_token;
    const otherClient = createPublicClient();
    const otherLogin = await otherClient.auth.signInWithPassword({ email: emails[1], password });
    assert.ifError(otherLogin.error);
    otherToken = otherLogin.data.session.access_token;
    const activeClient = createPublicClient();
    const activeLogin = await activeClient.auth.signInWithPassword({ email: emails[2], password });
    assert.ifError(activeLogin.error);
    const activeToken = activeLogin.data.session.access_token;
    const expiredClient = createPublicClient();
    const expiredLogin = await expiredClient.auth.signInWithPassword({ email: emails[3], password });
    assert.ifError(expiredLogin.error);
    const expiredToken = expiredLogin.data.session.access_token;

    const rejectedParent = await makeParent(claimantId, reviewerId, "rejected");
    const secondRejectedParent = await makeParent(claimantId, reviewerId, "rejected");
    const thirdRejectedParent = await makeParent(claimantId, reviewerId, "rejected");
    const activeParent = await makeParent(activeClaimantId, reviewerId, "requested");
    const expiredParent = await makeParent(expiredClaimantId, reviewerId, "rejected_expired");

    const unauthenticated = await invoke(null, {
      parent_case_reference: rejectedParent, idempotency_key: randomUUID(), claimant_explanation: "Please reconsider the evidence.",
    });
    assert.equal(unauthenticated.status, 401);

    const invalid = await invoke(claimantToken, {
      parent_case_reference: rejectedParent, idempotency_key: "not-a-uuid", claimant_explanation: "Please reconsider the evidence.",
    });
    assert.equal(invalid.status, 400);

    const invalidToken = await invoke("invalid-synthetic-token", {
      parent_case_reference: rejectedParent, idempotency_key: randomUUID(), claimant_explanation: "Please reconsider the evidence.",
    });
    assert.equal(invalidToken.status, 401);

    const key = randomUUID();
    const submitted = await invoke(claimantToken, {
      parent_case_reference: rejectedParent,
      idempotency_key: key,
      claimant_explanation: "I can provide a further independent supplier confirmation that was not available during the first review.",
    });
    assert.equal(submitted.status, 202);
    assert.equal(submitted.body.status, "received");
    assert.equal(submitted.body.reused, false);
    assert.ok(submitted.body.case_reference);
    assert.equal(Object.hasOwn(submitted.body, "candidate_owner_id"), false);
    appealIds.push(submitted.body.case_reference);

    const replay = await invoke(claimantToken, {
      parent_case_reference: rejectedParent,
      idempotency_key: key,
      claimant_explanation: "I can provide a further independent supplier confirmation that was not available during the first review.",
    });
    assert.equal(replay.status, 202);
    assert.equal(replay.body.case_reference, submitted.body.case_reference);
    assert.equal(replay.body.reused, true);

    const parentReuse = await invoke(claimantToken, {
      parent_case_reference: rejectedParent,
      idempotency_key: randomUUID(),
      claimant_explanation: "A different explanation must not create a second appeal.",
    });
    assert.equal(parentReuse.status, 202);
    assert.equal(parentReuse.body.case_reference, submitted.body.case_reference);
    assert.equal(parentReuse.body.reused, true);

    const keyConflict = await invoke(claimantToken, {
      parent_case_reference: secondRejectedParent,
      idempotency_key: key,
      claimant_explanation: "This key already belongs to another parent case.",
    });
    assert.equal(keyConflict.status, 409);
    assert.equal(keyConflict.body.error, "idempotency_conflict");

    // Same claimant/key against different parents must serialize cleanly.
    // Exactly one request creates an appeal; the other receives a conflict,
    // never an unclassified unique-index failure.
    const concurrentKey = randomUUID();
    const concurrentResults = await Promise.all([
      invoke(claimantToken, {
        parent_case_reference: secondRejectedParent,
        idempotency_key: concurrentKey,
        claimant_explanation: "Concurrent appeal request for the second parent.",
      }),
      invoke(claimantToken, {
        parent_case_reference: thirdRejectedParent,
        idempotency_key: concurrentKey,
        claimant_explanation: "Concurrent appeal request for the third parent.",
      }),
    ]);
    assert.deepEqual(concurrentResults.map((result) => result.status).sort(), [202, 409]);
    const concurrentSuccess = concurrentResults.find((result) => result.status === 202);
    const concurrentConflict = concurrentResults.find((result) => result.status === 409);
    assert.equal(concurrentSuccess.body.status, "received");
    assert.equal(concurrentConflict.body.error, "idempotency_conflict");
    appealIds.push(concurrentSuccess.body.case_reference);

    const crossClaimant = await invoke(otherToken, {
      parent_case_reference: rejectedParent,
      idempotency_key: randomUUID(),
      claimant_explanation: "This is not my case.",
    });
    assert.equal(crossClaimant.status, 404);
    assert.equal(crossClaimant.body.error, "case_not_found");

    const notRejected = await invoke(activeToken, {
      parent_case_reference: activeParent,
      idempotency_key: randomUUID(),
      claimant_explanation: "Please review this case.",
    });
    assert.equal(notRejected.status, 409);
    assert.equal(notRejected.body.error, "appeal_not_eligible");

    const expired = await invoke(expiredToken, {
      parent_case_reference: expiredParent,
      idempotency_key: randomUUID(),
      claimant_explanation: "Please reopen this old case.",
    });
    assert.equal(expired.status, 409);
    assert.equal(expired.body.error, "appeal_not_eligible");

    const appealRow = await db.query(`
      select case_kind, parent_case_id, claimant_user_id, status, candidate_owner_id
      from credo_private.recovery_cases where id=$1
    `, [submitted.body.case_reference]);
    assert.equal(appealRow.rows[0].case_kind, "appeal");
    assert.equal(appealRow.rows[0].parent_case_id, rejectedParent);
    assert.equal(appealRow.rows[0].claimant_user_id, claimantId);
    assert.equal(appealRow.rows[0].status, "requested");
    assert.equal(appealRow.rows[0].candidate_owner_id, null);

    const audit = await db.query(`
      select count(*)::int as count from credo_private.recovery_audit_events
      where case_id=$1 and actor_user_id=$2 and event_type='appeal_created'
    `, [submitted.body.case_reference, claimantId]);
    assert.equal(audit.rows[0].count, 1);

    const statusResponse = await fetch(process.env.RECOVERY_CASE_STATUS_URL, {
      method: "POST",
      headers: { Authorization: "Bearer " + claimantToken, apikey: SUPABASE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ case_reference: submitted.body.case_reference }),
    });
    const statusBody = await statusResponse.json();
    assert.equal(statusResponse.status, 200);
    assert.equal(statusBody.status, "received");
  } finally {
    for (const id of appealIds) {
      await db.query("delete from credo_private.recovery_audit_events where case_id=$1", [id]);
      await db.query("delete from credo_private.recovery_cases where id=$1", [id]);
    }
    for (const id of parentIds) {
      await db.query("delete from credo_private.recovery_audit_events where case_id=$1", [id]);
      await db.query("delete from credo_private.recovery_cases where id=$1", [id]);
    }
    for (const id of userIds) await admin.auth.admin.deleteUser(id);
    await db.end();
  }
});

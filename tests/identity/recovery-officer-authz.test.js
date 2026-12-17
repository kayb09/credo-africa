"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { authorizeRecoveryOfficer } = require("../../recovery-officer-authz.js");

function adapters(overrides = {}) {
  const calls = [];
  return {
    calls,
    authorization: "Bearer synthetic-token",
    verifyAccessToken: async (token) => {
      calls.push(["verify", token]);
      return { id: "auth-user-123" };
    },
    getAssurance: async (token) => {
      calls.push(["assurance", token]);
      return { currentLevel: "aal2", nextLevel: "aal2" };
    },
    findActiveOfficer: async (userId) => {
      calls.push(["role", userId]);
      return { active: true, role: "recovery_officer" };
    },
    ...overrides,
  };
}

test("allows only verified identity with aal2 and active server-side officer assignment", async () => {
  const input = adapters();
  const result = await authorizeRecoveryOfficer(input);
  assert.deepEqual(result, {
    allowed: true,
    principal: {
      userId: "auth-user-123",
      role: "recovery_officer",
      assuranceLevel: "aal2",
    },
  });
  assert.deepEqual(input.calls, [
    ["verify", "synthetic-token"],
    ["assurance", "synthetic-token"],
    ["role", "auth-user-123"],
  ]);
});

test("denies missing or malformed bearer credentials before any lookup", async () => {
  const input = adapters({ authorization: "Basic not-a-bearer" });
  const result = await authorizeRecoveryOfficer(input);
  assert.deepEqual(result, { allowed: false, status: 401, code: "authentication_required" });
  assert.deepEqual(input.calls, []);
});

test("denies invalid tokens and never checks a role for an unverified identity", async () => {
  const input = adapters({
    verifyAccessToken: async () => { throw new Error("invalid token"); },
  });
  const result = await authorizeRecoveryOfficer(input);
  assert.equal(result.code, "invalid_session");
  assert.equal(input.calls.length, 0);
});

test("denies merchant sessions without aal2 before role lookup", async () => {
  const input = adapters({ getAssurance: async () => ({ currentLevel: "aal1" }) });
  const result = await authorizeRecoveryOfficer(input);
  assert.deepEqual(result, { allowed: false, status: 403, code: "mfa_required" });
  assert.deepEqual(input.calls, [["verify", "synthetic-token"]]);
});

test("denies a revoked officer even when the session remains valid and aal2", async () => {
  const input = adapters({ findActiveOfficer: async () => ({ active: false, role: "recovery_officer" }) });
  const result = await authorizeRecoveryOfficer(input);
  assert.deepEqual(result, { allowed: false, status: 403, code: "recovery_officer_required" });
});

test("denies ordinary merchant identity without a recovery role", async () => {
  const input = adapters({ findActiveOfficer: async () => null });
  const result = await authorizeRecoveryOfficer(input);
  assert.equal(result.code, "recovery_officer_required");
});

test("fails closed when MFA assurance cannot be verified", async () => {
  const input = adapters({ getAssurance: async () => { throw new Error("auth unavailable"); } });
  const result = await authorizeRecoveryOfficer(input);
  assert.deepEqual(result, { allowed: false, status: 503, code: "assurance_unavailable" });
});

test("fails closed when role storage is unavailable", async () => {
  const input = adapters({ findActiveOfficer: async () => { throw new Error("database unavailable"); } });
  const result = await authorizeRecoveryOfficer(input);
  assert.deepEqual(result, { allowed: false, status: 503, code: "role_verification_unavailable" });
});

test("ignores caller-supplied identity and authorizes only the verified Auth user id", async () => {
  const input = adapters({
    authorization: "Bearer synthetic-token",
    claimedUserId: "attacker-controlled-user",
  });
  const result = await authorizeRecoveryOfficer(input);
  assert.equal(result.principal.userId, "auth-user-123");
  assert.deepEqual(input.calls.at(-1), ["role", "auth-user-123"]);
});

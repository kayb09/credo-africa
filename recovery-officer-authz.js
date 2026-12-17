"use strict";

/**
 * Framework-neutral authorization gate for the Recovery Officer Edge Function.
 *
 * Production adapters must:
 * - verifyAccessToken(token) with Supabase Auth (never decode JWT locally);
 * - getAssurance(token) from the authenticated Supabase session;
 * - findActiveOfficer(userId) against the private role-assignment store.
 *
 * This module deliberately has no Supabase credentials, network calls, or
 * browser dependencies. It is a testable policy boundary, not a deployable
 * Edge Function by itself.
 */
async function authorizeRecoveryOfficer({
  authorization,
  verifyAccessToken,
  getAssurance,
  findActiveOfficer,
}) {
  const deny = (status, code) => ({ allowed: false, status, code });

  if (typeof authorization !== "string" || !/^Bearer\s+\S+$/i.test(authorization)) {
    return deny(401, "authentication_required");
  }

  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token || typeof verifyAccessToken !== "function") {
    return deny(401, "invalid_session");
  }

  let identity;
  try {
    identity = await verifyAccessToken(token);
  } catch {
    return deny(401, "invalid_session");
  }
  if (!identity || typeof identity.id !== "string" || !identity.id.trim()) {
    return deny(401, "invalid_session");
  }

  let assurance;
  try {
    assurance = await getAssurance(token);
  } catch {
    return deny(503, "assurance_unavailable");
  }
  if (!assurance || assurance.currentLevel !== "aal2") {
    return deny(403, "mfa_required");
  }

  if (typeof findActiveOfficer !== "function") {
    return deny(503, "role_verification_unavailable");
  }

  let assignment;
  try {
    assignment = await findActiveOfficer(identity.id);
  } catch {
    return deny(503, "role_verification_unavailable");
  }

  if (!assignment || assignment.active !== true || assignment.role !== "recovery_officer") {
    return deny(403, "recovery_officer_required");
  }

  return {
    allowed: true,
    principal: {
      userId: identity.id,
      role: "recovery_officer",
      assuranceLevel: "aal2",
    },
  };
}

module.exports = { authorizeRecoveryOfficer };

"use strict";

/**
 * Server-only Supabase adapters for recovery-officer-authz.js.
 * Never instantiate with a service-role key in a browser or merchant client.
 * Each request gets fresh clients; role status is queried on every authorization.
 */
function createRecoveryOfficerSupabaseAdapters({
  createClient,
  supabaseUrl,
  publishableKey,
  serviceRoleKey,
}) {
  if (typeof createClient !== "function" || !supabaseUrl || !publishableKey || !serviceRoleKey) {
    throw new TypeError("Supabase server adapter configuration is incomplete");
  }

  function requestClient(token) {
    return createClient(supabaseUrl, publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: { Authorization: `Bearer ${token}` },
      },
    });
  }

  const roleClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return {
    async verifyAccessToken(token) {
      const { data, error } = await requestClient(token).auth.getUser(token);
      if (error || !data?.user?.id) throw new Error("Supabase Auth token verification failed");
      return { id: data.user.id };
    },

    async getAssurance(token) {
      const { data, error } = await requestClient(token).auth.mfa.getAuthenticatorAssuranceLevel(token);
      if (error) throw new Error("Supabase Auth assurance lookup failed");
      return { currentLevel: data?.currentLevel ?? null };
    },

    async findActiveOfficer(userId) {
      const { data, error } = await roleClient.rpc("credo_is_active_recovery_officer", {
        p_user_id: userId,
      });
      if (error) throw new Error("Recovery Officer role lookup failed");
      return data === true
        ? { active: true, role: "recovery_officer" }
        : null;
    },
  };
}

module.exports = { createRecoveryOfficerSupabaseAdapters };

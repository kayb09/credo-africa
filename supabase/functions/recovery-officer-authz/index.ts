import { createClient } from "npm:@supabase/supabase-js@2.120.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function requiredEnv(...names: string[]): string {
  for (const name of names) {
    const value = Deno.env.get(name);
    if (value) return value;
  }
  throw new Error("Recovery Officer function environment is incomplete");
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });

  const match = (request.headers.get("Authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!match) return json(401, { error: "authentication_required" });
  const token = match[1];

  try {
    const supabaseUrl = requiredEnv("SUPABASE_URL");
    const publishableKey = requiredEnv("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY");
    const serviceRoleKey = requiredEnv("SUPABASE_SERVICE_ROLE_KEY", "SERVICE_ROLE_KEY");

    const userClient = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });

    // Verify with Auth; never authorize from decoded JWT claims alone.
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData.user?.id) return json(401, { error: "invalid_session" });

    const { data: assuranceData, error: assuranceError } =
      await userClient.auth.mfa.getAuthenticatorAssuranceLevel(token);
    if (assuranceError) return json(503, { error: "assurance_unavailable" });
    if (assuranceData.currentLevel !== "aal2") return json(403, { error: "mfa_required" });

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data: isOfficer, error: roleError } = await adminClient.rpc(
      "credo_is_active_recovery_officer",
      { p_user_id: userData.user.id },
    );
    if (roleError) {
      console.error("Recovery Officer role lookup failed", roleError.message);
      return json(503, { error: "role_verification_unavailable" });
    }
    if (isOfficer !== true) return json(403, { error: "recovery_officer_required" });

    // Authorization only: no case review, role assignment, or owner linking.
    return json(200, { authorized: true, role: "recovery_officer", assuranceLevel: "aal2" });
  } catch (error) {
    console.error("Recovery Officer authorization configuration error", error);
    return json(503, { error: "authorization_unavailable" });
  }
});

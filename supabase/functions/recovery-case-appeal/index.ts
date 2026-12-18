import { createClient } from "npm:@supabase/supabase-js@2.120.1";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
function json(status: number, body: Record<string, unknown>): Response { return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } }); }
function env(...names: string[]): string { for (const name of names) { const value = Deno.env.get(name); if (value) return value; } throw new Error("Recovery appeal environment is incomplete"); }
function isUuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const match = (request.headers.get("Authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!match) return json(401, { error: "authentication_required" });
  try {
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return json(400, { error: "invalid_request" }); }
    const explanation = typeof body?.claimant_explanation === "string" ? body.claimant_explanation.trim() : "";
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        !isUuid(body.parent_case_reference) || !isUuid(body.idempotency_key) ||
        explanation.length < 1 || explanation.length > 1000) return json(400, { error: "invalid_request" });

    const supabaseUrl = env("SUPABASE_URL");
    const publishableKey = env("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY");
    const serviceRoleKey = env("SUPABASE_SERVICE_ROLE_KEY", "SERVICE_ROLE_KEY");
    const userClient = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { headers: { Authorization: `Bearer ${match[1]}` } } });
    const { data: userData, error: userError } = await userClient.auth.getUser(match[1]);
    if (userError || !userData.user?.id) return json(401, { error: "invalid_session" });
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data, error } = await admin.rpc("credo_create_recovery_appeal", {
      p_claimant_user_id: userData.user.id,
      p_parent_case_id: body.parent_case_reference,
      p_idempotency_key: body.idempotency_key,
      p_claimant_explanation: explanation,
    });
    if (error) {
      if (error.message.includes("appeal_not_found")) return json(404, { error: "case_not_found" });
      if (error.message.includes("appeal_not_eligible")) return json(409, { error: "appeal_not_eligible" });
      if (error.message.includes("idempotency_key_conflict")) return json(409, { error: "idempotency_conflict" });
      if (error.message.includes("invalid_appeal")) return json(400, { error: "invalid_request" });
      console.error("Recovery appeal RPC failed", error.message);
      return json(503, { error: "appeal_unavailable" });
    }
    const result = Array.isArray(data) ? data[0] : null;
    if (!result?.case_id) return json(503, { error: "appeal_unavailable" });
    return json(202, { case_reference: result.case_id, status: "received", reused: result.reused === true });
  } catch (error) { console.error("Recovery appeal configuration error", error); return json(503, { error: "appeal_unavailable" }); }
});

import { createClient } from "npm:@supabase/supabase-js@2.120.1";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
function json(status: number, body: Record<string, unknown>): Response { return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } }); }
function env(...names: string[]): string { for (const name of names) { const value = Deno.env.get(name); if (value) return value; } throw new Error("Recovery case detail environment is incomplete"); }
function isUuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const match = (request.headers.get("Authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!match) return json(401, { error: "authentication_required" });
  try {
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return json(400, { error: "invalid_request" }); }
    if (!body || typeof body !== "object" || Array.isArray(body) || !isUuid(body.case_reference)) return json(400, { error: "invalid_request" });
    const supabaseUrl = env("SUPABASE_URL");
    const publishableKey = env("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY");
    const serviceRoleKey = env("SUPABASE_SERVICE_ROLE_KEY", "SERVICE_ROLE_KEY");
    const userClient = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { headers: { Authorization: `Bearer ${match[1]}` } } });
    const { data: userData, error: userError } = await userClient.auth.getUser(match[1]);
    if (userError || !userData.user?.id) return json(401, { error: "invalid_session" });
    const { data: assuranceData, error: assuranceError } = await userClient.auth.mfa.getAuthenticatorAssuranceLevel(match[1]);
    if (assuranceError) return json(503, { error: "assurance_unavailable" });
    if (assuranceData.currentLevel !== "aal2") return json(403, { error: "mfa_required" });
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data: isOfficer, error: roleError } = await admin.rpc("credo_is_active_recovery_officer", { p_user_id: userData.user.id });
    if (roleError) { console.error("Recovery Officer role lookup failed", roleError.message); return json(503, { error: "role_verification_unavailable" }); }
    if (isOfficer !== true) return json(403, { error: "recovery_officer_required" });
    const { data, error } = await admin.rpc("credo_get_recovery_case_detail", { p_case_id: body.case_reference });
    if (error) { console.error("Recovery case detail RPC failed", error.message); return json(503, { error: "case_detail_unavailable" }); }
    if (!data) return json(404, { error: "case_not_found" });
    return json(200, { case: data });
  } catch (error) { console.error("Recovery case detail configuration error", error); return json(503, { error: "case_detail_unavailable" }); }
});

import { createClient } from "npm:@supabase/supabase-js@2.120.1";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
function json(status: number, body: Record<string, unknown>): Response { return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } }); }
function env(...names: string[]): string { for (const name of names) { const value = Deno.env.get(name); if (value) return value; } throw new Error("Recovery notes environment is incomplete"); }
function isUuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const match = (request.headers.get("Authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!match) return json(401, { error: "authentication_required" });
  try {
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return json(400, { error: "invalid_request" }); }
    if (!body || typeof body !== "object" || Array.isArray(body) || !isUuid(body.case_reference) ||
        !["add", "list"].includes(String(body.action)) ||
        (body.action === "add" && (typeof body.note_text !== "string" || body.note_text.trim().length < 1 || body.note_text.length > 2000))) {
      return json(400, { error: "invalid_request" });
    }
    const supabaseUrl = env("SUPABASE_URL");
    const publishableKey = env("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY");
    const serviceRoleKey = env("SUPABASE_SERVICE_ROLE_KEY", "SERVICE_ROLE_KEY");
    const userClient = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { headers: { Authorization: `Bearer ${match[1]}` } } });
    const { data: userData, error: userError } = await userClient.auth.getUser(match[1]);
    if (userError || !userData.user?.id) return json(401, { error: "invalid_session" });
    const { data: assurance, error: assuranceError } = await userClient.auth.mfa.getAuthenticatorAssuranceLevel(match[1]);
    if (assuranceError) return json(503, { error: "assurance_unavailable" });
    if (assurance.currentLevel !== "aal2") return json(403, { error: "mfa_required" });
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data: active, error: roleError } = await admin.rpc("credo_is_active_recovery_officer", { p_user_id: userData.user.id });
    if (roleError) return json(503, { error: "role_verification_unavailable" });
    if (active !== true) return json(403, { error: "recovery_officer_required" });
    if (body.action === "add") {
      const { data, error } = await admin.rpc("credo_add_recovery_officer_note", {
        p_officer_user_id: userData.user.id, p_case_id: body.case_reference, p_note_text: body.note_text.trim(),
      });
      if (error) {
        if (error.message.includes("case_not_found")) return json(404, { error: "case_not_found" });
        if (error.message.includes("self_review_blocked")) return json(403, { error: "self_review_blocked" });
        if (error.message.includes("recovery_officer_required")) return json(403, { error: "recovery_officer_required" });
        if (error.message.includes("invalid_note") || error.message.includes("case_not_open_for_review")) return json(409, { error: "note_not_accepted" });
        console.error("Recovery note RPC failed", error.message);
        return json(503, { error: "notes_unavailable" });
      }
      return json(201, { note_reference: data });
    }
    const { data, error } = await admin.rpc("credo_list_recovery_officer_notes", {
      p_officer_user_id: userData.user.id, p_case_id: body.case_reference,
    });
    if (error) {
      if (error.message.includes("self_review_blocked")) return json(403, { error: "self_review_blocked" });
      if (error.message.includes("recovery_officer_required")) return json(403, { error: "recovery_officer_required" });
      console.error("Recovery note list RPC failed", error.message);
      return json(503, { error: "notes_unavailable" });
    }
    return json(200, { notes: Array.isArray(data) ? data.map((item: Record<string, unknown>) => ({
      note_reference: item.note_reference, note_text: item.note_text, recorded_at: item.recorded_at,
    })) : [] });
  } catch (error) { console.error("Recovery notes configuration error", error); return json(503, { error: "notes_unavailable" }); }
});

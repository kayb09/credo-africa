import { createClient } from "npm:@supabase/supabase-js@2.120.1";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
function json(status: number, body: Record<string, unknown>): Response { return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } }); }
function env(...names: string[]): string { for (const name of names) { const value = Deno.env.get(name); if (value) return value; } throw new Error("Recovery decision environment is incomplete"); }
function isUuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const match = (request.headers.get("Authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!match) return json(401, { error: "authentication_required" });
  try {
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return json(400, { error: "invalid_request" }); }
    const boolFields = ["no_conflicts", "no_multiple_claimants", "no_fraud_signal", "legal_authority_clear", "sources_independently_verified"];
    if (!body || typeof body !== "object" || Array.isArray(body) || !isUuid(body.case_reference) ||
        !["approved", "rejected", "escalated"].includes(String(body.decision)) ||
        typeof body.reason_code !== "string" || body.reason_code.length > 80 ||
        boolFields.some((field) => typeof body[field] !== "boolean")) return json(400, { error: "invalid_request" });
    const allowedReasons: Record<string, string[]> = {
      approved: ["evidence_standard_met"],
      rejected: ["insufficient_evidence", "conflicting_evidence", "unreliable_evidence"],
      escalated: ["verification_pending", "governance_hold", "high_risk"],
    };
    if (!allowedReasons[String(body.decision)]?.includes(String(body.reason_code))) return json(400, { error: "invalid_decision_reason" });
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
    const { data, error } = await admin.rpc("credo_record_recovery_decision", {
      p_officer_user_id: userData.user.id, p_case_id: body.case_reference,
      p_decision: body.decision, p_reason_code: body.reason_code,
      p_no_conflicts: body.no_conflicts, p_no_multiple_claimants: body.no_multiple_claimants,
      p_no_fraud_signal: body.no_fraud_signal, p_legal_authority_clear: body.legal_authority_clear,
      p_sources_independently_verified: body.sources_independently_verified,
    });
    if (error) {
      if (error.message.includes("case_not_found")) return json(404, { error: "case_not_found" });
      if (error.message.includes("self_review_blocked")) return json(403, { error: "self_review_blocked" });
      if (error.message.includes("recovery_officer_required")) return json(403, { error: "recovery_officer_required" });
      if (error.message.includes("evidence_standard_not_met")) return json(409, { error: "evidence_standard_not_met" });
      if (error.message.includes("evidence_conflict_or_unresolved")) return json(409, { error: "evidence_conflict_or_unresolved" });
      if (error.message.includes("approval_attestations_incomplete")) return json(409, { error: "approval_attestations_incomplete" });
      if (error.message.includes("case_phone_status_mismatch")) return json(409, { error: "case_phone_status_mismatch" });
      if (error.message.includes("case_not_decidable") || error.message.includes("invalid_decision") || error.message.includes("invalid_decision_reason") || error.message.includes("appeal_decision_requires_separate_review")) return json(409, { error: "decision_not_accepted" });
      console.error("Recovery decision RPC failed", error.message);
      return json(503, { error: "decision_unavailable" });
    }
    return json(200, data as Record<string, unknown>);
  } catch (error) { console.error("Recovery decision configuration error", error); return json(503, { error: "decision_unavailable" }); }
});

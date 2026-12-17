import { createClient } from "npm:@supabase/supabase-js@2.120.1";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
function json(status: number, body: Record<string, unknown>): Response { return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } }); }
function env(...names: string[]): string { for (const name of names) { const value = Deno.env.get(name); if (value) return value; } throw new Error("Recovery evidence environment is incomplete"); }
function isUuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const match = (request.headers.get("Authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!match) return json(401, { error: "authentication_required" });
  try {
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return json(400, { error: "invalid_request" }); }
    const validText = (value: unknown, max: number): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= max;
    if (!body || typeof body !== "object" || Array.isArray(body) || !isUuid(body.case_reference) ||
        !["A", "B", "C", "D", "E"].includes(String(body.evidence_class)) ||
        !["previously_verified_channel", "supplier", "market_association", "institution", "historical_consistency", "prior_relationship", "phone_otp"].includes(String(body.source_category)) ||
        !validText(body.source_identity_label, 160) ||
        !["previously_verified_channel", "supplier", "market_association", "institution", "historical_consistency", "prior_relationship", "current_phone_control"].includes(String(body.source_relationship_category)) ||
        !["previously_verified", "independently_sourced", "historical_record", "direct_prior_relationship", "current_phone_control"].includes(String(body.contact_origin)) ||
        typeof body.relationship_predates_request !== "boolean" ||
        !validText(body.verification_method, 300) ||
        !["supports", "contradicts", "inconclusive", "pending"].includes(String(body.outcome)) ||
        (body.independence_group !== undefined && body.independence_group !== null && (typeof body.independence_group !== "string" || body.independence_group.length > 160)) ||
        (body.limitation_note !== undefined && body.limitation_note !== null && (typeof body.limitation_note !== "string" || body.limitation_note.length > 500)) ||
        (body.verified_at !== undefined && body.verified_at !== null && (typeof body.verified_at !== "string" || Number.isNaN(Date.parse(body.verified_at))))) {
      return json(400, { error: "invalid_evidence" });
    }
    const mappingValid =
      (body.evidence_class === "A" && body.source_category === "previously_verified_channel" && body.source_relationship_category === "previously_verified_channel" && body.contact_origin === "previously_verified") ||
      (body.evidence_class === "B" && ["supplier", "market_association", "institution"].includes(String(body.source_category)) && body.source_relationship_category === body.source_category && body.contact_origin === "independently_sourced" && validText(body.independence_group, 160)) ||
      (body.evidence_class === "C" && body.source_category === "historical_consistency" && body.source_relationship_category === "historical_consistency" && body.contact_origin === "historical_record") ||
      (body.evidence_class === "D" && body.source_category === "prior_relationship" && body.source_relationship_category === "prior_relationship" && body.contact_origin === "direct_prior_relationship" && body.relationship_predates_request === true) ||
      (body.evidence_class === "E" && body.source_category === "phone_otp" && body.source_relationship_category === "current_phone_control" && body.contact_origin === "current_phone_control");
    if (!mappingValid) return json(400, { error: "invalid_evidence" });    const supabaseUrl = env("SUPABASE_URL");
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
    const { data, error } = await admin.rpc("credo_record_recovery_evidence", {
      p_officer_user_id: userData.user.id,
      p_case_id: body.case_reference,
      p_evidence_class: body.evidence_class,
      p_source_category: body.source_category,
      p_source_identity_label: body.source_identity_label.trim(),
      p_source_relationship_category: body.source_relationship_category,
      p_contact_origin: body.contact_origin,
      p_relationship_predates_request: body.relationship_predates_request,
      p_verification_method: body.verification_method.trim(),
      p_verified_at: body.verified_at ?? null,
      p_outcome: body.outcome,
      p_independence_group: body.independence_group ?? null,
      p_limitation_note: body.limitation_note ?? null,
    });
    if (error) {
      if (error.message.includes("case_not_found")) return json(404, { error: "case_not_found" });
      if (error.message.includes("self_review_blocked")) return json(403, { error: "self_review_blocked" });
      if (error.message.includes("recovery_officer_required")) return json(403, { error: "recovery_officer_required" });
      if (error.message.includes("invalid_evidence") || error.message.includes("case_not_open_for_evidence")) return json(409, { error: "evidence_not_accepted" });
      console.error("Recovery evidence RPC failed", error.message);
      return json(503, { error: "evidence_unavailable" });
    }
    return json(201, { evidence_reference: data });
  } catch (error) { console.error("Recovery evidence configuration error", error); return json(503, { error: "evidence_unavailable" }); }
});

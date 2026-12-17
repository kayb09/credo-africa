import { createClient } from "npm:@supabase/supabase-js@2.120.1";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
function json(status: number, body: Record<string, unknown>): Response { return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } }); }
function env(...names: string[]): string { for (const name of names) { const value = Deno.env.get(name); if (value) return value; } throw new Error("Recovery intake environment is incomplete"); }
function isUuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
function cleanText(value: unknown, max: number, required = true): string | null {
  if (value === null || value === undefined) return required ? null : "";
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  if ((required && cleaned.length === 0) || cleaned.length > max) return null;
  return cleaned;
}
Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const match = (request.headers.get("Authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!match) return json(401, { error: "authentication_required" });
  try {
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return json(400, { error: "invalid_request" }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "invalid_request" });
    const idempotencyKey = body.idempotency_key;
    const requestCategory = body.request_category;
    const historicPhoneStatus = body.historic_phone_status;
    const previousBusinessName = cleanText(body.previous_business_name, 120);
    const generalTradingArea = cleanText(body.general_trading_area, 120);
    const businessCategory = cleanText(body.business_category, 80);
    const profileUsePeriod = cleanText(body.profile_use_period, 80);
    const explanation = cleanText(body.claimant_explanation, 1000, false);
    const categories = ["no_match", "phone_lost", "phone_changed", "phone_shared", "phone_reassigned", "other"];
    const phoneStatuses = ["lost", "changed", "shared", "possibly_reassigned", "accessible", "unknown"];
    if (!isUuid(idempotencyKey) || typeof requestCategory !== "string" || !categories.includes(requestCategory) ||
        typeof historicPhoneStatus !== "string" || !phoneStatuses.includes(historicPhoneStatus) ||
        previousBusinessName === null || generalTradingArea === null || businessCategory === null ||
        profileUsePeriod === null || explanation === null) return json(400, { error: "invalid_request" });

    const supabaseUrl = env("SUPABASE_URL");
    const publishableKey = env("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY");
    const serviceRoleKey = env("SUPABASE_SERVICE_ROLE_KEY", "SERVICE_ROLE_KEY");
    const userClient = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { headers: { Authorization: `Bearer ${match[1]}` } } });
    const { data: userData, error: userError } = await userClient.auth.getUser(match[1]);
    if (userError || !userData.user?.id) return json(401, { error: "invalid_session" });
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data, error } = await admin.rpc("credo_create_recovery_case", {
      p_claimant_user_id: userData.user.id, p_idempotency_key: idempotencyKey,
      p_request_category: requestCategory, p_previous_business_name: previousBusinessName,
      p_general_trading_area: generalTradingArea, p_business_category: businessCategory,
      p_profile_use_period: profileUsePeriod, p_historic_phone_status: historicPhoneStatus,
      p_claimant_explanation: explanation,
    });
    if (error) {
      if (error.message?.includes("intake_rate_limited")) return json(429, { error: "rate_limited" });
      if (error.code === "23505") return json(409, { error: "request_already_received" });
      console.error("Recovery intake RPC failed", error.message);
      return json(503, { error: "intake_unavailable" });
    }
    const result = Array.isArray(data) ? data[0] : null;
    if (!result?.case_id) return json(503, { error: "intake_unavailable" });
    return json(202, { case_reference: result.case_id, status: "received" });
  } catch (error) { console.error("Recovery intake configuration error", error); return json(503, { error: "intake_unavailable" }); }
});

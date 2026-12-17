import { createClient } from "npm:@supabase/supabase-js@2.120.1";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
function json(status: number, body: Record<string, unknown>): Response { return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } }); }
function env(...names: string[]): string { for (const name of names) { const value = Deno.env.get(name); if (value) return value; } throw new Error("Recovery queue environment is incomplete"); }
function isUuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
  const match = (request.headers.get("Authorization") ?? "").match(/^Bearer\s+(\S+)$/i);
  if (!match) return json(401, { error: "authentication_required" });
  try {
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return json(400, { error: "invalid_request" }); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "invalid_request" });
    const limit = body.limit === undefined ? 25 : body.limit;
    const beforeCreatedAt = body.before_created_at === undefined ? null : body.before_created_at;
    const beforeCaseId = body.before_case_id === undefined ? null : body.before_case_id;
    if (!Number.isInteger(limit) || Number(limit) < 1 || Number(limit) > 50 ||
        ((beforeCreatedAt === null) !== (beforeCaseId === null)) ||
        (beforeCreatedAt !== null && (typeof beforeCreatedAt !== "string" || Number.isNaN(Date.parse(beforeCreatedAt)) || !isUuid(beforeCaseId)))) {
      return json(400, { error: "invalid_request" });
    }

    const supabaseUrl = env("SUPABASE_URL");
    const publishableKey = env("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY");
    const serviceRoleKey = env("SUPABASE_SERVICE_ROLE_KEY", "SERVICE_ROLE_KEY");
    const userClient = createClient(supabaseUrl, publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { headers: { Authorization: `Bearer ${match[1]}` } } });
    const { data: userData, error: userError } = await userClient.auth.getUser(match[1]);
    if (userError || !userData.user?.id) return json(401, { error: "invalid_session" });
    const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data: assuranceData, error: assuranceError } = await userClient.auth.mfa.getAuthenticatorAssuranceLevel(match[1]);
    if (assuranceError) return json(503, { error: "assurance_unavailable" });
    if (assuranceData.currentLevel !== "aal2") return json(403, { error: "mfa_required" });
    const { data: isOfficer, error: roleError } = await admin.rpc("credo_is_active_recovery_officer", { p_user_id: userData.user.id });
    if (roleError) { console.error("Recovery Officer role lookup failed", roleError.message); return json(503, { error: "role_verification_unavailable" }); }
    if (isOfficer !== true) return json(403, { error: "recovery_officer_required" });

    const { data, error } = await admin.rpc("credo_list_recovery_cases", {
      p_limit: Number(limit) + 1,
      p_before_created_at: beforeCreatedAt,
      p_before_case_id: beforeCaseId,
    });
    if (error) { console.error("Recovery queue RPC failed", error.message); return json(503, { error: "queue_unavailable" }); }
    const rows = Array.isArray(data) ? data : [];
    const hasMore = rows.length > Number(limit);
    const items = rows.slice(0, Number(limit)).map((row: Record<string, unknown>) => ({
      case_reference: row.case_id,
      case_kind: row.case_kind,
      request_category: row.request_category,
      previous_business_name: row.previous_business_name,
      general_trading_area: row.general_trading_area,
      business_category: row.business_category,
      profile_use_period: row.profile_use_period,
      historic_phone_status: row.historic_phone_status,
      status: row.case_status,
      created_at: row.created_at,
      last_activity_at: row.last_meaningful_claimant_activity_at,
    }));
    const last = items.length ? items[items.length - 1] : null;
    return json(200, {
      items,
      next_cursor: hasMore && last ? { before_created_at: last.created_at, before_case_id: last.case_reference } : null,
    });
  } catch (error) { console.error("Recovery queue configuration error", error); return json(503, { error: "queue_unavailable" }); }
});

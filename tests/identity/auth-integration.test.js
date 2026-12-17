const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const test = require("node:test");
const { createClient } = require("@supabase/supabase-js");
const auth = require("../../identity-auth.js");

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const MAILPIT_URL = process.env.MAILPIT_URL || "http://127.0.0.1:54324";
const APP_LOCATION = {
  protocol: "http:",
  origin: "http://127.0.0.1:3000",
  pathname: "/merchant",
};
const PASSWORD = "Credo-Auth-Integration-Password-2026!";

assert.ok(SUPABASE_URL, "SUPABASE_URL must point to the disposable local stack");
assert.ok(SUPABASE_KEY, "A local Supabase publishable/anon key is required");

function createMemoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}

function createAuthClient(storage = createMemoryStorage()) {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      storage,
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

async function mailpitSearch(email) {
  const url = new URL("/api/v1/search", MAILPIT_URL);
  url.searchParams.set("query", `to:${email}`);
  const response = await fetch(url);
  assert.equal(response.status, 200, "Mailpit search must be available");
  return response.json();
}

async function currentMessageIds(email) {
  const result = await mailpitSearch(email);
  return new Set((result.messages || []).map((message) => message.ID || message.Id || message.id));
}

async function waitForNewMessage(email, previousIds) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const result = await mailpitSearch(email);
    const messages = result.messages || [];
    const summary = messages.find((message) => {
      const id = message.ID || message.Id || message.id;
      return id && !previousIds.has(id);
    });
    if (summary) {
      const id = summary.ID || summary.Id || summary.id;
      const response = await fetch(new URL(`/api/v1/message/${encodeURIComponent(id)}`, MAILPIT_URL));
      assert.equal(response.status, 200, "Mailpit must return the captured Auth email");
      return response.json();
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for a local Auth email to ${email}`);
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&#x3d;/gi, "=")
    .replace(/&#x2f;/gi, "/")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function extractVerification(message) {
  const body = decodeHtml([message.HTML, message.Text].filter(Boolean).join("\n"));
  const candidates = body.match(/https?:\/\/[^\s"'<>]+/g) || [];
  for (const candidate of candidates) {
    try {
      const url = new URL(candidate.replace(/[),.;]+$/, ""));
      const tokenHash = url.searchParams.get("token_hash") || url.searchParams.get("token");
      const type = url.searchParams.get("type");
      if (tokenHash && type) return { tokenHash, type };
    } catch {
      // Ignore non-URL text in the message body.
    }
  }
  throw new Error("The captured Auth email did not contain a verifiable token link");
}

async function verifyCapturedEmail(client, email, before, expectedType) {
  const message = await waitForNewMessage(email, before);
  const verification = extractVerification(message);
  assert.equal(verification.type, expectedType, "Auth email must carry the expected verification type");
  const result = await client.auth.verifyOtp({
    token_hash: verification.tokenHash,
    type: verification.type,
  });
  assert.ifError(result.error);
  assert.ok(result.data.session, "Successful email verification must establish a session");
  return result.data;
}

test("real local Supabase Auth supports email signup, confirmation, password login, magic link, recovery and session restore", async () => {
  const email = `credo-auth-${randomUUID()}@example.test`;
  const storage = createMemoryStorage();
  const client = createAuthClient(storage);

  const beforeSignup = await currentMessageIds(email);
  const signup = await auth.signUpWithEmailPassword(client, email, PASSWORD, APP_LOCATION);
  assert.ifError(signup.error);
  assert.ok(signup.data.user, "Email signup must create an Auth user");
  assert.equal(signup.data.session, null, "Unconfirmed email signup must not create a session");
  assert.ok(!signup.data.user.email_confirmed_at && !signup.data.user.confirmed_at, "Email must remain unconfirmed before verification");

  const confirmed = await verifyCapturedEmail(client, email, beforeSignup, "signup");
  assert.equal(confirmed.user.email, email);
  assert.ok(confirmed.user.email_confirmed_at || confirmed.user.confirmed_at, "Email verification must mark the address confirmed");

  const passwordLogin = await auth.signInWithEmailPassword(client, email, PASSWORD);
  assert.ifError(passwordLogin.error);
  assert.ok(passwordLogin.data.session, "Password login must establish a session");

  const restoredClient = createAuthClient(storage);
  const restored = await restoredClient.auth.getSession();
  assert.ifError(restored.error);
  assert.equal(restored.data.session.user.id, passwordLogin.data.user.id, "A new client must restore the persisted session");

  const beforeMagicLink = await currentMessageIds(email);
  const magicLinkRequest = await auth.requestEmailMagicLink(client, email, false, APP_LOCATION);
  assert.ifError(magicLinkRequest.error);
  await verifyCapturedEmail(client, email, beforeMagicLink, "magiclink");
  await new Promise((resolve) => setTimeout(resolve, 1100));

  const beforeRecovery = await currentMessageIds(email);
  const recoveryRequest = await auth.requestPasswordReset(client, email, APP_LOCATION);
  assert.ifError(recoveryRequest.error);
  const recovered = await verifyCapturedEmail(client, email, beforeRecovery, "recovery");
  assert.ok(recovered.session, "Password recovery link must establish a recovery session");

  const newPassword = "Credo-Recovered-Password-2026!";
  const passwordUpdate = await auth.updatePassword(client, newPassword);
  assert.ifError(passwordUpdate.error);
  await auth.signOut(client);
  const newPasswordLogin = await auth.signInWithEmailPassword(client, email, newPassword);
  assert.ifError(newPasswordLogin.error);
  assert.ok(newPasswordLogin.data.session, "The recovered password must be accepted by real Auth");
});

test("real local Supabase Auth verifies a phone OTP using the isolated fixed test code", async () => {
  const client = createAuthClient();
  const phone = "+27123456789";
  const request = await auth.requestPhoneOtp(client, phone, true);
  assert.ifError(request.error);

  const verified = await auth.verifyPhoneOtp(client, phone, "123456");
  assert.ifError(verified.error);
  assert.ok(verified.data.session, "Phone OTP verification must establish a session");
  assert.equal(verified.data.user.phone.replace(/^\+/, ""), phone.replace(/^\+/, ""));
  assert.ok(verified.data.user.phone_confirmed_at || verified.data.user.confirmed_at, "Phone OTP verification must confirm the phone");
});

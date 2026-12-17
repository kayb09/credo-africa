const assert = require("node:assert/strict");
const test = require("node:test");
const auth = require("../../identity-auth.js");

const location = {
  protocol: "https:",
  origin: "https://credo.example",
  pathname: "/merchant",
  search: "?next=https://attacker.example",
  hash: "#access_token=not-a-redirect-target",
};

function makeClient() {
  const calls = [];
  const methods = [
    "signUp", "signInWithPassword", "signInWithOtp", "verifyOtp",
    "signInWithOAuth", "resetPasswordForEmail", "updateUser", "signOut",
    "onAuthStateChange",
  ];
  const client = { auth: {} };
  for (const method of methods) {
    client.auth[method] = (...args) => {
      calls.push({ method, args });
      return Promise.resolve({ data: { method }, error: null });
    };
  }
  client.rpc = (...args) => {
    calls.push({ method: "rpc", args });
    return Promise.resolve({ data: true, error: null });
  };
  return { client, calls };
}

test("redirect targets are same-origin application paths and omit query/hash state", () => {
  assert.equal(auth.redirectUrl(location), "https://credo.example/merchant");
  assert.equal(
    auth.redirectUrl({ protocol: "https:", origin: "https://credo.example", pathname: "//attacker.example/callback" }),
    "https://credo.example//attacker.example/callback",
  );
  assert.throws(() => auth.redirectUrl({ protocol: "file:", origin: "null", pathname: "/index.html" }));
});

test("email/password registration uses signUp and a fixed callback", async () => {
  const { client, calls } = makeClient();
  await auth.signUpWithEmailPassword(client, " merchant@example.test ", "synthetic-password", location);
  assert.deepEqual(calls[0], {
    method: "signUp",
    args: [{ email: "merchant@example.test", password: "synthetic-password", options: { emailRedirectTo: "https://credo.example/merchant" } }],
  });
});

test("email/password login uses signInWithPassword", async () => {
  const { client, calls } = makeClient();
  await auth.signInWithEmailPassword(client, "merchant@example.test", "synthetic-password");
  assert.equal(calls[0].method, "signInWithPassword");
});

test("phone signup and login OTP requests use SMS with explicit account-creation mode", async () => {
  const { client, calls } = makeClient();
  await auth.requestPhoneOtp(client, " +27123456789 ", true);
  await auth.requestPhoneOtp(client, "+27123456789", false);
  assert.deepEqual(calls.map(({ args }) => args[0]), [
    { phone: "+27123456789", options: { channel: "sms", shouldCreateUser: true } },
    { phone: "+27123456789", options: { channel: "sms", shouldCreateUser: false } },
  ]);
});

test("phone OTP verification uses the SMS OTP type", async () => {
  const { client, calls } = makeClient();
  await auth.verifyPhoneOtp(client, " +27123456789 ", " 123456 ");
  assert.deepEqual(calls[0].args[0], { phone: "+27123456789", token: "123456", type: "sms" });
});

test("magic-link signup and login use email OTP with explicit account-creation mode", async () => {
  const { client, calls } = makeClient();
  await auth.requestEmailMagicLink(client, "merchant@example.test", true, location);
  await auth.requestEmailMagicLink(client, "merchant@example.test", false, location);
  assert.deepEqual(calls.map(({ args }) => args[0].options), [
    { shouldCreateUser: true, emailRedirectTo: "https://credo.example/merchant" },
    { shouldCreateUser: false, emailRedirectTo: "https://credo.example/merchant" },
  ]);
});

test("Google OAuth uses signInWithOAuth and a same-origin callback", async () => {
  const { client, calls } = makeClient();
  await auth.signInWithGoogle(client, location);
  assert.deepEqual(calls[0].args[0], {
    provider: "google",
    options: { redirectTo: "https://credo.example/merchant" },
  });
});

test("password reset and update use the supported Auth methods", async () => {
  const { client, calls } = makeClient();
  await auth.requestPasswordReset(client, " merchant@example.test ", location);
  await auth.updatePassword(client, "new-synthetic-password");
  assert.equal(calls[0].method, "resetPasswordForEmail");
  assert.deepEqual(calls[0].args, ["merchant@example.test", { redirectTo: "https://credo.example/merchant" }]);
  assert.deepEqual(calls[1], { method: "updateUser", args: [{ password: "new-synthetic-password" }] });
});

test("session lifecycle hooks and verified phone sync call Auth and the narrow RPC", async () => {
  const { client, calls } = makeClient();
  const listener = () => {};
  auth.subscribeToAuth(client, listener);
  await auth.syncVerifiedOwnerPhone(client);
  await auth.signOut(client);
  assert.equal(calls[0].method, "onAuthStateChange");
  assert.equal(calls[0].args[0], listener);
  assert.deepEqual(calls[1], { method: "rpc", args: ["sync_verified_owner_phone"] });
  assert.equal(calls[2].method, "signOut");
});

test("Auth state listener forwards the provider session event to the application", () => {
  const { client } = makeClient();
  let registered;
  client.auth.onAuthStateChange = (callback) => {
    registered = callback;
    return { data: { subscription: { unsubscribe() {} } }, error: null };
  };
  const received = [];
  auth.subscribeToAuth(client, (event, session) => received.push({ event, session }));
  const syntheticSession = { user: { id: "synthetic-user" } };
  registered("SIGNED_IN", syntheticSession);
  registered("PASSWORD_RECOVERY", syntheticSession);
  assert.deepEqual(received, [
    { event: "SIGNED_IN", session: syntheticSession },
    { event: "PASSWORD_RECOVERY", session: syntheticSession },
  ]);
});

test("provider errors are mapped without echoing server messages or entered values", () => {
  assert.equal(auth.friendlyAuthError({ status: 429, message: "raw phone or email" }), "Too many requests. Please wait a little and try again.");
  assert.equal(auth.friendlyAuthError({ status: 400, message: "raw phone or email" }), "The details could not be verified. Check them and try again.");
  assert.equal(auth.friendlyAuthError({ message: "raw phone or email" }), "Authentication could not be completed. Please try again.");
});

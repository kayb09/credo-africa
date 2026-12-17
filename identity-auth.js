(function attachCredoIdentityAuth(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CredoIdentityAuth = api;
})(typeof globalThis === "undefined" ? this : globalThis, function createCredoIdentityAuth() {
  "use strict";

  function redirectUrl(locationLike) {
    const current = locationLike || (typeof window !== "undefined" ? window.location : null);
    if (!current || !/^https?:$/.test(current.protocol)) {
      throw new Error("Authentication requires an HTTP or HTTPS application origin.");
    }
    const target = new URL(current.origin);
    target.pathname = current.pathname || "/";
    target.search = "";
    target.hash = "";
    if (target.origin !== current.origin) {
      throw new Error("Authentication callback must remain on the application origin.");
    }
    return target.toString();
  }

  function signUpWithEmailPassword(client, email, password, locationLike) {
    return client.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: redirectUrl(locationLike) },
    });
  }

  function signInWithEmailPassword(client, email, password) {
    return client.auth.signInWithPassword({ email: email.trim(), password });
  }

  function requestPhoneOtp(client, phone, shouldCreateUser) {
    return client.auth.signInWithOtp({
      phone: phone.trim(),
      options: { channel: "sms", shouldCreateUser: Boolean(shouldCreateUser) },
    });
  }

  function verifyPhoneOtp(client, phone, token) {
    return client.auth.verifyOtp({ phone: phone.trim(), token: token.trim(), type: "sms" });
  }

  function requestEmailMagicLink(client, email, shouldCreateUser, locationLike) {
    return client.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: Boolean(shouldCreateUser),
        emailRedirectTo: redirectUrl(locationLike),
      },
    });
  }

  function signInWithGoogle(client, locationLike) {
    return client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectUrl(locationLike) },
    });
  }

  function requestPasswordReset(client, email, locationLike) {
    return client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: redirectUrl(locationLike),
    });
  }

  function updatePassword(client, password) {
    return client.auth.updateUser({ password });
  }

  function signOut(client) {
    return client.auth.signOut();
  }

  function subscribeToAuth(client, callback) {
    return client.auth.onAuthStateChange(callback);
  }

  function syncVerifiedOwnerPhone(client) {
    return client.rpc("sync_verified_owner_phone");
  }

  function friendlyAuthError(error) {
    const status = Number(error && (error.status || error.statusCode));
    if (status === 429) return "Too many requests. Please wait a little and try again.";
    if (status === 400 || status === 422) {
      return "The details could not be verified. Check them and try again.";
    }
    return "Authentication could not be completed. Please try again.";
  }

  return Object.freeze({
    redirectUrl,
    signUpWithEmailPassword,
    signInWithEmailPassword,
    requestPhoneOtp,
    verifyPhoneOtp,
    requestEmailMagicLink,
    signInWithGoogle,
    requestPasswordReset,
    updatePassword,
    signOut,
    subscribeToAuth,
    syncVerifiedOwnerPhone,
    friendlyAuthError,
  });
});

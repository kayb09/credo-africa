"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf("const CREDO_PRODUCTION_HOSTS = new Set([");
const end = html.indexOf("const supabaseClient =", start);
assert.ok(start >= 0 && end > start, "deployment Supabase selector must exist");
const selector = html.slice(start, end);
function resolve(hostname, localConfig) {
  return new Function("window", selector + "; return { url: SUPABASE_URL, key: SUPABASE_KEY };")({
    location: { hostname },
    CREDO_SUPABASE_CONFIG: localConfig
  });
}
const preview = resolve("credo-africa-preview-check.vercel.app");
assert.equal(preview.url, "https://hqxgpmopjtgggldolimz.supabase.co");
assert.ok(preview.key.startsWith("sb_publishable_"));
for (const host of [
  "credo-africa.vercel.app",
  "credo-africa-karabotsontsi-2364s-projects.vercel.app",
  "credo-africa-git-main-karabotsontsi-2364s-projects.vercel.app"
]) {
  assert.equal(resolve(host).url, "https://mfvhurvsgnzltkwvmoki.supabase.co");
}
assert.equal(resolve("localhost", { url: "http://127.0.0.1:54321", key: "local-test-key" }).url, "http://127.0.0.1:54321");
assert.throws(() => resolve("unrecognised.example.com"), /Unrecognized Credo deployment host/);
console.log("PASS: preview routes to staging; production aliases route to production; local test override works; unknown hosts fail closed.");
const { test, expect } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
const mailpit = process.env.MAILPIT_URL || "http://127.0.0.1:54324";

async function waitForEmail(email) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const response = await fetch(new URL(`/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`, mailpit));
    if (response.ok) {
      const data = await response.json();
      const message = (data.messages || [])[0];
      if (message) {
        const id = message.ID || message.Id || message.id;
        const detail = await fetch(new URL(`/api/v1/message/${encodeURIComponent(id)}`, mailpit));
        if (detail.ok) return detail.json();
      }
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw new Error(`Timed out waiting for local confirmation email to ${email}`);
}

function confirmationUrl(message) {
  const body = [message.HTML, message.Text].filter(Boolean).join("\n")
    .replace(/&amp;/gi, "&").replace(/&#x3d;/gi, "=").replace(/&quot;/gi, '"');
  const links = body.match(/https?:\/\/[^\s"'<>]+/g) || [];
  for (const candidate of links) {
    const cleaned = candidate.replace(/[),.;]+$/, "");
    try {
      const url = new URL(cleaned);
      if (url.pathname.endsWith("/auth/v1/verify") && (url.searchParams.has("token") || url.searchParams.has("token_hash"))) return cleaned;
    } catch {}
  }
  throw new Error("Local confirmation email did not contain a Supabase verification URL.");
}

async function expectAuthSession(page) {
  await expect.poll(async () => page.evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith("sb-") && key.endsWith("-auth-token"))
    .some(key => {
      try { return Boolean(JSON.parse(localStorage.getItem(key) || "{}").access_token); }
      catch { return false; }
    })), { timeout: 15000 }).toBe(true);
}

async function openAuth(page) {
  await page.goto("/");
  await page.getByRole("button", { name: /start onboarding/i }).click();
  await expect(page.getByRole("heading", { name: "Sign in to Credo" })).toBeVisible();
}

test("merchant can register with email, confirm it and establish a browser session", async ({ page }) => {
  const email = `credo-browser-${randomUUID()}@example.test`;
  await openAuth(page);
  await page.getByRole("button", { name: "Email + password" }).click();
  await page.getByRole("button", { name: "Create account", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill("Credo-Browser-Test-Password-2026!");
  await page.getByRole("button", { name: "Create account", exact: true }).last().click();
  await expect(page.getByRole("status")).toContainText("Check your email");
  const message = await waitForEmail(email);
  await page.goto(confirmationUrl(message));
  await expect.poll(() => page.url(), { timeout: 15000 }).toContain("127.0.0.1:3000");
  await expectAuthSession(page);
  await expect(page.getByRole("heading", { name: "Your account is signed in" })).toBeVisible();
});

test("merchant can request and verify a phone OTP through the real local Auth service", async ({ page }) => {
  await openAuth(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.getByLabel("Phone number in international format").fill("+27123456789");
  await page.getByRole("button", { name: "Send SMS code" }).click();
  await expect(page.getByRole("status")).toContainText("SMS has been requested");
  await page.getByLabel("SMS verification code").fill("123456");
  await page.getByRole("button", { name: "Verify code" }).click();
  await expectAuthSession(page);
  await expect(page.getByRole("heading", { name: "Your account is signed in" })).toBeVisible();
});

"use strict";

const { test, expect } = require("@playwright/test");
const { randomUUID } = require("node:crypto");

async function openAuth(page) {
  await page.goto("/");
  await page.getByRole("button", { name: /start onboarding/i }).click();
  await expect(page.getByRole("heading", { name: "Sign in to Credo" })).toBeVisible();
  await page.getByRole("button", { name: "Email + password" }).click();
  await page.getByRole("button", { name: "Create account", exact: true }).first().click();
}

async function expectAuthSession(page) {
  await expect.poll(async () => page.evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith("sb-") && key.endsWith("-auth-token"))
    .some(key => {
      try { return Boolean(JSON.parse(localStorage.getItem(key) || "{}").access_token); }
      catch { return false; }
    })), { timeout: 20000 }).toBe(true);
}

test("merchant completes sales, expenses, inventory, purchase, movement and physical count", async ({ page }) => {
  const email = `credo-workflow-${randomUUID()}@example.test`;
  const password = "Credo-Workflow-Test-Password-2026!";

  await openAuth(page);
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account", exact: true }).last().click();

  await expectAuthSession(page);
  await expect(page.getByRole("heading", { name: "Set up your basic business profile" })).toBeVisible();

  await page.getByPlaceholder("Your full name *").fill("E2E Merchant");
  await page.getByPlaceholder("Business name *").fill("E2E Coffee Stand");
  await page.locator("select").first().selectOption({ label: "Food & Drinks" });
  await page.getByPlaceholder("Trading location").fill("Isolated test environment");
  await page.getByPlaceholder("Years operating").fill("2");
  await page.getByRole("button", { name: "Create basic profile" }).click();

  await expect(page.getByRole("heading", { name: "Welcome, E2E Merchant" })).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("heading", { name: "Business activity" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stock and purchasing" })).toBeVisible({ timeout: 15000 });

  await page.getByLabel("Amount (ZAR)").fill("125.50");
  await page.getByRole("button", { name: "Save activity" }).click();
  await expect(page.getByText("Sale · Business sale")).toBeVisible({ timeout: 15000 });

  await page.getByLabel("Entry type").selectOption("expense");
  await page.getByLabel("Amount (ZAR)").fill("20.00");
  await page.getByLabel("Expense category").selectOption("stock");
  await page.getByRole("button", { name: "Save activity" }).click();
  await expect(page.getByText("Expense · stock")).toBeVisible({ timeout: 15000 });

  await expect(page.getByRole("heading", { name: "Stock and purchasing" })).toBeVisible();
  await page.getByPlaceholder("Item name *").fill("Coffee beans");
  await page.getByPlaceholder("Category", { exact: true }).fill("Ingredients");
  await page.getByPlaceholder("Unit (e.g. kg)").fill("kg");
  await page.getByPlaceholder("Opening quantity").fill("10");
  await page.getByPlaceholder("Minimum quantity").fill("2");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByText("Stock item saved.")).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("10 kg")).toBeVisible({ timeout: 15000 });

  await page.getByRole("button", { name: "Purchases" }).click();
  await page.locator("select").filter({ hasText: "Choose stock item" }).selectOption({ label: "Coffee beans · kg" });
  await page.getByPlaceholder("Quantity").fill("5");
  await page.getByPlaceholder("Total cost (ZAR)").fill("150.00");
  await page.getByPlaceholder("Supplier (optional)").fill("E2E Supplier");
  await page.getByRole("button", { name: "Record purchase" }).click();
  await expect(page.getByText("Purchase saved and stock ledger updated.")).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Inventory" }).click();
  await expect(page.getByText("15 kg")).toBeVisible({ timeout: 15000 });

  await page.getByRole("button", { name: "Stock movement" }).click();
  await page.locator("select").filter({ hasText: "Choose stock item" }).selectOption({ label: "Coffee beans · kg" });
  await page.getByPlaceholder("Quantity").fill("1");
  await page.getByRole("button", { name: "Record movement" }).click();
  await expect(page.getByText("Stock movement saved.")).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Inventory" }).click();
  await expect(page.getByText("14 kg")).toBeVisible({ timeout: 15000 });

  await page.getByRole("button", { name: "Physical count" }).click();
  await page.locator("select").filter({ hasText: "Choose stock item" }).selectOption({ label: "Coffee beans · kg" });
  await page.getByPlaceholder("Counted quantity").fill("13");
  await page.getByRole("button", { name: "Save physical count" }).click();
  await expect(page.getByText("Physical count saved. Credo posted any variance to the stock ledger.")).toBeVisible({ timeout: 15000 });
  await expect(page.getByText(/Variance -1/)).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Inventory" }).click();
  await expect(page.getByText("13 kg")).toBeVisible({ timeout: 15000 });
});

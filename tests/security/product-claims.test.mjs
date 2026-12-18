import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const landing = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
const whatsappBot = readFileSync(
  new URL("../../supabase/functions/whatsapp-bot/index.ts", import.meta.url),
  "utf8",
);

test("public Credo claims describe the current product without promising loans or AI scoring", () => {
  assert.doesNotMatch(
    landing,
    /Access Real Loans|AI converts behavioral data into risk scores|Financial Marketplace|Every successful connection earns Credo a commission|R3\.2T|6\.4M|82%/,
  );
  assert.match(landing, /CURRENT PRODUCT SCOPE/);
  assert.match(landing, /merchant-submitted sales, weekly sales, expenses and stock spending/);
  assert.match(landing, /does not currently declare full POPIA compliance/);
  assert.match(landing, /Privacy Notice \(Under Review\)/);
  assert.match(landing, /Data Protection Status/);
  assert.match(landing, /supplier names, purchase quantities and costs, physical counts/);
  assert.match(landing, /Image and receipt uploads are paused in this branch/);
  assert.match(landing, /Sales entries do not automatically reduce stock quantities/);
  assert.match(landing, /A purchase updates stock quantities but does not automatically create an expense entry/);
  assert.match(landing, /rpc\('create_revenue_entry'/);
  assert.match(landing, /rpc\('create_expense_entry'/);
  assert.match(landing, /p_request_id:activityRequestId\.current/);
  assert.match(landing, /Web activity/);
  assert.match(landing, /Record sales and expenses for your own business/);
  assert.match(landing, /function MerchantStockPanel/);
  assert.match(landing, /from\('stock_balances'\)/);
  assert.match(landing, /from\('purchase_records'\)\.insert/);
  assert.match(landing, /from\('stock_snapshots'\)\.insert/);
  assert.match(landing, /Recent activity/);
  assert.match(landing, /not independently verified/);
  assert.match(landing, /no credit score or lending decision is produced/i);
  assert.doesNotMatch(landing, /from\('revenue_entries'\)\.insert|from\('expense_entries'\)\.insert/);
});

test("WhatsApp STATUS reports activity counts, not an unvalidated trust score", () => {
  assert.match(whatsappBot, /CREDO ACTIVITY SUMMARY/);
  assert.match(whatsappBot, /not a credit score or lending decision/);
  assert.doesNotMatch(whatsappBot, /trustLevel|TRUST LEVEL|trust score is building|from\("trust_signals"\)/i);
});

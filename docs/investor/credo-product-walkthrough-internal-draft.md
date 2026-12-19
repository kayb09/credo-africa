# Credo Africa Identity — Product Walkthrough

**Status:** Internal working draft — not approved for investor distribution  
**Prepared:** 18 December 2026  
**Repository branch:** `credo-merchant-identity-v1`

## Important status statement

This walkthrough describes the current feature-branch build and its isolated test evidence. The changes have not been merged to `main`, deployed to the production Vercel application, or applied to the hosted Supabase project. Do not present this branch as a live production release.

The WhatsApp image and receipt-upload pause is also branch-only. The currently deployed WhatsApp function remains unchanged until a separately approved deployment.

## 60-second opening

Credo is building a business activity record for informal and micro-businesses. It helps a merchant record day-to-day business activity across web and WhatsApp, including sales, expenses, stock, supplier purchases and physical counts.

The purpose is to build a more useful, structured picture of how a business operates. The current records are merchant-submitted unless a specific item is independently confirmed. Credo does not currently generate a validated trust score, make credit decisions, lend money or guarantee access to finance.

## Demonstration sequence

Use a dedicated synthetic test account and synthetic business only. Do not use a real merchant's private records in an investor demonstration.

1. **Sign in and business profile** — show account access and the merchant's own business profile.
2. **Record business activity** — enter one synthetic sale and one synthetic expense. Show the recent activity list and the total record counts.
3. **Add an inventory item** — create a sample item with a unit, opening quantity and minimum quantity.
4. **Record a supplier purchase** — enter a quantity, total purchase cost, supplier name and date. Show the stock balance increasing.
5. **Record a stock movement** — enter a synthetic sale, usage or waste movement. Show the quantity changing.
6. **Record a physical count** — enter the observed quantity. Show the expected quantity, variance and resulting ledger balance.
7. **Explain the evidence boundary** — point out that the merchant entered these records. Recording does not itself verify them or create a credit score.

## Important product limitations to disclose

- Sales and expense entries do not automatically create stock movements.
- A stock purchase updates stock quantities but does not automatically create an expense entry. If both records are needed, the merchant records them separately.
- There is no supplier directory, purchase-order workflow, bulk-buying coordination, shared-delivery workflow or automated demand forecast in this release.
- The current product does not produce a validated trust score or credit decision.
- The current build does not offer loans, payment services or insurance, and it does not make lending decisions.
- Institutional integrations and third-party sharing are not represented as live capabilities.
- The privacy notice, consent flow, retention/deletion controls, operator arrangements and cross-border data arrangements remain under review.
- Credo does not currently declare full POPIA compliance.

## Technical validation completed in isolated environments

The root migration chain and schema contract passed using a disposable local Supabase stack. A two-merchant tenant-isolation test checked that merchants can access their own records but cannot read or write another merchant's business data. It also checked retry-safe sales and expense writes, stock purchases, stock movements, physical-count reconciliation and append-only ledger protections.

The same root-chain CI run passed:
- PostgreSQL 17 concurrency regression: **3/3**
- Multi-item and transaction-isolation regression: **30/30**
- Concurrency benchmark: 16 clients, 8 seconds, zero deadlocks and a reconciled stock ledger.

The security regression suite, inline JSX syntax check, merchant Auth tests, Recovery Officer authorization tests and isolated merchant identity tests have passed. A separate Chromium end-to-end test passed against a disposable local Supabase environment, exercising synthetic merchant registration, business onboarding, sale and expense recording, inventory creation, supplier purchasing, stock movement and physical-count variance reconciliation.

These results are technical evidence from isolated test environments. They are not a live production audit, penetration test, legal opinion, POPIA certification or proof of production readiness.

## Questions an investor may ask

**Is Credo a credit bureau or a credit score?**  
The current release records merchant-submitted business activity. It does not generate a validated trust score or make credit decisions. Any future third-party credit-assessment or data-sharing model requires separate South African legal and regulatory review.

**Does Credo lend money?**  
No. Credo is not currently offering loans or making lending decisions.

**Are the records verified?**  
Not automatically. A merchant-entered record remains self-reported unless Credo has a defined, documented independent confirmation for that record.

**Can a bank or lender access the data?**  
No live institutional data-sharing integration is being presented here. Any future sharing requires a defined lawful basis, clear merchant consent where required, appropriate agreements and security controls.

**Is the platform production-ready?**  
The current feature branch has passed important isolated technical tests, but it has not been deployed to the hosted Supabase project or production Vercel application. Hosted deployment, live end-to-end validation, privacy/legal review and operational controls remain gates.

**How does Credo make money?**  
Do not quote a final revenue model until the commercial model, pricing, contracts and any regulated activity have been reviewed and approved. The product walkthrough is not evidence of revenue or commercial traction.

## Suggested closing

Credo's immediate milestone is to move from an isolated, tested feature branch to a controlled staging release after the security, privacy and legal gates are addressed. The next demonstration should use a dedicated test environment and show the full merchant workflow without exposing real merchant data.

## Presenter checklist

- [ ] Confirm the audience is seeing a staging/test build, not production.
- [ ] Use a synthetic merchant account and synthetic records only.
- [ ] Verify the exact build and database schema before the meeting.
- [ ] Do not claim POPIA compliance, credit-bureau status, a validated trust score, lending capability or live bank partnerships.
- [ ] Explain that sales/expense records and stock movements are separate entries.
- [ ] Explain that all displayed test records are synthetic and merchant-submitted.
- [ ] Do not demonstrate identity-document or receipt-image upload; those controls are still under review.

# UX audit — Admin money tabs + table badge clipping

_2026-11-30. Scope: admin tabs that answer money questions, plus the two table screens the user photographed._

## 1. Scope & evidence base

**Audited:** `admin?tab=stats`, `tab=orders`, `tab=payments`, `tab=packages`, `tab=discounts` (admin package/discount area), `/admin/receivables`, and the `news`/`documents` tables for badge clipping.

**Platform:** desktop web app, admin operations console.

**Audience:** internal admin/operator — expert enough for dense tables, but money answers must be unambiguous because they drive collection and reconciliation.

**Evidence:** repo at `4544e669`; source inspection; read-only production DB queries on 2026-11-30; user screenshots `news-table.png` and `documents-table.png` in `ux-audit-admin-money-2026-11-30-evidence/`.

**Not audited:** live rendered stats/payments/packages screens (not opened in this pass), so money findings below are code+DB observations, not pixel observations. No conformance claim for accessibility.

## 2. Executive summary

The badge clipping is real and cheap to fix: fixed table-column widths plus Mantine badge ellipsis hide distinguishing text in `news` and `documents`.

The money tabs have a more important semantic problem. The Orders tab labels a KPI “Khách còn nợ” but computes it from `receivables.amount_due`, the original debt — not from the outstanding amount after payments and write-offs. The order detail drawer repeats the same mistake in its “còn” line. Today production has zero receivables, so the number happens to be 0; the moment a partial payment is recorded, the admin will see an overstated debt.

Stats has a second, currently active contamination: every case KPI counts dev accounts. Production has 18 dev cases against 13 official cases, so “Tổng hồ sơ” is 31 instead of 13, “Tỷ lệ chuyển đổi” is 100% instead of 85.71%, and “SLA trễ” is 4 instead of 0. The Orders tab already filters dev accounts; Stats does not.

Stats also has an ambiguity: the “Doanh thu” KPI is cumulative and excludes pay-later orders, while the period selector above the cards changes only the charts. The code comment says receivable cash arrives via `receivable_payments`, but those payments are not added to revenue. This needs a product decision (cash-basis vs order-value), not a silent code change.

## 3. Quick wins

| ID | Finding | Dimension | Severity | Effort |
|---|---|---|---|---|
| DATA-04 | News/Documents badge labels clipped by narrow columns | Data display | Medium | S |
| DATA-05 | Positive money amounts rendered in danger red | Design system | Low | S |

## 4. Findings

### 4.1 Data display — 2 findings

#### DATA-04 · Badge labels are clipped in News and Documents tables

| | |
|---|---|
| **Dimension** | Data display (D11), Visual hierarchy (D9) |
| **Severity** | Medium |
| **Confidence** | Observed (rendered screenshots + code) |
| **Effort** | S |
| **Location** | `apps/web-1/app/admin/_components/news/NewsTable.tsx:47-53`; `apps/web-1/app/admin/_components/AdminDocumentsTable.tsx:225-231` |

**Evidence.** At audit time, News table fixed `Loại` at 100px and `Trạng thái` at 120px; the screenshot shows `Bài v...` and `Đã xuất...`. Documents table fixed `Định dạng` at 80px and `Loại` at 112px; the screenshot shows `asses...`, `revisio...`, `guide...`, and `...` under `Định dạng`. Both use Mantine `Badge`, whose label ellipsizes when the cell is narrower than the text. At audit time neither table had a min-width that guaranteed the badge columns survived the rendered width.

**Why it matters.** An operator scanning the table cannot tell whether a row is a video or an article, or which document type it is, without opening the item. Document types share prefixes, so `revisio...` and `revision...` are not reliably distinguishable. The badge is the only compact status signal in that column.

**Recommendation.** Give the badge columns a real minimum width and a table min-width so they cannot be squeezed; add `title` on badges for the full value. Do not solve this with smaller text or more ellipsis.

**Fix applied.** NewsTable: table `minWidth 980`; `Loại` 132px and `Trạng thái` 160px with matching cell `minWidth`. AdminDocumentsTable: scroll container `minWidth 1100`; `Định dạng` 100px and `Loại` 180px with matching cell `minWidth`; format/type badges carry the full value in `title`.

#### DATA-05 · Positive money values use the danger colour

| | |
|---|---|
| **Dimension** | Design system (D10), Visual hierarchy (D9) |
| **Severity** | Low |
| **Confidence** | Observed (code) |
| **Effort** | S |
| **Location** | `AdminDepositVerificationTable.tsx:168`; `AdminPackagesSettings.tsx:148` |

**Evidence.** The deposit amount and the current package price are rendered with `text-red-600` / `c="red"`. These are positive amounts, not errors. The rest of the admin uses red for destructive actions and debt (`text-danger`).

**Why it matters.** Red on a normal amount trains the operator to read every price as an exception; it also weakens red when it actually means “debt” or “destructive”. This is a semantic-colour defect, not taste.

**Recommendation.** Use the normal text colour with tabular figures for positive amounts; reserve danger red for negative/outstanding/error states.

### 4.2 Money semantics — 2 findings

#### DATA-01 · “Khách còn nợ” uses original debt, not outstanding

| | |
|---|---|
| **Dimension** | Data display (D11) |
| **Severity** | High |
| **Confidence** | Observed (code); current DB impact 0 because there are no receivables |
| **Effort** | M |
| **Location** | `admin-order.repository.ts:21`; `list-admin-orders.usecase.ts:180`; `AdminOrderDetailDrawer.tsx:123` |

**Evidence.** The orders list selects `receivable.amount_due` only, with no payments or adjustments. The KPI sums `entry.item.receivable.amount_due`. The detail drawer labels the same raw value as “còn”. The receivables domain already has the correct formula: `outstanding = max(0, amount_due - applied_payments - written_off)`. Production currently has `receivables = 0` and `receivable_payments = 0`, so the displayed 0 is accidentally correct.

**Why it matters.** After the first partial payment, the Orders tab will say the customer still owes the full original amount. The admin may ask the customer for money already paid. This is a direct money-collection error, not a rounding issue.

**Recommendation.** Reuse `computeReceivableState` (or a small `receivableView` helper) to expose `outstanding`; use it in both the Orders KPI and the detail drawer. Add a regression test with `amount_due = 100,000`, `applied = 30,000`, `written_off = 10,000` → `outstanding = 60,000`. Do not change until approved because it alters a money calculation.

**Fix applied.** `toReceivableView` now loads applied payments and write-off adjustments and exposes `outstanding`; the Orders KPI and detail drawer use it. The regression test covers the 100,000 / 30,000 / 10,000 case.

#### DATA-02 · Stats revenue excludes receivable cash

| | |
|---|---|
| **Dimension** | Data display (D11) |
| **Severity** | Medium |
| **Confidence** | Observed (code); current DB impact 0 because there are no receivable payments |
| **Effort** | M |
| **Location** | `get-admin-stats.usecase.ts:256-259`; `revenueTrend` SQL around lines 280-300 |

**Evidence.** The `totalRevenue` aggregate filters `receivable: { is: null }` and the comment says pay-later cash arrives via `receivable_payments`, but no `receivablePayment` aggregate is added. The trend SQL also uses `NOT EXISTS (receivables)`, so a collected receivable never appears in either total. Production has zero receivable payments today.

**Why it matters.** If the team uses pay-later, Stats answers “how much order value was not pay-later” rather than “how much money came in”. The number will disagree with the bank/receivables ledger. This needs a product definition: cash-basis revenue (include `applied_amount`) or order-value revenue (current, but label it clearly and exclude debt).

**Recommendation.** Decide the definition before changing the query. If cash-basis: add `SUM(receivable_payments.applied_amount)` and include those payments in the trend by `paid_at`; if order-value: rename the card to “Giá trị đơn trả trước” and show receivables separately.

### 4.3 Business logic — 1 finding

#### DATA-03 · Dev accounts inflate every Stats case KPI

| | |
|---|---|
| **Dimension** | Data display (D11) |
| **Severity** | High |
| **Confidence** | Observed (code + production DB) |
| **Effort** | M |
| **Location** | `get-admin-stats.usecase.ts:241-280`; `get-admin-stats.usecase.ts:300-312` |

**Evidence.** `totalCases` is `prisma.case.count()` with no filter; `packageGroups`, `nonIntakeCount`, `slaBreachCount`, `stageGroups`, `supporterGroups`, and the free/paid case trend also have no `owner.is_dev` filter. Only the Orders/revenue queries filter dev. Production on 2026-11-30: 13 official cases vs 18 dev cases; official paid cases 6 of 7 non-intake (85.71%) vs all 21 of 21 (100%); official SLA breaches 0 vs 4 dev. So the Stats cards currently answer with test data, not customer data.

**Why it matters.** “Tổng hồ sơ”, “Tỷ lệ chuyển đổi”, “SLA trễ”, “Hồ sơ theo giai đoạn”, and the free/paid trend are all wrong at a glance. The error is large enough to change a business conclusion, not a rounding artifact.

**Recommendation.** Add `owner: { is_dev: false }` to every case count/groupBy and an `EXISTS` filter on `users.is_dev` in the case-trend SQL. Decide separately whether supporter workload should exclude cases owned by dev accounts. Add a fixture test with one official and one dev case asserting the KPI totals.

**Fix applied.** All case counts/groupBys in `getAdminStats` now filter `owner.is_dev = false`; the free/paid case trend SQL excludes dev owners. The stats test asserts the filter is present. Production will show 13 cases, 85.71% conversion, and 0 SLA breaches after deploy.

### 4.4 Navigation / feedback — no findings

The money tabs are reachable from the admin sidebar, the Orders tab now defaults to official accounts with an explicit “Gồm tài khoản dev” filter, and the deposit/order tables provide loading, empty and error states. No finding.

## 5. Prioritized backlog

| # | ID | What to do | Severity | Effort | Why it's here |
|---|---|---|---|---|---|
| 1 | DATA-03 | Exclude dev accounts from all Stats case KPIs (applied) | High | M | Current totals used 18 test cases against 13 real cases |
| 2 | DATA-01 | Use outstanding, not `amount_due`, for debt KPI and detail (applied) | High | M | Prevents asking a customer for money already paid |
| 3 | DATA-04 | Widen badge columns / set table min-width (applied) | Medium | S | Operators cannot read status/type at a glance |
| 4 | DATA-02 | Define cash vs order-value revenue; align Stats | Medium | M | Two money tabs can disagree once pay-later exists |
| 5 | DATA-05 | Remove danger red from positive amounts | Low | S | Restores red to mean debt/error |

## 6. What's working, and what I left alone

**What's working.** The new `is_dev` default keeps test accounts out of the Orders ledger and its KPIs; the explicit “Gồm tài khoản dev” filter keeps reconciliation possible. The order funding breakdown (SePay vs manual vs pay-later) is unusually clear. The receivables page already computes outstanding correctly and shows partial payments.

**What I left alone, and why.** I did not change the Stats revenue formula or the positive-amount colour in this pass: revenue needs a product decision (cash-basis vs order-value), and the colour fix is separate from the confirmed logic defects. I also did not flatten the dense admin tables: this is an expert operations console, and the density is a deliberate tradeoff.

## 7. Open questions

- **Revenue definition:** Is “Doanh thu” supposed to be cash received or order value? The answer changes both the Stats query and the Orders/Stats reconciliation.
- **Receivable usage:** Are there plans to use pay-later in production? If not, DATA-01/02 are latent, not current.
- **Document type vocabulary:** Are `assessment`, `revision`, `guideline` the full labels, or should the table show a Vietnamese display name? If these are internal codes, widening the column helps but a label map would be clearer.

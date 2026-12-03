---
phase: 1
title: "Dataset, kỳ VN, nhãn tiếng Việt, loại user dev"
status: completed
priority: P1
effort: 6h
dependencies: []
---

# Phase 1 — Dataset, kỳ VN, nhãn, loại user dev

## Goal

Một lớp dataset duy nhất: parse kỳ theo giờ VN, **loại mọi user `is_dev=true`**, query mỗi bảng một lần, xử lý đúng **khoản tồn** (pending deposit, công nợ, số dư ví) và **phân biệt doanh thu / tiền đã thu / số dư ví**.

## Files

Tạo mới (`apps/api/src/modules/admin/application/export/`):

| File | Nội dung |
|---|---|
| `export-range.ts` | `RangePreset`, `parseExportRange`, `formatVnDay`, `formatVnTime` |
| `export-labels.ts` | map enum → nhãn VN + `COLUMN_DICTIONARY` |
| `export-dataset.ts` | `buildExportDataset(range)` → `ExportDataset` |
| `export-summary.ts` | `computeExportSummary(dataset)` |

Sửa:

| File | Thay đổi |
|---|---|
| `modules/cases/.../case-list.repository.ts` | `findCasesExportPage` + `countCasesExport` → `findCasesExport(range)` **lọc `owner.is_dev=false`**; thêm `locked_price, group_no, updated_at`, `owner.email`, id người |
| `modules/deposits/.../deposit.repository.ts` | `findDepositsExportPage` → `findDepositsForExport(range)` **lọc `user.is_dev=false`** (trong kỳ ∪ pending trước kỳ) |
| `modules/wallet/.../wallet.repository.ts` | `findTransactionsExportPage` → `findTransactionsExport(range)` **lọc `wallet.user.is_dev=false`**; thêm `findWalletBalanceAsOf(asOf)` cùng filter, trả **snapshot `balance_after` mới nhất mỗi ví** (không phải Σ amount) |
| `modules/orders/.../order.repository.ts` | xoá `countOrdersExport` + `findOrdersExportPage`; thêm `findOrderItemRows(orderIds)` |
| `modules/admin/infrastructure/admin-order.repository.ts` | thêm `findCreditPurchasesInRange(range)` **lọc `case.owner.is_dev=false`** |

## Steps

1. **`export-range.ts`**:

```ts
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
export type RangePreset = "this_month" | "last_month" | "this_quarter" | "this_year" | "all";

function vnToday(): { y: number; m: number; d: number } {
  const t = new Date(Date.now() + VN_OFFSET_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
}
const vnMidnight = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d) - VN_OFFSET_MS);
```

   - `parseExportRange({ preset = "this_month", from?, to? })` → `{ from, toExclusive, asOf, label }`; `asOf = toExclusive`.
   - Preset: `this_month`, `last_month`, `this_quarter`, `this_year`, `all`; `to` bao gồm → `toExclusive = vnMidnight(to) + 24h`; `from > to` → 400.
   - `formatVnDay`, `formatVnTime`, `formatVnDateTime`.

2. **`export-labels.ts`** — map enum → nhãn VN (fallback raw):
   - `user_facing_stage`: `intake_pending` Chờ thông tin · `intake_ready` Chờ duyệt · `submitted` Đã gửi · `need_more_information` Cần bổ sung · `under_review` Đang phản biện · `report_ready` Báo cáo sẵn sàng · `waiting_for_revision` Chờ sửa đổi · `revision_submitted` Đã sửa đổi · `completed` Hoàn thành · `rejected` Từ chối · `closed` Đã đóng · `intake` Tiếp nhận.
   - `internal_status`: `triage_pending` Chờ phân loại · `accepted_unassigned` Đã nhận (chưa gán) · `assigned` Đã gán supporter · `waiting_user` Chờ người dùng · `supporter_working` Supporter đang xử lý · `report_ready_to_publish` Chờ công bố báo cáo · `done` Hoàn tất · `cancelled` Đã huỷ · `draft` Nháp.
   - `payment_status`: `paid` Đã thanh toán · `unpaid` Chưa thanh toán · `pending_verification` Chờ xác minh · `not_required` Không cần thanh toán.
   - `deposit.status`: `pending` Chờ duyệt · `verified` Đã duyệt · `rejected` Từ chối.
   - `verification_source`: `manual` Ảnh chuyển khoản · `auto` Tự động (SePay).
   - `wallet_tx.type`: `deposit` Nạp tiền · `withdrawal` Mua đơn · `adjustment` Điều chỉnh · `refund` Hoàn tiền · `migration` Di trú.
   - `source_type`: `deposit` Nạp tiền · `order` Đơn hàng · `platform_bonus` Trả sau · `case_refund` Hoàn case · `migration` Di trú.
   - `order.status`, `payment_kind` (Ví/Trả sau/Miễn phí).
   - `COLUMN_DICTIONARY` cho sheet `Từ điển`; ghi rõ "Số dư ví = snapshot nợ với khách, không phải doanh thu".

3. **`export-dataset.ts`** — `buildExportDataset(range)`:

   | Nhóm | Query (Prisma where) | Quy tắc |
   |---|---|---|
   | cases | `created_at` range + `owner: { is_dev: false }` | trong kỳ |
   | credits | `type:'purchase'`, `created_at` range, `case: { owner: { is_dev: false } }` | map `case_id → {amount, count}`, `reference_id → case_ids` |
   | deposits | `user: { is_dev: false }`; `created_at < toExclusive AND (trong kỳ OR status='pending')` | row có `in_range`, `pending_days` |
   | transactions | `created_at` range + `wallet: { user: { is_dev: false } }` | trong kỳ |
   | wallet balance | `findWalletBalanceAsOf(toExclusive)`: `created_at < asOf` + `wallet.user.is_dev=false`, `orderBy [{wallet_id:'asc'},{created_at:'desc'},{id:'desc'}]`, `select {wallet_id, balance_after}`; lấy dòng đầu mỗi ví trong JS rồi Σ | **snapshot**, null/không ví → 0 |
   | orders | `listAdminOrdersUseCase` (mặc định `includeDev=false`) | trong kỳ; re-use funding/credits |
   | items | `findOrderItemRows(orderIds)` | batch theo order user thật |
   | receivables | `created_at < asOf AND (trong kỳ OR outstanding > 0) AND (case_id IS NULL OR case.owner.is_dev=false)` | row có `in_range` (prod 0) |
   | discounts | `created_at` range + `user: { is_dev: false }` | trong kỳ |
   | dev count | `prisma.user.count({ where: { is_dev: true } })` | metadata |

   Chi tiết bắt buộc:

   - **Số dư ví**: KHÔNG dùng `aggregate Σ amount` (đó là chênh lệch phát sinh, không phải số dư; sai nếu ví có số dư đầu kỳ hoặc bị migration). `balance_after` của dòng mới nhất mỗi ví là nguồn đúng. `// shortcut: nạp cả sổ ví vào RAM (prod 123 dòng), nâng lên DISTINCT ON khi >50k.`
   - **Deposits**: 2 query (trong kỳ; pending trước kỳ), merge theo `id`. `pending_days = status === "pending" ? floor((asOf - created_at)/86400000) : null`. `verified_by` là id → batch `prisma.user.findMany({ where: { id: { in } }, select: { id, name } })`, fallback raw.
   - **Orders**: `findAdminOrders` lọc `created_at.lte` → truyền `to = toExclusive - 1ms`; nếu `total >= 5000` → `AppError(400, "EXPORT_TOO_LARGE", ...)`; loop `limit: "100"`. `// shortcut: trần 5.000 đơn của tab Đơn hàng.` Không truyền `include_dev`.
   - **Receivables**: `Đã thu` = Σ `payments.applied_amount` với `paid_at < asOf`; `Còn lại` as-of; `Quá hạn`.
   - **Dataset giữ giá trị thô**; không format. `// shortcut: nạp cả kỳ vào RAM, nâng lên keyset khi >50k dòng.`
   - **Metadata**: host DB (`new URL(DATABASE_URL).hostname`), `dev_user_count`, không đưa connection string.

4. **`export-summary.ts`** — pure:
   - **KPI (chỉ `in_range`)**: số đơn, Σ total, Σ list price, giảm giá, đếm `payment_kind`, Σ credits, hồ sơ theo trường/giai đoạn, SLA.
   - **Kế toán — phát sinh trong kỳ**: deposits `in_range` theo status; thu theo `funding_parts.method`; số đơn lệch + tiền lệch; receivables trong kỳ; discounts.
   - **Kế toán — tồn đến hết kỳ**: **số dư ví (snapshot, không Σ phát sinh)**; deposits pending trước kỳ (số + tiền); Σ công nợ còn lại as-of; số khoản quá hạn.
   - **Đối chiếu**: `nạp verified − Σ withdrawal = số dư ví` (chênh lệch hiển thị; prod user thật = 0).

## Acceptance

- `parseExportRange({ preset: "this_month" })` hôm nay 2026-12-15 VN → `from = 2026-11-30T17:00Z`, `toExclusive = 2026-12-31T17:00Z`.
- Không còn `count()` + `skip/take`; mỗi bảng 1 query (trừ deposits 2 query, users batch, dev count).
- **Prod user thật**: 11 deposit `pending` (599.200đ, 3 khoản >30 ngày) xuất hiện với `Kỳ = "Tồn trước kỳ"`.
- **3 số tách biệt**: doanh thu 1.266.600đ (22 đơn) · tiền đã thu 1.387.600đ (24 verified) · **số dư ví snapshot 121.000đ** (12 ví, 2 ví ≠ 0); đối chiếu `1.387.600 − 1.266.600 = 121.000`.
- Không row nào có `is_dev=true` trong dataset (assert bằng cách đếm lại sau khi lọc).
- Không có chuỗi ISO UTC nào đi thẳng vào workbook.
- Xoá 5 hàm export cũ sau khi `lsp references` xác nhận không còn caller.

## Verification

```bash
cd apps/api && bun run check-types
```

Test fixture thuần ở phase 4, gồm 1 user dev để chắc chắn bị loại.

---
phase: 4
title: "Test và xác minh"
status: completed
priority: P1
effort: 4h
dependencies: [3]
---

# Phase 4 — Test và xác minh

## Goal

Khoá hành vi bằng test nhanh: kỳ VN, nhãn, tổng hợp, cấu trúc workbook, `sections`, ZIP + manifest, CSV header/injection. Phase 5 mở rộng lên 9 sheet và thêm test phễu.

## Files

| File | Thay đổi |
|---|---|
| `apps/api/src/shared/infrastructure/tests/case-list-export.test.ts` | viết lại theo API mới + test ZIP/sections |
| `apps/api/src/shared/infrastructure/tests/admin-export-workbook.test.ts` | **mới**: build workbook + ZIP từ fixture, load lại kiểm |

Không thêm test phụ thuộc DB thật; fixture là object thuần.

## Steps

1. **Cập nhật test cũ** (`case-list-export.test.ts`):
   - Bỏ import `EXPORT_MAX_ROWS` và test "row cap is explicit".
   - `parseExportResource` 5 + `receivables`; `users` → 400.
   - CSV rỗng: monkeypatch `prisma.case.findMany` trả `[]`, gọi `exportCsvUseCase("cases", parseExportRange({ preset: "all" }))`, assert BOM + header `id,case_code,` + đúng 1 dòng.
   - `parseExportRange`: `this_month` với `Date.now` giả lập 2026-12-15T10:00+07 → `from = 2026-11-30T17:00Z`, `toExclusive = 2026-12-31T17:00Z`; `from=2026-12-01&to=2026-12-31`; `from > to` → 400.
   - `label()`: giá trị lạ trả raw; `undefined` trả `""`.
   - `parseSections`: `undefined`/`"all"` → đủ; `"sales,cases"` → 2; `"bogus"` → `AppError` 400; chuỗi rỗng `""` → 400.

2. **Test mới** `admin-export-workbook.test.ts`:
   - Fixture `ExportDataset` tối thiểu: 2 cases, 2 orders (1 `wallet` có `funding_parts=[{method:"auto",amount:49000,...}]`, 1 `paylater` có receivable), 1 order_item, 1 deposit verified trong kỳ, **1 deposit `pending` tạo trước kỳ (`in_range:false`)**, 1 wallet_tx, **1 receivable tạo trước kỳ còn nợ + 1 payment có `paid_at` sau `asOf`**, 1 discount; **thêm 1 bộ row của user `is_dev=true` mà fixture builder phải bỏ**.
   - `buffer = await buildAdminWorkbook(fixture, meta, allSections)`; assert `ArrayBuffer`, `byteLength > 0`.
   - `wb = new Workbook(); await wb.xlsx.load(buffer)`.
   - Assert:
     - `wb.worksheets.map(w => w.name)` deep-equal 8 tên đúng thứ tự (phase 5: 9).
     - `sections=["sales"]` → đúng `["Đơn hàng","Chi tiết đơn","Từ điển"]`, không có sheet khác.
     - `Tổng hợp` có dòng **"Doanh thu (đơn đã thanh toán)"** là `number`; nhóm "Tồn đến hết kỳ" có số khoản nạp pending.
     - `Đơn hàng`: header "Mã đơn", `Tổng tiền` number, numFmt `#,##0`, `Đối soát = OK`.
     - `Nạp tiền`: dòng `Kỳ = "Tồn trước kỳ"` cho deposit pending, `Số ngày chờ` > 0; ngày `/^\d{4}-\d{2}-\d{2}$/`, giờ `/^\d{2}:\d{2}$/`.
     - `Công nợ`: `Đã thu` **không** gồm payment `paid_at >= asOf`; `Còn lại = amount_due - đã thu`.
     - `Từ điển` ≥ 30 dòng.
     - Không sheet nào chứa email/id user dev.
   - `computeExportSummary` pure: doanh thu, `payment_kind`, giảm giá, đơn lệch; deposit pending trước kỳ ở khối "Tồn", không ở "Phát sinh".

3. **Test ZIP (M4)**:
   - `zipBytes = await buildExportZip(fixture, meta)`; `const zip = await JSZip.loadAsync(zipBytes)`.
   - Entry đúng: `orders.csv`, `cases.csv`, `deposits.csv`, `transactions.csv`, `receivables.csv`, `dictionary.csv`, `manifest.json`.
   - `manifest.json` parse: `files[].name` khớp entry; `rows` khớp số dòng CSV; `sha256` khớp `createHash("sha256").update(csv).digest("hex")`.
   - CSV entry có BOM `\uFEFF`; header machine name; `=cmd` bị prefix `'`.
   - Dataset rỗng: vẫn đủ entry, CSV chỉ header, manifest rows 0.

4. **Query-shape test cho `is_dev`**:
   - Monkeypatch (restore `finally`): `case.findMany`, `deposit.findMany`, `walletTransaction.findMany`, `creditLedger.findMany`, `discountRedemption.findMany`, `receivable.findMany`, `order.findMany`, `user.count`.
   - Gọi `buildExportDataset(parseExportRange({ preset: "this_month" }))`.
   - Assert: `deposit` → `where.user.is_dev === false`; `walletTransaction.findMany` (mọi call) → `where.wallet.user.is_dev === false`, call balance có `created_at.lt`; `case` → `where.owner.is_dev === false`; `creditLedger` → `where.case.owner.is_dev === false`; `discountRedemption` → `where.user.is_dev === false`; `order` → `where.user.is_dev === false`.
   - `exportCsvUseCase("deposits", range)` cũng có filter.
   - Bỏ filter ở bất kỳ query nào → fail.

5. **Chạy**:

```bash
cd apps/api && bun test ./src/shared/infrastructure/tests/case-list-export.test.ts
cd apps/api && bun test ./src/shared/infrastructure/tests/admin-export-workbook.test.ts
cd packages/validation && bun run build && bun run test
bun run --filter nexus-platform-api check-types
```

6. **Xác minh thủ công trên UI**:
   - `bun run dev` → `/admin`, mọi tab đều có control xuất.
   - XLSX `all`: mở file, kiểm 8 sheet, freeze dòng 1, autofilter, tiền căn phải.
   - XLSX `sections=sales`: chỉ 3 sheet.
   - ZIP: giải nén, mở `manifest.json`, mở 1 CSV bằng Excel VN (không dồn cột, có BOM).
   - CSV `orders`: BOM, `item_service_types` còn `; `.
   - Đổi preset `Tháng trước` → filename + dữ liệu đổi.
   - Log có `adminId`, `format`, `sections`, `rows`.

## Acceptance

- Test pass; không chạm DB production.
- Query-shape fail nếu bỏ `is_dev:false` ở bất kỳ query dataset/CSV nào.
- Sections: `all` đủ sheet; subset đúng; unknown → 400.
- ZIP: entry + `manifest.json` + sha256 + BOM đúng.
- `check-types` API + validation pass.
- Prod user thật: 22 đơn / 19 hồ sơ / 35 deposit (24 verified, 11 pending); Σ `total_amount` = Σ dòng sheet; không row dev.
- Tháng 12: 11 nạp pending (599.200đ, 3 >30 ngày), nhãn `Tồn trước kỳ`; số dư snapshot **121.000đ**.
- Không còn `EXPORT_MAX_ROWS` / `findCasesExportPage` / `findOrdersExportPage`.

## Verification

```bash
cd apps/api && bun test ./src/shared/infrastructure/tests/case-list-export.test.ts
cd apps/api && bun test ./src/shared/infrastructure/tests/admin-export-workbook.test.ts
bun run --filter nexus-platform-api check-types
cd packages/validation && bun run build && bun run test
```

## Rollback

Không migration, không đổi dữ liệu. Revert commit là đủ.

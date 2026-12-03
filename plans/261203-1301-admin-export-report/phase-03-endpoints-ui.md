---
phase: 3
title: "Endpoint XLSX/sections/ZIP/CSV + UI xuất"
status: completed
priority: P1
effort: 4h
dependencies: [2]
---

# Phase 3 — Endpoint XLSX/sections/ZIP/CSV + UI xuất

## Goal

Ba endpoint rõ ràng thay `/exports?resource=`: workbook (có `sections`), ZIP toàn bộ, CSV từng bảng. UI chọn kỳ, chọn phần, xuất từ mọi tab admin.

## Files

Sửa:

| File | Thay đổi |
|---|---|
| `packages/validation/src/index.ts` | `ADMIN_EXPORT_RESOURCES` thêm `"receivables"`; thêm `ADMIN_EXPORT_PRESETS`, `AdminExportSectionsSchema` (dùng `ADMIN_EXPORT_SECTIONS` đã thêm ở phase 2); thay `AdminExportQuerySchema` bằng `AdminExportRangeSchema` |
| `apps/api/src/modules/admin/http/admin.controller.ts` | xoá `exportAdminDataHandler`; thêm `exportAdminWorkbookHandler`, `exportAdminZipHandler`, `exportAdminCsvHandler`; log `adminId` |
| `apps/api/src/modules/admin/http/admin.routes.ts` | `GET /exports/xlsx`, `GET /exports/zip`, `GET /exports/csv/:resource`; xoá `GET /exports` |
| `apps/api/src/modules/admin/application/export-admin-data.usecase.ts` | `exportWorkbookUseCase(range, sections, admin)`, `exportZipUseCase(range, admin)`, `exportCsvUseCase(resource, range)`; trả `{ body, filename, rows }` |
| `apps/web-1/app/admin/hooks/useAdminExport.ts` | thêm `preset`, `sections`, `exportReport`, `exportZip`, `exportCsv`; giữ `filenameFromHeader` |
| `apps/web-1/app/admin/_components/AdminExportMenu.tsx` | `Select` kỳ + `Popover` chọn sections + menu Excel/ZIP/CSV |
| `apps/web-1/app/admin/page.tsx` | bỏ điều kiện `activeSection === "stats"` khi render `AdminExportMenu` |

## Steps

1. **Validation** (`packages/validation`):

```ts
export const ADMIN_EXPORT_RESOURCES = ["cases", "deposits", "transactions", "orders", "receivables"] as const;
export const ADMIN_EXPORT_PRESETS = ["this_month", "last_month", "this_quarter", "this_year", "all"] as const;
// ADMIN_EXPORT_SECTIONS + AdminExportSection: thêm ở phase 2, không khai báo lại.

export const AdminExportRangeSchema = z.object({
  preset: z.enum(ADMIN_EXPORT_PRESETS).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sections: z.string().optional(), // "all" | "summary,sales"
});
```

   - `parseSections` thật ở API (phase 2) để trả 400 `VALIDATION_ERROR` với section lạ.
   - Nhớ `bun run build` package này vì API đọc `dist`.

2. **Usecase**:
   - `exportWorkbookUseCase(range, sections, admin)`:
     `parseExportRange` → `buildExportDataset` → `computeExportSummary` → `buildAdminWorkbook(dataset, meta, sections)` → `{ body, filename, rows }`.
   - `exportZipUseCase(range, admin)`: `buildExportZip(dataset, meta)` → `{ body: Uint8Array, filename, rows }`.
   - `exportCsvUseCase(resource, range)`: query đúng bảng theo range → `buildCsv` → `{ body: string, filename, rows }`.
   - Xoá `EXPORT_MAX_ROWS`, `EXPORT_BATCH_SIZE`, `countResource`, `fetchPage`, `iso`; `mapRow` sang `build-csv.ts`.
   - ZIP luôn toàn bộ resource (M4); không nhận `sections`.

3. **Controller**:
   - `exportAdminWorkbookHandler`: parse query → `sections = parseSections(q.sections)` → usecase; content type `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
   - `exportAdminZipHandler`: content type `application/zip`; filename `nexus-export-...zip`; `Cache-Control: no-store, private`.
   - `exportAdminCsvHandler`: `text/csv; charset=utf-8`.
   - Log: `adminId, format, sections, rows, preset/from/to`.
   - XLSX/ZIP `body` dùng `ArrayBuffer`/`Uint8Array<ArrayBuffer>`, không `Buffer`.

4. **Routes**:

```ts
adminRouter.get("/exports/xlsx", exportAdminWorkbookHandler);
adminRouter.get("/exports/zip", exportAdminZipHandler);
adminRouter.get("/exports/csv/:resource", exportAdminCsvHandler);
```

5. **Hook** `useAdminExport.ts`:
   - `preset` state (`this_month`), `sections` state (`string[]`, default all).
   - `exportReport()` → `GET /admin/exports/xlsx`, `params: { preset, sections: sections.join(",") }`.
   - `exportZip()` → `GET /admin/exports/zip`, `params: { preset }`.
   - `exportCsv(resource)` → `GET /admin/exports/csv/${resource}`, cùng preset.
   - `download(response, fallbackName)` dùng chung; đọc lỗi Blob → JSON; `isExporting` giữ.

6. **Menu** `AdminExportMenu.tsx`:
   - `Select` 5 preset ("Tháng này", "Tháng trước", "Quý này", "Năm nay", "Tất cả").
   - `Popover` "Chọn phần" với `Checkbox.Group` 4 nhóm: Tổng hợp / Kinh doanh (đơn) / Kế toán (nạp–ví–nợ) / Hồ sơ; mặc định chọn tất cả. Phase 5 thêm "Phễu".
   - Menu:
     - `Báo cáo đầy đủ (XLSX)` → `exportReport()` với sections hiện tại.
     - `Toàn bộ trong 1 file (ZIP)` → `exportZip()`.
     - `Menu.Divider`.
     - `Menu.Label "CSV (raw)"`; 5 item resource (`receivables` label "Công nợ (receivables)").
   - Không modal; popover đủ. Phase 5 thêm popover "Số liệu kênh" cạnh nút xuất.

7. **`page.tsx`**: `{<AdminExportMenu />}` bỏ điều kiện `activeSection === "stats"`. Kiểm tra header không tràn (admin desktop-only).

## Acceptance

- `GET /exports/xlsx?preset=this_month` → 200, filename `nexus-bao-cao-2026-12-01_2026-12-31_all.xlsx`.
- `GET /exports/xlsx?preset=this_month&sections=sales` → workbook chỉ có `Đơn hàng`, `Chi tiết đơn`, `Từ điển`.
- `GET /exports/xlsx?sections=bogus` → 400 `VALIDATION_ERROR`.
- `GET /exports/zip?preset=this_month` → 200 `application/zip`, filename `nexus-export-2026-12-01_2026-12-31.zip`.
- `GET /exports/csv/orders?preset=last_month` → 200, BOM, header machine name.
- `resource` sai → 400; `from > to` → 400.
- Xuất từ tab Đơn hàng/Hồ sơ/Người dùng đều có nút; đổi preset rồi xuất đúng kỳ.
- Log có `adminId`, `format`, `sections`, `rows`, preset.

## Verification

```bash
cd packages/validation && bun run build
cd apps/api && bun run check-types
```

Manual: bấm từng mode, mở XLSX bằng Excel, giải nén ZIP kiểm `manifest.json`.

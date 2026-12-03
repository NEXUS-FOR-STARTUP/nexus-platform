---
phase: 2
title: "Workbook XLSX (sections) + ZIP toàn bộ + CSV raw"
status: completed
priority: P1
effort: 7h
dependencies: [1]
---

# Phase 2 — Workbook XLSX (sections) + ZIP toàn bộ + CSV raw

## Goal

- Workbook XLSX 8 sheet, lọc theo `sections` (M2).
- ZIP "toàn bộ trong 1 file": các CSV raw + `dictionary.csv` + `manifest.json` (M4).
- CSV từng resource (M3, giữ).
- Trả **`ArrayBuffer`/`Uint8Array`** để Hono `c.body` typecheck.

Phase 5 thêm sheet `Phễu chuyển đổi` + CSV `channel_metrics` vào cả 3 mode.

## Dependency

```bash
cd apps/api && bun add exceljs jszip
```

`exceljs@4.4.0` đã dùng ở `apps/web-1/app/dashboard/case/[id]/_components/finance/export-finance-xlsx.ts` — cùng version. `jszip` cho M4.

## Files

Tạo:

| File | Nội dung |
|---|---|
| `export/build-workbook.ts` | `buildAdminWorkbook(dataset, meta, sections): Promise<ArrayBuffer>` |
| `export/build-csv.ts` | `buildCsv(resource, rows): string` (dùng `csv-serialize.ts`) |
| `export/build-zip.ts` | `buildExportZip(dataset, meta): Promise<Uint8Array>` |
| `export/export-sections.ts` | `ADMIN_EXPORT_SECTIONS`, map section → sheet, `parseSections` |

Sửa:
- `packages/validation/src/index.ts`: thêm `ADMIN_EXPORT_SECTIONS`, `AdminExportSection` (nguồn duy nhất; API import).
- `export-admin-data.usecase.ts` → `exportWorkbookUseCase(range, sections, admin)` / `exportZipUseCase(range, admin)` / `exportCsvUseCase(resource, range)`; xoá `EXPORT_MAX_ROWS`, `EXPORT_BATCH_SIZE`, `HEADERS` cũ.
- `csv-serialize.ts` giữ nguyên.

## Steps

1. **Enum + sections** — thêm enum vào `packages/validation/src/index.ts` (nguồn duy nhất):

```ts
export const ADMIN_EXPORT_SECTIONS = ["summary", "sales", "accounting", "cases"] as const; // phase 5 thêm "funnel"
export type AdminExportSection = (typeof ADMIN_EXPORT_SECTIONS)[number];
```

`export/export-sections.ts` chỉ import enum, giữ map/parse:

```ts
import { ADMIN_EXPORT_SECTIONS, type AdminExportSection } from "@repo/validation";

export type ExportSection = AdminExportSection;

export const SECTION_SHEETS: Record<ExportSection, string[]> = {
  summary: ["Tổng hợp"],
  sales: ["Đơn hàng", "Chi tiết đơn"],
  accounting: ["Nạp tiền", "Giao dịch ví", "Công nợ"],
  cases: ["Hồ sơ"],
  // funnel: ["Phễu chuyển đổi"] — phase 5
};

export function parseSections(raw: string | undefined): ExportSection[] {
  if (!raw || raw === "all") return [...ADMIN_EXPORT_SECTIONS];
  // split ",", validate enum, unknown -> AppError 400
}
```

- `Từ điển` **luôn** có, bất kể sections.
- Sections chỉ lọc **sheet XLSX**; **không** lọc dataset (Tổng hợp cần orders/deposits) và **không** lọc ZIP (ZIP luôn đủ resource). `// shortcut: build đủ dataset rồi lọc sheet; tối ưu query theo section khi >50k dòng.`

2. **Kiểu trả về** — copy `Buffer` sang `ArrayBuffer`:

```ts
const buf = await wb.xlsx.writeBuffer();          // Buffer
const out = new ArrayBuffer(buf.byteLength);
new Uint8Array(out).set(buf);
return out;                                        // Hono Data chấp nhận
```

ZIP: `jszip.generateAsync({ type: "uint8array" })` → `Uint8Array`; Hono `Data` nhận `Uint8Array<ArrayBuffer>` — nếu typecheck than phiền, copy sang `ArrayBuffer` như trên.

3. **Helper sheet**:

```ts
import { Workbook } from "exceljs";

const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDEFF2" } } as const;

type Column = { header: string; width: number; money?: boolean };

function addTableSheet(wb: Workbook, name: string, columns: Column[], rows: (string | number)[][]) {
  const ws = wb.addWorksheet(name);
  ws.addRow(columns.map((c) => c.header));
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = HEADER_FILL;
  ws.views = [{ state: "frozen", ySplit: 1 }];
  for (const row of rows) ws.addRow(row);
  columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width;
    if (c.money) ws.getColumn(i + 1).numFmt = "#,##0";
  });
  if (rows.length > 0) {
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: columns.length } };
  }
  return ws;
}
```

4. **Sheet `Tổng hợp`** (không dùng `addTableSheet`):
   - A1 `BÁO CÁO NEXUS` bold 14.
   - Metadata: Kỳ · Tạo lúc (VN) · Người tạo · Nguồn dữ liệu · Số đơn · Số hồ sơ · **Số user dev bị loại** · Ghi chú "không gồm tài khoản dev".
   - Mỗi section từ `computeExportSummary`: dòng tiêu đề bold + fill, rồi cặp `[nhãn, giá trị]`; tiền là **số** numFmt `#,##0`.
   - Nhãn KPI dùng **"Doanh thu (đơn đã thanh toán)"**, không dùng "Tổng thu".
   - Width A 44, B 18.

5. **7 sheet còn lại**:

| Sheet | money cols | Ghi chú |
|---|---|---|
| Đơn hàng | Tổng tiền, Giá niêm yết, Giảm giá | `Nguồn tiền = funding_parts.map(p => p.label).join(" + ") || "—"`; `Đối soát = OK | Lệch: <reason>` |
| Chi tiết đơn | Đơn giá, Thành tiền | `service_type` raw nếu không có map tên |
| Nạp tiền | Số tiền | cột đầu `Kỳ` = `Trong kỳ` / `Tồn trước kỳ` theo `row.in_range`; `Số ngày chờ` chỉ có với `pending`; `Người duyệt` = tên đã join, fallback id; sort: trong kỳ mới nhất trước, backlog pending cũ nhất trước |
| Giao dịch ví | Số tiền, Số dư trước, Số dư sau | giữ dấu âm |
| Công nợ | Phải thu, Đã thu, Còn lại | cột `Kỳ`; `Quá hạn` = Có/Không theo `due_at < asOf && còn lại > 0` |
| Hồ sơ | Giá gói | `Số lượt đã cấp` = Σ credit theo case; `Số đơn` = distinct `reference_id` |
| Từ điển | — | từ `COLUMN_DICTIONARY`; luôn có |

- Thứ tự sheet: theo `SECTION_SHEETS` + `Từ điển` cuối.
- Sections bỏ sheet nào thì **không tạo** sheet đó (không tạo sheet rỗng).

6. **ZIP (M4)** — `buildExportZip(dataset, meta)`:
   - Entry: `orders.csv`, `cases.csv`, `deposits.csv`, `transactions.csv`, `receivables.csv`, `dictionary.csv`, `manifest.json`.
     Phase 5 thêm `channel_metrics.csv`.
   - CSV dùng `buildCsv` (BOM + injection guard), header machine name.
   - `manifest.json`:

```json
{
  "generated_at": "2026-12-03T10:00:00+07:00",
  "range": { "from": "2026-12-01", "to": "2026-12-31", "label": "Tháng 12/2026" },
  "files": [{ "name": "orders.csv", "rows": 22, "sha256": "..." }],
  "schema_version": 1,
  "app_version": "0.1.0"
}
```

   - `sha256` tính trên `Buffer.from(csv)`, dùng `node:crypto`.
   - Không đưa PII vào manifest (chỉ tên file, row count, hash).

7. **Ngày**: mọi cột ngày trong XLSX dùng `formatVnDay`/`formatVnTime` (chuỗi). Không ghi `Date` vào cell.
   `// shortcut: ngày là text; đổi sang serial + numFmt nếu cần lọc theo giờ trong Excel.`

8. **`buildCsv.ts`**: giữ `mapRow` cho `cases|deposits|transactions|orders`; thêm `receivables`, `channel_metrics` (phase 5), `dictionary`.
   - `item_service_types` nối `"; "` (bản đọc được ở sheet `Chi tiết đơn`).
   - `serializeCsvRow` giữ BOM + chặn `= + - @`.

9. **Filename ASCII**:
   - XLSX: `nexus-bao-cao-${from}_${to}_${sections}.xlsx` (`all` nếu đủ).
   - ZIP: `nexus-export-${from}_${to}.zip`.
   - CSV: `nexus-${resource}-${from}_${to}.csv`.

## Acceptance

- `buildAdminWorkbook` trả `ArrayBuffer` (`byteLength > 0`), `c.body` typecheck không cần cast.
- `sections=all` → 8 sheet; `sections=sales` → đúng `Đơn hàng`, `Chi tiết đơn`, `Từ điển`; unknown section → 400.
- Workbook: header bold + freeze + autofilter, tiền ô số `#,##0`, không có ISO UTC; label "Doanh thu (đơn đã thanh toán)".
- ZIP: entry đúng danh sách; `manifest.json` parse được, `sha256` khớp bytes từng CSV; CSV có BOM; không entry rỗng.
- CSV giữ header cũ, thêm receivables, có BOM, chặn `= + - @`.

## Verification

```bash
cd apps/api && bun run check-types
```

Phase 4 load lại buffer bằng `new Workbook().xlsx.load(buffer)` và ZIP bằng `JSZip.loadAsync`.

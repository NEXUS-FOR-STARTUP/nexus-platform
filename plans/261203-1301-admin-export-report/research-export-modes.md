# Research Report: Export modes & export config cho admin Nexus

**Thời điểm:** 2026-12-03 · **Phạm vi:** mode xuất dữ liệu, "toàn bộ trong 1 file", cách enterprise cấu hình export · **Không sửa code**

## Executive Summary

Nexus hiện chỉ có 1 mode: CSV raw của 4 bảng (`cases|deposits|transactions|orders`), không lọc kỳ, trần 10k, không có workbook.

Ngoài kia, pattern phổ biến là **tách "người đọc" và "máy đọc"**:

- Người đọc: **1 file XLSX nhiều sheet** (Superset, Zendesk), phản ánh filter hiện tại.
- Máy đọc: **CSV/JSONL**, hoặc **ZIP nhiều CSV + manifest** khi cần "toàn bộ trong 1 file" mà không vướng giới hạn Excel.
- Cấu hình: **preset/saved view** (định nghĩa sẵn bởi admin) + **column selection**; doanh nghiệp lớn thêm **async job + signed URL + download center** khi dữ liệu lớn.

Đề xuất cho Nexus: 5 mode (XLSX đầy đủ, XLSX theo nhóm, CSV từng bảng, ZIP toàn bộ + manifest, preset), **không làm async** ở quy mô hiện tại (44 user thật), nhưng đặt ngưỡng rõ để nâng cấp.

## Research Methodology

- Nguồn: 7 (3 search + 4 tài liệu đọc trực tiếp)
- Thời gian tài liệu: 2024–2026 (SaaSUI 2026-08, Superset docs hiện hành)
- Từ khoá: multi-sheet XLSX vs CSV ZIP, export presets, column selection, async export signed URL, Superset/Zendesk/Shopify/Stripe
- Ghi chú: Gemini CLI hết credit → fallback WebSearch (DuckDuckGo).

## Key Findings

### 1. Format: XLSX cho người, CSV/ZIP cho máy

- Superset: "Export Data to Excel" gộp **mọi chart của dashboard vào 1 workbook, mỗi chart 1 sheet**, tôn trọng filter hiện tại; có sheet `Export Summary` liệt kê chart lỗi/bị bỏ.
- Zendesk: nhiều report → **các tab trong cùng 1 file Excel**, giới hạn 50.000 dòng.
- Hướng dẫn SaaS: CSV cho tốc độ/portability; XLSX cho business user (format, nhiều sheet); JSONL/Parquet cho pipeline.
- Excel: tối đa **1.048.576 dòng/sheet**; nên có **sheet metadata** (filter, snapshot time, totals).

### 2. "Toàn bộ trong 1 file" có 2 nghĩa

| Cách | Ai dùng | Ưu | Nhược |
|---|---|---|---|
| 1 XLSX nhiều sheet | Kế toán, marketing | Mở ngay, có format, 1 file | Giới hạn dòng/sheet, nặng |
| 1 ZIP nhiều CSV + `manifest.json` | BI/IT | Không giới hạn dòng, máy đọc, checksum | Người thường phải giải nén |

Hướng dẫn export quy mô lớn khuyến nghị ZIP kèm `manifest.json` (tên file, row count, SHA-256, query metadata) và đặt tên `part_01of05` khi chia nhỏ.

### 3. Export config ngoài kia

- **Preset/saved view**: lưu column selection, sort, filter thành preset đặt tên; dùng lại cho báo cáo định kỳ (yeshbe, SaaSUI).
- **Admin-defined schema**: chọn giữa "pre-defined quick export" (cố định, nhanh, không linh hoạt) và "dynamic export" (user chọn cột) — SO khuyến nghị hybrid: preset + override.
- **Admin Columns / React-Admin**: cấu hình cột trước khi xuất; preset export dùng chung cho user.
- **Superset**: export theo quyền `can_export`, chạy dưới quyền user, mỗi query được access-check.
- **Shopify Bulk Operations**: async, trả `status`, file JSONL tải qua URL; **Stripe**: export customizations + pipeline định kỳ.

### 4. Async & giới hạn

- Superset: sync nếu tổng `row_limit ≤ EXCEL_EXPORT_SYNC_MAX_ROWS` (mặc định **100k**); vượt → Celery worker + object storage + link TTL 24h.
- Khuyến nghị chung: sync ≤ vài chục nghìn dòng; vượt → job nền, download center, link hết hạn, audit log.
- Bảo mật: chặn formula injection (`= + - @`), log ai xuất gì, link có TTL, không silent truncation.

## Đề xuất mode cho Nexus

| # | Mode | 1 file | Đối tượng | Nội dung |
|---|---|---|---|---|
| M1 | **XLSX đầy đủ** (default) | ✅ | Kế toán/marketing | 9 sheet: Tổng hợp, Đơn hàng, Chi tiết đơn, Nạp tiền, Giao dịch ví, Công nợ, Hồ sơ, Phễu, Từ điển |
| M2 | **XLSX theo nhóm** | ✅ | Người chỉ cần 1 phần | `sections=kpi|accounting|marketing|ops` → chỉ các sheet thuộc nhóm; vẫn 1 file |
| M3 | **CSV từng bảng** (giữ) | ❌ | BI nhanh | `csv/:resource`, raw |
| M4 | **ZIP toàn bộ** | ✅ | BI/IT | 6 CSV + `manifest.json` + `Từ điển.csv` + `metadata.json`; checksum, row count, kỳ |
| M5 | **Preset** | theo preset | Người xuất lặp lại | Lưu `format + range + sections + columns + locale`; seed 3 preset: Kế toán tháng, Marketing tháng, Toàn bộ |

Gợi ý UI: menu "Xuất dữ liệu" → `Báo cáo đầy đủ (XLSX)` · `Chọn phần…` · `CSV từng bảng` · `Toàn bộ (ZIP)` · `Preset của tôi`.

### Export config: 2 mức

**Mức 1 — static presets trong code (P0, không schema):** đủ cho 2 nhóm người dùng hiện tại; `sections` param đã cho M2.

**Mức 2 — DB profiles (P1, nếu cần):**

```prisma
model ExportProfile {
  id         String   @id @default(uuid())
  name       String
  owner_id   String?
  is_shared  Boolean  @default(false)
  format     String   // xlsx | zip | csv
  range_kind String   // this_month | last_month | custom
  sections   Json     // ["kpi","accounting"]
  columns    Json?    // {"orders": ["code","total"]} — chỉ cột trong whitelist
  created_at DateTime @default(now())
  updated_at DateTime @updatedAt
  @@index([owner_id])
  @@map("export_profiles")
}
```

- Chỉ admin tạo/sửa; `is_shared` cho preset dùng chung.
- Whitelist cột ở server; không cho SQL/field tự do → tránh PII ngoài ý muốn.
- Audit mỗi lần chạy: `adminId, profileId, format, sections, range, rows, bytes`.

### API shape

```
GET /api/admin/exports/xlsx?preset=this_month&sections=all
GET /api/admin/exports/xlsx?preset=this_month&sections=kpi,accounting
GET /api/admin/exports/zip?preset=this_month&sections=all
GET /api/admin/exports/csv/:resource
GET|POST /api/admin/export-profiles
POST /api/admin/exports/run { profileId }
```

- `sections` validate theo enum; `all` mặc định.
- ZIP build in-memory (`jszip`) ở quy mô prod; `// shortcut: đổi sang streaming khi >50k dòng.`
- `manifest.json`: `{ generated_at, range, sections, files: [{name, rows, sha256}], schema_version, app_version }`.
- Filename: `nexus-bao-cao-${from}_${to}_${sections}.xlsx` / `nexus-export-${from}_${to}.zip`.

### Ngưỡng nâng cấp async (chưa làm)

- Sync nếu `rows ≤ 50.000` và build `< 10s` (prod hiện 22 đơn).
- Vượt → `202 { jobId }`, worker ghi storage, link TTL 24h, download center. Theo pattern Superset/Shopify.
- Không làm bây giờ: YAGNI; ghi vào plan như "upgrade trigger".

## Comparative Analysis

| Tiêu chí | XLSX all | XLSX subset | CSV | ZIP all |
|---|---|---|---|---|
| Người đọc mở ngay | ✅ | ✅ | ⚠️ | ❌ |
| Nhiều bảng trong 1 file | ✅ | ✅ | ❌ | ✅ |
| Format/tiền/ngày | ✅ | ✅ | ❌ | ❌ |
| Giới hạn dòng | 1.048.576/sheet | same | ~none | none |
| Máy/BI đọc | ⚠️ | ⚠️ | ✅ | ✅ |
| Checksum/manifest | ❌ | ❌ | ❌ | ✅ |

## Implementation Recommendations

1. **P0 (thuộc plan hiện tại):** thêm `sections` param + M4 ZIP all + manifest; giữ M1/M3. Không schema.
2. **P1:** nếu user cần preset lặp lại → `export_profiles` + 3 preset seed; column selection giới hạn whitelist.
3. **P2:** async khi vượt ngưỡng; download center; link TTL.
4. **Luôn có:** metadata sheet/row, chặn formula injection, log audit, filename có kỳ, không silent truncation.

### Common pitfalls

- Chỉ xuất trang đang xem thay vì toàn bộ filter → mất dữ liệu.
- Trộn "doanh thu" với "tiền đã thu"/"số dư" trong 1 nhãn.
- ZIP không manifest → BI không biết schema/kỳ.
- Preset shared chứa PII ngoài phạm vi role.
- Build toàn bộ trong RAM khi dữ liệu lớn.

## Resources & References

- Superset — Exporting Dashboard Data to Excel: https://superset.apache.org/user-docs/using-superset/exporting-dashboard-data/
- Zendesk — Exporting dashboard tabs/reports: https://support.zendesk.com/hc/en-us/articles/4483481898266
- YeshBe — Designing Scalable CSV and Excel Exports for SaaS: https://yeshbe.com/blog/designing-scalable-csv-and-excel-exports-for-saas
- SaaSUI — Data Export & Download UX Patterns (2026): https://www.saasui.design/blog/saas-data-export-download-ux-patterns
- StackOverflow — Pre-defined quick export vs dynamic user-selected columns: https://stackoverflow.com/questions/79950852
- Shopify — BulkOperation: https://shopify.dev/docs/api/admin-graphql/latest/objects/BulkOperation
- Stripe — Data export customizations: https://docs.stripe.com/data/export-customizations

## Unresolved questions

1. "Toàn bộ trong 1 file" ưu tiên **XLSX** (người đọc) hay **ZIP CSV** (BI)? Đề xuất làm cả, default XLSX.
2. Có cần preset lưu DB ngay (P1) hay static presets đủ cho MVP?
3. Ngưỡng async chấp nhận 50k dòng hay thấp hơn?

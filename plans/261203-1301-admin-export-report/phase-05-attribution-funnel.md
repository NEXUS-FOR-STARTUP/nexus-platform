---
phase: 5
title: "Attribution kênh + phễu chuyển đổi (viewer → comment → signup → paid)"
status: dropped
priority: P1
effort: 8h
dependencies: [1, 2]
---

# Phase 5 — Attribution kênh + phễu chuyển đổi

> **Dropped 2026-12-03.** Không triển khai: `users` không có UTM/`signup_source` cho dữ liệu cũ, view/comment không có trong DB nên phải nhập tay — số liệu không đủ tin cậy để tự động đưa vào báo cáo.

## Goal

Trả lời 3 tỷ lệ theo từng kênh trong báo cáo xuất:

1. **Viewer → comment** = bình luận / lượt xem
2. **Comment → signup** = đăng ký (theo `signup_source`) / bình luận
3. **Free → paid** = user trong cohort có **gói trả phí** / tổng đăng ký (theo kênh)

Đồng thời nối phễu vào cả 3 mode: sheet XLSX, section `funnel`, và entry `channel_metrics.csv` trong ZIP.

## Hiện trạng (đã kiểm)

- `users` **không có** cột nguồn/UTM; signup không đọc `?utm_source` → **không thể** tách signup theo kênh cho dữ liệu cũ.
- View/comment nằm trên nền tảng, **không có trong DB** → **nhập tay theo tháng**. DB không đóng góp view/comment.
- `orders` **không có `paid_at`**; free/paid dùng định nghĩa có sẵn `get-admin-stats.usecase.ts:311`: free = `cases.package_id IS NULL OR = 'pkg_tf_free'`; paid = `package_id IS NOT NULL AND <> 'pkg_tf_free'`. Không tạo định nghĩa thứ hai.
- Prod trước deploy: `signup_source IS NULL` → báo cáo ghi `—`/`Không xác định`, không gán `direct`.

## Thay đổi schema (additive)

```prisma
model User {
  // ...
  signup_source String? // tiktok | facebook | other | direct | null
  signup_detail String? // utm_campaign hoặc ref
}

model ChannelMetric {
  id           String   @id @default(uuid())
  channel      String   // tên kênh tự do; không hardcode
  period_month String   // 'YYYY-MM'
  views        Int
  comments     Int
  note         String?
  created_at   DateTime @default(now())
  updated_at   DateTime @updatedAt

  @@unique([channel, period_month])
  @@index([period_month])
  @@map("channel_metrics")
}
```

Migration: `prisma migrate dev --create-only` rồi review SQL; chỉ ADD COLUMN/CREATE TABLE, cấm DROP. Không chạy `migrate dev` full trên DB remote.

## Steps

1. **Capture attribution**:
   - `apps/web-1/proxy.ts`: đọc `?utm_source` (chuỗi 1–32 ký tự `[a-z0-9_-]`), cookie `nx_src` 30 ngày; `?utm_campaign` → `nx_cmp`.
   - Form signup gửi `signup_source` = cookie/param; không có → `direct`.
   - `apps/api/src/auth.ts` → `additionalFields` khai báo `signup_source`, `signup_detail`.
   - Link: `?utm_source=<kênh>&utm_campaign=cp1`.

2. **API nhập số kênh**:
   - `GET /api/admin/channel-metrics?month=YYYY-MM` → các dòng của tháng.
   - `PUT /api/admin/channel-metrics` body `{ month, channel, views, comments, note? }` → upsert theo `@@unique`.
   - Validate: `month` `/^\d{4}-(0[1-9]|1[0-2])$/`; `channel` 1–32 ký tự; `views >= comments >= 0`; `role=admin`.
   - Không whitelist kênh.

3. **Dataset + sections + ZIP**:
   - `export-dataset.ts` thêm:
     - `signups`: `users` non-dev, `created_at` trong `[from, toExclusive)`; group theo `signup_source` (`null` → `"không xác định"`).
     - `paidUsersCohort`: user trong cohort có ≥1 case gói trả phí với `cases.created_at >= users.created_at AND < asOf`.
     - `revenueCohort`: Σ `orders.total_amount` của user trong cohort, `orders.created_at >= users.created_at AND < asOf`, `status='paid'`.
     - `firstPaidAt` để tính ngày đến gói trả phí đầu.
     - `channelMetrics`: `channelMetric.findMany({ where: { period_month } })`.
   - `export-summary.ts` tính tỷ lệ, mẫu số 0 → `null` → `—`.
   - **Sections**: thêm `"funnel"` vào `ADMIN_EXPORT_SECTIONS` (chỉ ở `packages/validation`) và `SECTION_SHEETS.funnel = ["Phễu chuyển đổi"]` trong `export-sections.ts`.
   - Sheet mỗi kênh 1 dòng + `Tổng`:
     `Kênh · Lượt xem · Bình luận · Viewer→comment · Đăng ký · Comment→signup · User trả phí · Free→paid · Doanh thu cohort · TB ngày đến gói trả phí`
   - Ghi chú: "View/comment nhập tay; đăng ký từ `signup_source`; free/paid theo `cases.package_id`; trước deploy ghi `—`".
   - Dictionary: "paid = ≥1 case `package_id` không null và ≠ `pkg_tf_free`".
   - Cập nhật `buildAdminWorkbook` lên 9 sheet và test 8 → 9.

4. **ZIP + CSV**:
   - `buildExportZip` thêm entry `channel_metrics.csv` (channel, period_month, views, comments) + hash/row trong manifest.
   - CSV resource thêm `channel_metrics` (6 resource) trong `buildCsv` + `parseExportResource`.

5. **UI**:
   - Popover "Số liệu kênh": chọn tháng → load kênh; thêm/sửa dòng (view, comment); nút "Lưu số kênh" (PUT) rồi xuất.
   - `Checkbox.Group` sections thêm "Phễu chuyển đổi".
   - Thiếu số → vẫn xuất, tỷ lệ `—`, cảnh báo.

## Acceptance

- Migration `--create-only` chỉ ADD COLUMN/CREATE TABLE; `prisma migrate diff` không DROP.
- Signup `?utm_source=tiktok` → `signup_source='tiktok'`; không param → `direct`; trước deploy → `null`.
- Fixture: kênh A 10.000 views, 200 comments, 20 signup, 2 user gói trả phí, doanh thu cohort 98.000đ → **2% · 10% · 10%**; TB ngày đúng.
- Cohort: user tạo trong kỳ mua sau kỳ (trước as-of) vẫn tính; user cũ mua trong kỳ không lọt cohort.
- Mẫu số 0 → `—`; không `NaN`/`Infinity`.
- `sections=funnel` → đúng `["Phễu chuyển đổi","Từ điển"]`; `sections=all` → 9 sheet.
- ZIP có `channel_metrics.csv`; manifest hash khớp.
- Kênh tên bất kỳ lưu/xuất đúng; tháng chưa nhập số vẫn xuất được.
- `check-types` + test pass.

## Risks

- "View" định nghĩa khác nhau giữa nền tảng; ghi nguồn + ngày nhập trong `note`.
- Attribution mất khi đổi thiết bị/xoá cookie (30 ngày) → comment→signup là **ước lượng dưới**.
- Số nhập tay lệch platform; không gọi API nền tảng.
- `signup_source` không backfill 44 user cũ; cohort cũ `—`.

---
title: "Xuất dữ liệu admin: báo cáo Excel theo kỳ (KPI + kế toán), ZIP toàn bộ, CSV raw"
description: "Workbook XLSX 9 sheet (chọn phần bằng sections), ZIP toàn bộ 1 file (CSV + manifest + checksum), CSV raw cho BI; bỏ trần 10k, bỏ offset pagination, lọc kỳ VN, nhãn tiếng Việt, loại tài khoản dev."
status: completed
priority: P2
effort: ~21h
branch: staging
tags: [feature, admin, api, export, xlsx, zip, bi, accounting, kpi]
blockedBy: []
blocks: []
created: 2026-12-03
---

# Xuất dữ liệu admin: XLSX + ZIP + CSV

## Overview

Hiện tại `GET /api/admin/exports?resource=` trả CSV của 4 bảng, không lọc kỳ, trần 10.000 dòng, header/giá trị raw. Không dùng được cho marketing/kế toán.

Plan thay bằng **4 mode** (M5 preset để sau):

| Mode | Endpoint | 1 file | Cho ai |
|---|---|---|---|
| **M1 XLSX đầy đủ** | `GET /exports/xlsx?preset=...` | ✅ 8 sheet (9 sau phase 5) | Kế toán/marketing |
| **M2 XLSX theo phần** | `GET /exports/xlsx?...&sections=sales,accounting` | ✅ | Người chỉ cần 1 nhóm |
| **M3 CSV từng bảng** | `GET /exports/csv/:resource` | ❌ | BI nhanh |
| **M4 ZIP toàn bộ** | `GET /exports/zip?preset=...` | ✅ CSV + `manifest.json` | BI/IT |

## Ba con số kế toán KHÔNG được lẫn

| Khái niệm | Công thức | Prod user thật (2026-12-03) |
|---|---|---:|
| **Doanh thu** (đơn đã thanh toán) | Σ `orders.total_amount` trong kỳ | 1.266.600đ / 22 đơn |
| **Tiền đã thu** (nạp đã duyệt) | Σ `deposits.amount` status `verified` trong kỳ | 1.387.600đ / 24 khoản |
| **Số dư ví còn lại** (nợ với khách) | snapshot `balance_after` mới nhất mỗi ví, as-of | **121.000đ** / 12 ví (2 ví ≠ 0) |
| Nạp chờ duyệt | Σ `deposits.amount` status `pending` | 599.200đ / 11 khoản |

Đối chiếu prod: 1.387.600 − 1.266.600 = **121.000**. Báo cáo ghi 4 dòng riêng, không cộng số dư vào doanh thu.

## Quyết định đã chốt

| Vấn đề | Chốt | Lý do |
|---|---|---|
| `payments` (CK mua hồ sơ) | **Không xuất, không xoá** | Prod: 0 dòng; docs `@deprecated — thay bởi deposits` |
| `wallet_topups` | Không xuất | Prod 0 dòng |
| **Tài khoản `is_dev`** | **Loại khỏi mọi mode** | 9/53 user dev tạo 50/72 đơn, 21/40 hồ sơ, 553,78tr/553,90tr số dư ví, 1,11 tỷ nạp pending |
| Trần dòng | **Bỏ** `EXPORT_MAX_ROWS` | Prod nhỏ; trần chặn vĩnh viễn khi vượt 10k |
| Pagination export | **Bỏ offset**, query 1 lần theo kỳ | Tránh trùng/thiếu khi insert đồng thời |
| **M2 sections** | `summary\|sales\|accounting\|cases\|funnel`; `all` mặc định; `Từ điển` luôn có | Mỗi người chỉ cần 1 phần; cùng 1 file |
| **M4 ZIP** | 6 CSV + `dictionary.csv` + `manifest.json` (row count, sha256, kỳ, schema version) | "Toàn bộ trong 1 file" cho máy; không giới hạn 1.048.576 dòng/sheet |
| **M5 preset (sau)** | Chưa làm; ghi hướng `export_profiles` | YAGNI ở giai đoạn này |
| KPI vs kế toán | 2 khối trong `Tổng hợp` | Yêu cầu người dùng |
| Đơn vị KPI | 1 dòng `orders` = 1 đơn | `credit_ledgers` là số lượt |
| Format người đọc | XLSX | CSV VN dễ dồn cột; ngày thành text |
| Format máy | CSV header machine name, UTF-8 BOM | Giữ hợp đồng cột |
| Múi giờ | `Asia/Ho_Chi_Minh` (UTC+7, không DST) | Tránh lệch ngày 00:00–07:00 |
| Ngày trong Excel | Chuỗi `yyyy-mm-dd` + `HH:mm` | Tránh Excel đổi múi giờ; vẫn sort/pivot |
| Tiền | Ô số + numFmt `#,##0` | Không phải chuỗi |
| Khoản tồn | Bao gồm ngoài kỳ nếu còn mở (pending deposit, receivable) | 11 khoản chờ, 3 >30 ngày |
| Số dư ví | **Snapshot** `balance_after` mới nhất mỗi ví as-of | Σ phát sinh ≠ số dư |
| **Phễu kênh** | View/comment nhập tay/tháng; signup gắn `signup_source`; free/paid theo `cases.package_id` | DB không có view/comment; không tạo định nghĩa free/paid thứ hai |
| Kỳ `channel_metrics` | `period_month String 'YYYY-MM'` | Tránh lỗi múi giờ |
| Tên kênh | `String` tự do, admin nhập | Không hardcode 2 kênh |
| PII | Chưa tách role (1 role `admin`); audit `adminId` | Ghi risk |

## Dữ liệu đã kiểm (2026-12-03)

### Production — SSH read-only `root@180.93.34.197` → `docker exec nexus-db psql`

| Bảng | Tổng (gồm dev) | **Chỉ user thật** | Mới nhất |
|---|---:|---:|---|
| users | 53 | 44 (9 dev) | — |
| cases | 40 | **19** | 2026-12-01 |
| orders | 72 (all paid) | **22 / 1.266.600đ** | 2026-12-01 |
| order_items | 74 | **24** | 2026-12-01 |
| deposits | 76 | **35**: 24 verified 1.387.600đ · 11 pending 599.200đ | 2026-12-01 |
| wallet_transactions | 123 | **46**, net **+121.000đ** | 2026-12-01 |
| credit_ledgers | 135 | **48** | 2026-12-01 |
| payments | **0** | 0 | — |
| receivables | **0** | 0 | — |
| wallet_topups | **0** | 0 | — |

- Số dư ví (snapshot): 12 ví có giao dịch, **2 ví còn tiền**, tổng **121.000đ**.
- Dev: 50/72 đơn (3.770.000đ), 21/40 hồ sơ, 19 verified + 20 pending deposit (1.109.737.998đ), 77/123 wallet tx (553.777.190đ).
- Pending >30 ngày: tổng 23, **user thật 3**.
- `users` không có `signup_source`; `orders` không có `paid_at`.

### Dev local

36 cases / 38 orders / 37 deposits / 63 wallet tx / 3 receivables / 14 payments. Có `migration`/`adjustment` để test nhãn.

## Kiến trúc

```
GET /exports/xlsx?preset=&sections=   -> workbook 8 sheet (phase 5: 9)
GET /exports/zip?preset=              -> zip: 5-6 CSV + dictionary + manifest.json
GET /exports/csv/:resource?preset=    -> CSV raw 1 bảng
GET|PUT /channel-metrics?month=       -> view/comment theo kênh (phase 5)
        │
        ├── export/export-range.ts      kỳ VN, format ngày
        ├── export/export-sections.ts   section -> sheet
        ├── export/export-labels.ts     nhãn VN + dictionary
        ├── export/export-dataset.ts    query 1 lần/bảng, loại is_dev, snapshot số dư
        ├── export/export-summary.ts    KPI + kế toán + phễu (pure)
        ├── export/build-workbook.ts    exceljs -> ArrayBuffer
        ├── export/build-csv.ts         CSV + BOM + injection guard
        └── export/build-zip.ts         jszip + manifest + sha256
```

## Định nghĩa cột

### Sheet `Tổng hợp`
Metadata: Kỳ · Tạo lúc (VN) · Người tạo · Nguồn dữ liệu · Số đơn · Số hồ sơ · Số user dev bị loại · Ghi chú "không gồm tài khoản dev".

Khối A — Kinh doanh/KPI (trong kỳ, user thật):
Tổng đơn · Tổng giá niêm yết · Tổng giảm giá · **Doanh thu (đơn đã thanh toán)** · Đơn ví · Đơn trả sau · Đơn miễn phí · Số lượt đã cấp · Tổng hồ sơ · Hồ sơ theo trường · Hồ sơ theo giai đoạn · Hồ sơ quá hạn SLA.

Khối B — Kế toán:
- **Phát sinh trong kỳ**: **Tiền đã thu (nạp đã duyệt)** · nạp chờ · nạp từ chối · thu tự động SePay · thu ảnh CK · thu hoàn tiền · thu khác · số đơn lệch + tiền lệch · mã giảm giá đã dùng.
- **Tồn đến hết kỳ (as-of)**: **Số dư ví còn lại (nợ với khách)** · nạp pending trước kỳ · công nợ còn lại · số khoản quá hạn.
- **Đối chiếu**: `nạp duyệt − chi tiêu = số dư ví` (0 là khớp).

### Sheet `Đơn hàng`
Mã đơn · Ngày · Giờ · Người mua · Email · Tổng tiền · Giá niêm yết · Giảm giá · Mã giảm giá · Hình thức · Nguồn tiền · Số lượt · Hồ sơ · Công nợ · Trạng thái · Đối soát.

### Sheet `Chi tiết đơn`
Mã đơn · Dịch vụ · Gói · Số lượng · Đơn giá · Thành tiền.

### Sheet `Nạp tiền`
Kỳ (`Trong kỳ`/`Tồn trước kỳ`) · Mã nạp · Ngày · Giờ · Người nạp · Email · Số tiền · Nội dung CK · Trạng thái · **Số ngày chờ** · Người duyệt · Nguồn xác minh · Mã GD ngân hàng · Ghi có lúc.

### Sheet `Giao dịch ví`
Ngày · Giờ · Người dùng · Email · Loại · Số tiền · Số dư trước · **Số dư sau** · Nguồn · Tham chiếu.

### Sheet `Công nợ`
Kỳ · Mã · Khách · SĐT · Email · Hồ sơ · Phải thu · Đã thu (đến hết kỳ) · Còn lại (as-of) · Hạn · Quá hạn · Lý do · Trạng thái. Prod 0 dòng.

### Sheet `Hồ sơ`
Mã hồ sơ · Nhóm · Trường · Chủ hồ sơ · Email · Gói · Giá gói · Giai đoạn · Trạng thái nội bộ · Thanh toán · Supporter · Số lượt đã cấp · Số đơn · Ngày tạo · Cập nhật · Deadline · Hạn SLA · Quá hạn SLA.

### Sheet `Phễu chuyển đổi` (phase 5)
Kênh · Lượt xem · Bình luận · **Viewer→comment** · Đăng ký · **Comment→signup** · User trả phí · **Free→paid** · Doanh thu cohort · TB ngày đến gói trả phí.
- `signups` = users non-dev trong kỳ, group `signup_source`; `null` → "không xác định", không gộp `direct`.
- `paid` = cohort user có ≥1 case `package_id` không null và ≠ `pkg_tf_free`, `cases.created_at >= users.created_at AND < asOf`.
- Mẫu số 0 → `—`; kênh tự do.

### Sheet `Từ điển`
Sheet · Cột · Field DB · Kiểu · Mô tả · Ghi chú. Luôn có, kể cả M2 subset.

### ZIP `manifest.json`
`generated_at` · `range` · `files[{name, rows, sha256}]` · `schema_version` · `app_version`. Không chứa PII.

## Phases

| Phase | Name | Status |
|---|---|---|
| 1 | [Dataset + kỳ + nhãn](./phase-01-dataset-range-labels.md) | Completed |
| 2 | [Workbook XLSX (sections) + ZIP + CSV](./phase-02-workbook-csv.md) | Completed |
| 3 | [Endpoint XLSX/ZIP/CSV + UI](./phase-03-endpoints-ui.md) | Completed |
| 4 | [Test + xác minh](./phase-04-tests-verify.md) | Completed |
| 5 | [Attribution kênh + phễu (9 sheet)](./phase-05-attribution-funnel.md) | Dropped |

Phase 5 bỏ: không có UTM/`signup_source` cho dữ liệu cũ, view/comment phải nhập tay — không đủ tin cậy để đưa vào báo cáo tự động.

M5 (preset lưu DB) **chưa lên phase**; hướng dẫn ở `research-export-modes.md`.

## Cross-Plan Dependencies

| Relationship | Plan | Ghi chú |
|---|---|---|
| none (code đã land) | [261129-1600-admin-order-reconciliation](../261129-1600-admin-order-reconciliation/plan.md) | Commit `13a97656`, `c449404e`, `385d0dc5`; export tái dùng `listAdminOrdersUseCase` |
| none | [261107-1500-first-purchase-discount](../261107-1500-first-purchase-discount/plan.md) | Đọc `orders.metadata_json.discount_code` qua `readOrderMeta` |

## Không làm (YAGNI)

- Không async job/download center: prod 44 user thật; ngưỡng nâng cấp `>50k dòng hoặc >10s`.
- Không `export_profiles` (M5) trong plan này.
- Không đổi Prisma schema ngoài phase 5.
- Không xoá `AdminPaymentVerificationTable` / `useAdminPayments`.
- Không export `payments`, `wallet_topups`.
- Không `include_dev`.
- Không role scoping mới; chỉ audit `adminId`.
- Không xuất doanh thu theo hồ sơ.
- Không gọi API TikTok/Facebook.
- Không backfill `signup_source`.
- Không hardcode kênh; không lưu view/comment bằng `DateTime`.
- Không tối ưu query theo section (build đủ dataset rồi lọc sheet).

## Acceptance Criteria

1. `GET /exports/xlsx?preset=this_month` → `.xlsx`, 8 sheet (9 sau phase 5), header tiếng Việt, freeze + autofilter, tiền ô số, ngày VN.
2. `sections` lọc đúng sheet; `Từ điển` luôn có; unknown → 400.
3. `GET /exports/zip` → `.zip` gồm 5 CSV (+`channel_metrics` phase 5) + `dictionary.csv` + `manifest.json`; sha256 khớp; BOM.
4. `GET /exports/csv/:resource` chạy 5 resource (+`channel_metrics`); header machine name; injection guard.
5. Bỏ `EXPORT_MAX_ROWS` + `skip/take`.
6. Kỳ mặc định tháng hiện tại VN; `from`/`to` override; `from > to` → 400.
7. Không row `is_dev=true` trong mọi mode (fixture + prod + query-shape test).
8. Prod: 11 nạp pending (599.200đ, 3 >30 ngày) nhãn `Tồn trước kỳ`; số dư snapshot 121.000đ; doanh thu 1.266.600đ; đã thu 1.387.600đ; đối chiếu 0.
9. Phễu: 10.000 views/200 comments/20 signup/2 paid → 2% · 10% · 10%; mẫu số 0 → `—`; cohort đúng; kênh tự do.
10. UI: preset + sections + ZIP + CSV ở mọi tab admin; phase 5 thêm popover kênh.
11. `check-types` + test pass; `Tổng thu` không dùng làm nhãn.

## Risks

- Dev chiếm phần lớn prod; sót 1 query là sai.
- Số dư ≠ doanh thu; phải snapshot.
- Attribution mất khi đổi thiết bị/xoá cookie; view definition khác nhau.
- Cohort free→paid dựa `cases.package_id`; mua trực tiếp không tạo case sẽ không tính.
- ZIP build trong RAM (`jszip`); prod nhỏ OK, `>50k` đổi streaming.
- `sha256` manifest phải tính trên đúng bytes CSV trước khi nén.
- Migration phase 5 additive; cấm `migrate dev` full remote.
- `exceljs` CJS; `c.body` nhận `ArrayBuffer`/`Uint8Array<ArrayBuffer>`.
- `findAdminOrders` cap 5.000; chặn rõ nếu vượt.
- Chưa tách quyền: mọi `role=admin` tải PII.

---
title: "Admin quản lý đơn hàng + đối soát nguồn tiền (read-only)"
description: "Thêm tab Đơn hàng cho admin: liệt kê/lọc/tìm đơn, drill-down tới lượt đã cộng, sổ ví và phân bổ tiền theo phương thức nạp (tự động SePay / ảnh chuyển khoản) bằng FIFO credit theo thời gian, đối chiếu balance_before/balance_after. Không thêm thao tác ghi."
status: pending
priority: P2
effort: ~18h
branch: staging
tags: [feature, admin, backend, api, frontend, wallet, reconciliation]
blockedBy: []
blocks: []
created: 2026-11-29
---

# Admin quản lý đơn hàng + đối soát nguồn tiền

## Overview

Hiện admin chỉ có: duyệt nạp tiền (`/admin?tab=payments`), trả sau (`/api/admin/receivables`), thống kê tổng hợp và CSV export. Không có màn hình xem đơn hàng — không trả lời được "đơn này mua mấy lượt, tiền từ đâu, có đối soát được không".

Plan này thêm **một tab đọc** (không ghi) để trả lời đúng câu đó, dựa trên dữ liệu sự thật trong DB:
- số lượt: `credit_ledgers` theo `reference_id = order.id` (KHÔNG dùng `order_items.quantity`).
- nguồn tiền: FIFO credit ví theo `(created_at, id)`, đối chiếu `balance_before/balance_after` để phát hiện lệch; không dùng "deposit gần nhất", không chỉ dùng giao khoảng số dư.

## Quyết định đã chốt

| Vấn đề | Chốt | Lý do |
|---|---|---|
| Thao tác ghi (hủy/hoàn đơn) | **Không** | Hoàn tiền thuộc case machine (`refundAll`, `refundRemainingCredit`) và `settle-refund.ts`; order không có usecase refund |
| Đơn vị đếm | `orders` row = 1 lần trừ ví | chuyển khoản chỉ là nguồn tiền, 1 chuyển khoản → N đơn |
| Số lượt | `credit_ledgers` (type `purchase`, `reference_id = order.id`) | `order_items.quantity` không phản ánh lượt khi dòng bị tách do discount |
| "Nguồn tiền" | Chỉ phương thức nạp: `auto` (SePay) / `manual` (ảnh) | trả sau là hình thức thanh toán, hoàn tiền là nghiệp vụ case — không phải nguồn |
| Đối soát | 100% phần tiền của đơn đến từ credit `deposit` có `bank_transaction_id` | đúng tiêu chí vận hành: chỉ SePay mới truy được sao kê |
| Phân bổ | FIFO credit theo `(created_at, id)` chạy trong **TS thuần** trên ledger của ví; đối chiếu `balance_before/balance_after` sau mỗi dòng | giao khoảng số dư đơn thuần SAI khi số dư quay về giá trị cũ (prod: kimchi lệch 98,000 thay vì 49,000); FIFO cho mismatch = 0 trên 55 đơn; SQL self-join từng treo 300s, ledger prod chỉ ~89 dòng |
| Phạm vi UI | Tab `orders` trong `/admin`, desktop-only | admin hiện Desktop-only theo `DesktopOnlyNotice` |

## Phân loại credit ví (đầu vào của phân bổ)

| Credit | Nhận diện | Nhãn hiển thị |
|---|---|---|
| Nạp tự động | `type='deposit'` + `deposits.verification_source='auto'` + có `bank_transaction_id` | `Chuyển khoản tự động` |
| Nạp ảnh | `type='deposit'` + `verification_source='manual'` | `Gửi ảnh chuyển khoản` |
| Trả sau | `type='adjustment'`, `reference_type='platform_bonus'`, `reference_id=receivableId` | `Trả sau` (nhóm riêng, không tính vào % nguồn nạp) |
| Hoàn tiền | `type='refund'`, `reference_type='case_refund'` | `Hoàn tiền case …` (nhóm riêng, link case) |

## Số liệu prod đã phân bổ thật (2026-11-29)

| Nhóm | Đơn | Tiền |
|---|---|---|
| 100% tự động (SePay) | 6 | 443,400 |
| 100% ảnh chuyển khoản | 45 | 3,405,000 |
| 100% hoàn tiền | 2 | 158,000 |
| Trộn ảnh + hoàn tiền | 2 | 158,000 |
| Tổng | 55 | 4,164,400 |

Chi tiết ca trộn/hoàn:
- `duongquocthai368` (dev): 3 đơn 17/09 — 79,000 hoàn; 79,000 hoàn; 51,000 ảnh + 28,000 hoàn.
- `imdinoob` 24/10: 39,500 ảnh + 39,500 hoàn.
- 6 đơn tự động: 2 `kimchi311115` (49,000 + 78,400) và 4 `phunglh.long` (79,000×4).
- Tổng phân bổ khớp 4,164,400; mismatch = 0. Credit `refund` chưa tiêu hết vẫn còn trong ví (`nhocquicute` 49,000; 2 tài khoản deleted 39,500 mỗi cái).

## Phases

| Phase | Name | Status |
|---|---|---|
| 1 | [API đơn hàng + phân bổ nguồn tiền](./phase-01-api-order-funding.md) | Pending |
| 2 | [Tab Đơn hàng: danh sách, lọc, KPI](./phase-02-admin-orders-tab.md) | Pending |
| 3 | [Drawer chi tiết + cột "đã mua" ở tab nạp tiền](./phase-03-order-detail-and-deposit-link.md) | Pending |
| 4 | [Test, typecheck, xác minh trên dữ liệu prod](./phase-04-verify-and-tests.md) | Pending |

## Cross-Plan Dependencies

| Relationship | Plan | Status |
|---|---|---|
| None | [261107-1500-first-purchase-discount](../261107-1500-first-purchase-discount/plan.md) | in-progress — chỉ ghi/đọc `orders.metadata_json.discount_code`, không trùng file; plan này chỉ đọc |
| None | [261016-1530-grant-wallet-funds-pay-later](../261016-1530-grant-wallet-funds-pay-later/plan.md) | completed — bảng receivables đã có, plan này chỉ link tới |

## Dependencies

- Không đổi schema, không migration.
- `wallet_transactions` có `balance_before/balance_after` để self-check FIFO.
- Index sẵn: `orders(status, created_at)`, `orders(user_id, created_at)`, `wallet_transactions(wallet_id, created_at)`, `wallet_transactions(wallet_id, id)`.
- Tài liệu tham chiếu: `reports/scout-report.md` (bằng chứng scout + số liệu prod).

## Non-goals

- Sửa/xóa/hủy order, đánh dấu thanh toán, tạo order tay.
- Hoàn tiền ở màn order (đi qua case/receivables).
- Phân bổ đệ quy "tiền hoàn vốn từ đơn gốc" (chỉ link tới case hoàn tiền).
- Thay thế CSV export (`/api/admin/exports?resource=orders`) — giữ nguyên.

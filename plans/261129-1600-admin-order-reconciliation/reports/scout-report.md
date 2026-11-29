# Scout report — admin quản lý đơn hàng

Ngày: 2026-11-29. Nguồn: code `nexus-platform` + DB prod read-only (`guest`, `nexus-db` trên VPS).

## 1. Hiện trạng admin

| Mảng | Có/Không | Bằng chứng |
|---|---|---|
| Duyệt nạp tiền | Có | `deposit.routes.ts` (`/admin/all`, `/:id/verify`), tab `payments` |
| Trả sau (receivables) | Có, tạo order sponsored | `receivables.routes.ts` (mount `/api/admin/receivables`), `create-receivable.usecase.ts:138` |
| Xem đơn hàng | **Không** | `admin.routes.ts` không có route `orders`; `VALID_TABS` (`admin/page.tsx:48`) không có orders |
| Export order | Có CSV | `AdminExportMenu.tsx:12`, `export-admin-data.usecase.ts:74` |
| Thống kê doanh thu | Có | `get-admin-stats.usecase.ts:245-282` |
| Sửa/hủy/hoàn đơn | Không | `order.repository.ts` chỉ `findOrdersByUser`, `findOrdersExportPage` |

## 2. Mô hình dữ liệu liên quan

- Order = 1 lần trừ ví, tạo `paid` trong 1 transaction (`order-in-tx.ts:42-110`).
- `orders.wallet_transaction_id` = `order.id`; nối ví qua `wallet_transactions (withdrawal, source_type='order', source_id=order.id)`.
- Lượt: `credit_ledgers` type `purchase`, `reference_id = order.id`, `amount = credits_granted`.
- Credit ví: `wallet_transactions`; loại: `deposit` (auto/manual), `adjustment` (pay-later grant), `refund` (`case_refund`).
- `source_type` = `reference_type` (ghi song song, `wallet.repository.ts:99-102`).
- Hoàn tiền thuộc case machine: `case-machine.ts` action `refundAll`/`refundRemainingCredit`; `settle-refund.ts` cho khoản trả sau.
- `receivables.order_id` unique → 1 order tối đa 1 khoản nợ; `receivable_payments.bank_ref` unique.

## 3. Số liệu prod (2026-11-29)

| Chỉ số | Giá trị |
|---|---|
| Tổng order | 55, tất cả `paid`, 0 pending/refunded/cancelled |
| Tổng tiền order | 4,164,400 VND |
| Wallet credit `deposit` | 26 (8 auto / 18 manual) |
| Wallet credit `refund` | 8 (353,500 VND; 225,500 đã tiêu vào đơn, 128,000 còn trong ví) |
| Wallet credit `adjustment` (pay-later) | 0 |
| Receivables | 0 |
| Order 0đ | 0 |

### Phân bổ thật bằng FIFO tích luỹ (`created_at, id`) — mismatch = 0

| Nhóm | Đơn | Tiền |
|---|---|---|
| 100% tự động (SePay) | 6 | 443,400 |
| 100% ảnh chuyển khoản | 45 | 3,405,000 |
| 100% hoàn tiền | 2 | 158,000 |
| Trộn ảnh + hoàn tiền | 2 | 158,000 |
| Tổng | 55 | 4,164,400 |

Ca đáng chú ý:
- `kimchi311115`: 49,000 auto `103110155`; 78,400 auto `103112353` → 2 đơn, mỗi đơn tiêu hết số dư (về 0 rồi nạp lại).
- `phunglh.long`: 5 credit auto (79+79+50+50+100 = 358,000) → 4 đơn 79,000; dư 42,000.
- `duongquocthai368`: 3 đơn 17/09 tiêu tiền hoàn (79k hoàn; 79k hoàn; 51k ảnh + 28k hoàn).
- `imdinoob` 24/10: 39,500 ảnh + 39,500 hoàn.
- `ilikegamehakuchi`: 1 credit auto 79,000 (`83805725`), 0 đơn, còn trong ví.
- `siestaonechan`: 100% ảnh chuyển khoản (69,690 credit → đơn 39,000).

## 4. Khoảng trống cần lấp

1. Không có màn hình list/search/detail order → phải SQL tay để trả lời "CRTOPUP64B626 mua mấy lượt".
2. Không thấy chuỗi chuyển khoản → credit ví → đơn → lượt.
3. Không biết tỷ lệ đối soát (chỉ 6/55 đơn có SePay).
4. Không thấy đơn nào chưa từng được tiêu (79,000 của `ilikegamehakuchi`).

## 5. Rủi ro kỹ thuật khi triển khai

- **Giao khoảng `balance_before/after` một mình là sai**: số dư quay về giá trị cũ (về 0 rồi nạp lại) làm khoảng chồng nhau; prod thử ra lệch 98,000 thay vì 49,000. Bắt buộc FIFO theo `(created_at, id)`; `balance_*` chỉ để self-check.
- Dữ liệu cũ có `balance_before/after` không ràng buộc → phải kiểm tra liên tục + tổng phân bổ; lệch → cờ `allocation_mismatch`.
- Pay-later: order giá 0/lượt, không được cộng vào doanh thu (đã loại trong stats) và không tính là "nguồn nạp".
- Admin page là file lớn; mọi UI mới phải nằm component riêng (<200 dòng).

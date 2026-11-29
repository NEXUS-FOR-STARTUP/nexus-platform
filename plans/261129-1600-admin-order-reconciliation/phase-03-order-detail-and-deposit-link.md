# Phase 3 — Drawer chi tiết + cột "đã mua" ở tab nạp tiền

## Context Links

- Phase 1 detail API: `GET /api/admin/orders/:id`
- `apps/web-1/app/admin/_components/AdminDepositVerificationTable.tsx`
- `apps/api/src/modules/deposits/application/list-all-deposits.usecase.ts`, `deposit.repository.ts:97-115`
- `apps/web-1/app/admin/hooks/useAdminDeposits.ts`

## Overview

- Priority: P2
- Status: pending
- Chứng minh chuỗi: chuyển khoản → credit ví → đơn → lượt; và ngược lại 1 chuyển khoản mua mấy đơn.

## Key Insights

- Credit ví và lượt là hai sổ khác nhau: `wallet_transactions` (tiền) và `credit_ledgers` (lượt theo case/service type). Drawer hiện cả hai, không trộn.
- Một đơn có thể tiêu tiền từ nhiều credit (50k + 50k + 100k tài trợ 4 đơn). Vì vậy chi tiết hiện **từng dòng phân bổ**, không chỉ tổng %.
- `deposits` không có cột nối order; tính bằng **FIFO allocator TS dùng chung** (`order-funding.ts`) trên ledger các ví rồi map credit → deposit id. Không dùng interval overlap (sai khi số dư quay về giá trị cũ).

## Requirements

- Drawer hiển thị:
  1. Đơn: mã, khách, tổng tiền, list price/giảm giá, trạng thái, ngày.
  2. Lượt đã cộng: mỗi dòng `credit_ledgers` (case, service type, +lượt, balance_after, package).
  3. Phân bổ nguồn tiền: bảng `funding_lines` — phương thức (Tự động/Ảnh/Trả sau/Hoàn tiền), số tiền, bank tx hoặc transfer content/proof, link case hoàn tiền/receivable.
  4. Sổ ví: 20 dòng gần nhất quanh đơn (credit + withdrawal) kèm `balance_before → balance_after`.
  5. Liên kết: case(s), receivable (nếu trả sau), deposit(s).
- Tab nạp tiền: cột **Đã mua** = số đơn / số tiền / số lượt được tài trợ bởi deposit đó.

## Architecture

```
AdminOrderDetailDrawer.tsx
  -> useAdminOrderDetail(orderId)   [GET /api/admin/orders/:id]
  -> OrderFundingBreakdown.tsx      (bảng phân bổ)
  -> OrderWalletLedger.tsx          (sổ ví)
  -> OrderCreditsTable.tsx          (lượt)

GET /api/deposits/admin/all  (+ purchases mỗi deposit)
  -> deposit-purchases: ledger ví -> allocateFunding() -> credit→deposit
```

## Related Code Files

Create:
- `apps/web-1/app/admin/_components/AdminOrderDetailDrawer.tsx` (<200 dòng)
- `apps/web-1/app/admin/_components/OrderFundingBreakdown.tsx`
- `apps/web-1/app/admin/_components/OrderWalletLedger.tsx`
- `apps/web-1/app/admin/_components/OrderCreditsTable.tsx`
- `apps/web-1/app/admin/hooks/useAdminOrderDetail.ts`

Modify:
- `apps/web-1/app/admin/_components/AdminDepositVerificationTable.tsx` — cột "Đã mua".
- `apps/web-1/types/payment.ts` — `Deposit` thêm `purchases`.
- `apps/api/src/modules/deposits/application/list-all-deposits.usecase.ts` — trả thêm `purchases {orders, amount, credits, reconciled_orders}`.
- `apps/api/src/modules/deposits/infrastructure/persistence/deposit.repository.ts` — hàm `sumPurchasesByDepositIds(depositIds)`.

## Implementation Steps

1. BE: `sumPurchasesByDepositIds` lấy credit của các deposit → wallet ids → ledger → FIFO TS → gom theo deposit; `credits` chia tỷ lệ theo phần tiền deposit tài trợ cho từng order.
2. FE: `useAdminOrderDetail`; drawer dùng Mantine `Drawer` (không thêm class định vị).
3. `OrderFundingBreakdown`: nhãn theo bảng phân loại trong plan.md; dòng "Ngoài nạp tiền" có link case hoàn tiền / receivable code.
4. `OrderWalletLedger`: render `balance_before → balance_after`, tô dòng withdrawal của đơn hiện tại.
5. Deposit table: cột "Đã mua" dạng `3 đơn · 237,000đ · 3 lượt`; chỉ hiển thị, không điều hướng (tránh state phức tạp).

## Todo List

- [ ] SQL `sumPurchasesByDepositIds` + map response
- [ ] hook detail
- [ ] drawer + 3 component con
- [ ] cột "Đã mua"
- [ ] check-types 2 app

## Success Criteria

- Drawer đơn `701cd1ff…`: 2 dòng lượt, phân bổ 100% `Chuyển khoản tự động` bank tx `103112353`, sổ ví 4 dòng.
- Drawer đơn `siestaonechan`: phân bổ 100% `Gửi ảnh chuyển khoản`, có link proof.
- Tab nạp tiền: deposit `103112353` hiện "1 đơn · 78,400đ · 2 lượt"; deposit `83805725` hiện "0 đơn".
- Không N+1: mở tab nạp tiền vẫn 1 request.

## Risk Assessment

| Risk | Mitigation |
|---|---|
| Drawer quá tải thông tin | 4 khối gập được (Accordion), mặc định mở "Phân bổ" |
| Deposit list nặng hơn | 1 query batch theo ids; giữ 100 deposit/trang |
| Nhãn "Hoàn tiền" bị hiểu là phương thức | ghi rõ "Ngoài nạp tiền — hoàn tiền case …", tách khỏi cột Nguồn nạp |

## Security Considerations

- Chỉ admin; detail không trả số tài khoản ngân hàng, chỉ `bank_transaction_id`.
- Link case điều hướng nội bộ admin, không dựng URL public.

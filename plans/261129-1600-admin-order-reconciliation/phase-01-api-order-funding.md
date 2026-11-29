# Phase 1 — API đơn hàng + phân bổ nguồn tiền

## Context Links

- Scout: `./reports/scout-report.md`
- `apps/api/src/modules/admin/http/admin.routes.ts`, `admin.controller.ts`
- `apps/api/src/modules/orders/infrastructure/http/order.routes.ts`
- `apps/api/src/modules/wallet/infrastructure/persistence/wallet.repository.ts:78-107`
- `apps/api/src/modules/admin/application/list-admin-users.usecase.ts` (pattern query)

## Overview

- Priority: P1 (nền của mọi phase sau)
- Status: pending
- Thêm 2 endpoint đọc cho admin + hàm phân bổ thuần (pure) chạy FIFO trong TS, test được không cần DB.

## Key Insights

- `orders.wallet_transaction_id` thực chất = `order.id`, không phải id ví. Muốn nối ví phải qua `wallet_transactions (type='withdrawal', reference_type='order', source_id=order.id)`.
- **Phân bổ phải là FIFO theo thời gian** (`ORDER BY created_at, id`) trong từng ví: credit cũ nhất bị tiêu trước. Chỉ dùng giao khoảng `balance_before/after` sẽ SAI khi số dư quay về giá trị cũ (prod: kimchi nạp 49,000 → tiêu → nạp 78,400; khoảng `[0,78400)` chồng khoảng withdrawal `[0,49000)` cũ → cộng đôi 98,000).
- **Chạy FIFO trong TS, không self-join SQL**: fetch ledger của các ví liên quan (prod toàn bộ ledger ~89 dòng), sắp theo `(created_at, id)`, replay con trỏ credit. SQL window self-join đã thử và một lần treo 300s; TS thuần còn test được ca "nạp → tiêu hết → nạp lại".
- Credit phân loại bằng `source_id` của **dòng credit**, không phải dòng withdrawal: `deposit.source_id = deposits.id` → lấy `verification_source`, `bank_transaction_id`; `adjustment` → `receivables`; `refund` → `cases`.
- Self-check: tổng phân bổ mỗi withdrawal phải = `|amount|`, và `balance_before` dòng kế tiếp = `balance_after` dòng trước.
- `source_type` và `reference_type` được ghi cùng giá trị (`wallet.repository.ts:99-102`), dùng `source_type` cho gọn.
- `orders.status` thực tế chỉ `paid`; filter vẫn nhận `pending` cho dữ liệu lỗi.

## Requirements

- `GET /api/admin/orders` trả danh sách + KPI, không N+1.
- `GET /api/admin/orders/:id` trả chi tiết gồm items, credits, phân bổ tiền, sổ ví, liên kết receivable/case.
- Chỉ admin (`getAdminSession` như các handler admin khác).
- Không mutate gì.

## Architecture

```
admin.routes.ts
  GET /orders            -> listAdminOrdersHandler -> listAdminOrdersUseCase
  GET /orders/:id        -> getAdminOrderDetailHandler -> getAdminOrderDetailUseCase
                              |-> admin-order.repository.ts (Prisma)
                              |-> domain/order-funding.ts (pure FIFO allocator)
```

Luồng list:
1. Query page order (search/status/kind/date) + KPI count/sum.
2. Lấy `wallet_id` + withdrawal rows cho các order trong trang (1 query).
3. Fetch toàn bộ `wallet_transactions` của các `wallet_id` đó, order `(created_at, id)` (1 query).
4. Fetch `deposits`/`receivables`/`cases` cho các `source_id` credit liên quan (1 query mỗi bảng, `IN`).
5. `allocateFunding(ledger)` → lines; map funding/reconciled/mismatch.

`shortcut: fetch cả ledger của ví liên quan; nâng cấp sang nạp tăng dần nếu ledger/ví vượt ~50k dòng.`

### Dữ liệu đầu vào allocator (TS)

```ts
type LedgerRow = {
  id: string; type: "deposit" | "withdrawal" | "adjustment" | "refund";
  amount: number;                // credit > 0, withdrawal < 0
  balance_before: number; balance_after: number;
  source_id: string | null; source_type: string | null;
  created_at: string;
};
allocateFunding(rows: LedgerRow[], orderIds: string[]): FundingLine[] // FIFO, pure
```

### API contract (rút gọn)

`GET /api/admin/orders?search=&status=&payment_kind=wallet|paylater|free&deposit_method=auto|manual|other|none&reconciled=true|false&from=&to=&sort=created_at|total_amount&direction=asc|desc&limit=20&offset=0`

```ts
type AdminOrderListItem = {
  id: string; user: { id: string; name: string; email: string } | null;
  total_amount: number; list_price: number | null; discount_code: string | null;
  credits: number; case_ids: string[];
  payment_kind: "wallet" | "paylater" | "free";
  funding: { auto: number; manual: number; other: number } | null; // VND; null = mismatch
  reconciled: boolean; allocation_mismatch: boolean;
  status: string; created_at: string;
};
type AdminOrdersResponse = {
  items: AdminOrderListItem[]; total: number; limit: number; offset: number;
  kpis: { orders: number; amount: number; reconciled_orders: number; unreconciled_orders: number };
};
```

`GET /api/admin/orders/:id` trả thêm `items[]`, `credit_rows[]`, `funding_lines[]`, `wallet_ledger[]` (50 dòng gần nhất), `receivable {id, code, amount_due} | null`, `refund_cases[]`.

## Related Code Files

Create:
- `apps/api/src/modules/admin/domain/order-funding.ts` — pure FIFO allocator + `summarize(lines)`; trả `mismatch` thay vì ném khi lệch dữ liệu cũ.
- `apps/api/src/modules/admin/application/admin-orders.dto.ts`
- `apps/api/src/modules/admin/application/list-admin-orders.usecase.ts`
- `apps/api/src/modules/admin/application/get-admin-order-detail.usecase.ts`
- `apps/api/src/modules/admin/infrastructure/admin-order.repository.ts`

Modify:
- `apps/api/src/modules/admin/http/admin.controller.ts` — 2 handler, cùng pattern `getAdminSession`.
- `apps/api/src/modules/admin/http/admin.routes.ts` — 2 route, đặt `/orders` trước route `:id`.

## Implementation Steps

1. Viết `order-funding.ts` trước: sắp credit/withdrawal theo `(created_at, id)`, con trỏ FIFO trên mảng credit, cắt dần theo từng withdrawal; trả line `{order_id, credit_source_id, credit_type, allocated}`; kiểm tra `balance_before` liên tục nếu caller truyền vào.
2. Repository: `findOrdersAdmin` (search email/name/order id + status + kind), `countOrdersAdmin`, `findOrderWallets(orderIds)`, `findWalletLedger(walletIds)`, `findCreditOrigins(sourceIds)` (deposits + receivables + cases), `findOrderDetail(id)`.
3. Usecase list: page order → 1 query ledger cho các ví → allocator → map funding/reconciled/mismatch; KPI bằng count/sum riêng cùng where.
4. Usecase detail: order + items + credit rows (`credit_ledgers` join `service_types`) + funding lines + ledger ví + receivable + case refund link.
5. Controller/routes, giới hạn `limit` ≤ 100, `from/to` parse ISO, sai → 400 `INVALID_QUERY`.
6. Message lỗi tiếng Việt, field snake_case theo DTO hiện có.

## Todo List

- [ ] `order-funding.ts` + type
- [ ] repository 6 hàm
- [ ] 2 usecase
- [ ] 2 handler + 2 route
- [ ] giới hạn/validate query
- [ ] `bun run --filter nexus-platform-api check-types`

## Success Criteria

- `GET /api/admin/orders` trả 55 đơn (prod) đúng shape; `credits` của order `701cd1ff…` = 2.
- Phân bổ trên prod: 6 đơn `reconciled=true` (443,400: kimchi 2 + Long 4); 45 đơn 100% `manual` (3,405,000); 2 đơn 100% `other` hoàn tiền (158,000); 2 đơn trộn `manual + other` (158,000); `allocation_mismatch=false` toàn bộ 55 đơn.
- Đơn `imdinoob` 24/10: `funding.manual = 39,500`, `funding.other = 39,500`, `reconciled=false`.
- Response < 300ms với 55 đơn.

## Risk Assessment

| Risk | Mitigation |
|---|---|
| Giao khoảng `balance_*` cộng đôi khi số dư quay lại giá trị cũ | bắt buộc FIFO theo thời gian; test riêng ca "nạp → tiêu hết → nạp lại" |
| Dữ liệu ví cũ lệch `balance_before/after` | self-check liên tục + tổng phân bổ; lệch → `allocation_mismatch`, UI hiện "không xác định" thay vì % sai |
| Ledger lớn dần | fetch theo `wallet_id` của trang; shortcut tài liệu hoá, nâng cấp khi >50k dòng |
| Trùng `created_at` | tie-breaker `id`; test 2 dòng cùng timestamp |
| Trùng `source_id` giữa các loại credit | phân loại theo `type` trước, rồi `deposit`/`adjustment`/`refund` |
| Route `:id` nuốt `/orders` | khai báo `/orders` trước |

## Security Considerations

- Mọi handler gọi `getAdminSession`; không expose endpoint public.
- Query tham số hóa qua Prisma; không nối chuỗi SQL với input.
- Không trả `metadata_json` thô chứa dữ liệu nội bộ; chỉ field cần.

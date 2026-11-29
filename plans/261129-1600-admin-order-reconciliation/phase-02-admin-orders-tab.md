# Phase 2 — Tab "Đơn hàng": danh sách, lọc, KPI

## Context Links

- `apps/web-1/app/admin/page.tsx:48` (`VALID_TABS`), `:690-780` (render branch), sidebar `:352-430`
- `apps/web-1/app/admin/_components/AdminDepositVerificationTable.tsx` (khuôn bảng Mantine)
- `apps/web-1/app/admin/hooks/useAdminDeposits.ts` (khuôn hook)
- Phase 1: `GET /api/admin/orders`

## Overview

- Priority: P1
- Status: pending
- Thêm tab đọc, server-side pagination, lọc theo nguồn nạp/đối soát.

## Key Insights

- `admin/page.tsx` đã dài; **không** nhồi bảng vào file này — chỉ thêm 3 chỗ: `VALID_TABS`, item sidebar, nhánh render.
- Bảng nạp tiền lọc client vì API trả hết; orders dùng phân trang server để không lặp lỗi đó.
- Icon Phosphor (không dùng Mantine icons). Tooltip tiếng Việt như sidebar hiện tại.
- Không dùng class Tailwind định vị trên Mantine component (anti-pattern trong `AGENTS.md`).

## Requirements

- Cột: Mã đơn · Khách · Tổng tiền · Lượt · Dự án · Thanh toán (Ví/Trả sau/Miễn phí) · Nguồn nạp (% tự động / % ảnh / khác) · Đối soát · Ngày.
- Lọc: search (email/tên/mã đơn/bank tx/transfer content), trạng thái, `payment_kind`, `deposit_method`, `reconciled`, khoảng ngày.
- KPI: tổng đơn, tổng tiền, số đơn đối soát, số chưa đối soát — cùng bộ lọc.
- Click dòng → mở drawer (phase 3), chưa cần nội dung drawer để test tab.

## Architecture

```
page.tsx (tab orders)
  -> useAdminOrders(filters)  [TanStack Query]
     -> GET /api/admin/orders
  -> AdminOrdersTable.tsx
       - AdminOrdersKpi.tsx
       - AdminOrderFilters.tsx
       - badge helpers: funding-badges.ts
```

## Related Code Files

Create:
- `apps/web-1/types/admin-order.ts` — `AdminOrderListItem`, `AdminOrderFunding`, `AdminOrdersResponse` (không sửa `types/payment.ts` để tránh churn).
- `apps/web-1/app/admin/hooks/useAdminOrders.ts` — query + filter state types, `staleTime: 30s`, refetchInterval 30s.
- `apps/web-1/app/admin/_components/AdminOrdersTable.tsx` — bảng + phân trang server (<180 dòng).
- `apps/web-1/app/admin/_components/AdminOrderFilters.tsx` — search debounce 300ms, Select nguồn/trạng thái/đối soát, ngày.
- `apps/web-1/app/admin/_components/AdminOrdersKpi.tsx`.
- `apps/web-1/app/admin/_components/funding-badges.ts` — map `funding` → nhãn/màu + tooltip giải thích.

Modify:
- `apps/web-1/app/admin/page.tsx`
  1. `VALID_TABS` thêm `"orders"`.
  2. Sidebar: `Tooltip label="Quản lý đơn hàng"` + `UnstyledButton` icon `Receipt` đặt sau "Duyệt thanh toán".
  3. `getHeaderInfo()` thêm nhánh orders: title "Quản lý đơn hàng", description "Theo dõi đơn, lượt đã cộng và đối soát nguồn tiền nạp."
  4. Nhánh render `activeSection === "orders"` → `<AdminOrdersTable />`.

## Implementation Steps

1. `types/admin-order.ts` khớp DTO phase 1.
2. `useAdminOrders(filters)` — build query string; giữ filter trong state nội bộ + query key (không đổi URL để tránh đụng `setActiveSection`).
3. `AdminOrdersTable`: cột + badge; nhãn đối soát:
   - `funding.auto = total` → `Đã đối soát` (success)
   - `funding.manual = total` → `Ảnh chuyển khoản` (warning)
   - `other > 0` → `Ngoài nạp tiền: trả sau/hoàn tiền` (gray), chi tiết ở drawer
   - `allocation_mismatch` → `Không xác định` (danger)
4. `AdminOrderFilters` + KPI; reset `offset=0` khi filter đổi.
5. Wiring `page.tsx` 4 điểm như trên; giữ Desktop-only.

## Todo List

- [ ] types
- [ ] hook
- [ ] filters + KPI
- [ ] table + badges
- [ ] wiring page.tsx
- [ ] `bun run --filter web-1 check-types`

## Success Criteria

- `/admin?tab=orders` render 55 đơn; KPI khớp: 55 đơn / 4,164,400đ / 6 đối soát / 49 chưa.
- Filter `reconciled=true` còn 6 dòng; search `103112353` còn 1 dòng (`kimchi`).
- Đổi trang/lọc không refetch deposit/stats (chỉ query orders).
- Không console error; cột không tràn ở 1280px.

## Risk Assessment

| Risk | Mitigation |
|---|---|
| `page.tsx` phình thêm | bảng nằm ở component riêng; chỉ thêm ~25 dòng wiring |
| Badge gây hiểu nhầm "nguồn = trả sau" | nhãn trả sau nằm ở cột Thanh toán, cột Nguồn chỉ nói phương thức nạp |
| Filter đổi liên tục spam API | debounce 300ms, `placeholderData: keepPreviousData` |

## Security Considerations

- Không render dữ liệu ngoài màn admin (đã Desktop-only + route guard `proxy.ts`).
- Không gọi `apiClient` trong component — mọi call qua hook.

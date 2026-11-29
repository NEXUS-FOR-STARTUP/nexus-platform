# Phase 4 — Test, typecheck, xác minh trên dữ liệu prod

## Context Links

- Phase 1: `apps/api/src/modules/admin/domain/order-funding.ts`
- Test pattern: `apps/api/src/shared/infrastructure/tests/*.test.ts` (node:test + node:assert)
- `docs/db-query-guide.md` (truy vấn read-only `guest`)
- Số liệu đối chứng: `./reports/scout-report.md`

## Overview

- Priority: P1
- Status: pending
- Chứng minh phân bổ đúng trên ca thật, không chỉ happy path.

## Key Insights

- Số liệu prod đã chạy FIFO ngày 2026-11-29 (mismatch = 0 trên 55 đơn):
  - 6 đơn 100% tự động: `kimchi311115` 49,000 + 78,400; `phunglh.long` 4×79,000.
  - 45 đơn 100% ảnh chuyển khoản.
  - 2 đơn 100% hoàn tiền (`duongquocthai368`, 17/09, 79,000×2).
  - 2 đơn trộn: Thái 17/09 (51,000 ảnh + 28,000 hoàn) và `imdinoob` 24/10 (39,500 ảnh + 39,500 hoàn).
- Có ca "số dư quay về 0 rồi nạp lại" (`kimchi`, `phunglh.long`) — đây là ca làm giao khoảng `balance_*` cộng đôi; FIFO cho kết quả đúng.
- 8 credit `refund`: 186,000 của Thái đã tiêu hết vào 3 đơn; 39,500 của `imdinoob` đã tiêu vào 1 đơn; còn `nhocquicute` 49,000 và 2 tài khoản deleted 39,500 chưa tiêu.
- Toàn bộ 55 đơn prod đều `paid`, 0 receivables → nhánh pay-later chỉ test bằng unit test.

## Requirements

- Unit test thuần cho `order-funding.ts` (không DB):
  - 1 credit khớp đúng 1 withdrawal.
  - 1 credit lớn tài trợ nhiều withdrawal.
  - nhiều credit (79/79/50/50/100) tài trợ 4 withdrawal (dựng lại ca Long).
  - trộn auto + manual + refund cùng ví → tỷ lệ đúng, tổng = amount.
  - **nạp → tiêu hết → nạp lại** (kimchi): phải ra 2 phân bổ riêng, không cộng đôi.
  - credit xuất hiện sau withdrawal → không được phân bổ.
  - 2 dòng cùng `created_at` → tie-breaker `id` ổn định.
  - dữ liệu lệch → `allocation_mismatch`, không ném exception làm sập list.
- Typecheck 2 app; lint; không migration.

## Architecture

```
tests/admin-order-funding.test.ts
  buildWalletRows(...) helpers
  assert allocateFunding(...) lines + sum + mismatch
```

## Related Code Files

Create:
- `apps/api/src/shared/infrastructure/tests/admin-order-funding.test.ts`

Modify (nếu lộ lỗi):
- `apps/api/src/modules/admin/domain/order-funding.ts`
- `apps/api/src/modules/admin/infrastructure/admin-order.repository.ts`

## Implementation Steps

1. Viết test trước cho allocator (red → green), gồm ca số dư quay lại 0.
2. `cd apps/api && bun test ./src/shared/infrastructure/tests/admin-order-funding.test.ts`.
3. `bun run --filter nexus-platform-api check-types` (đã có prisma generate).
4. `bun run --filter web-1 check-types` (script tự chạy next typegen).
5. `bun run lint`.
6. Xác minh trên prod read-only (`guest`) bằng query FIFO trong phase 1:
   - `count(*)` order paid = 55, tổng = 4,164,400.
   - 6 đơn full auto = 443,400; 45 manual = 3,405,000; 2 full refund = 158,000; 2 trộn = 158,000; mismatch = 0. (Tổng phần manual trên mọi đơn = 3,495,500, gồm 90,500 nằm trong 2 đơn trộn.)
   - 4 đơn có phần hoàn tiền: Thái 3 (79k, 79k, 51k+28k), `imdinoob` 1 (39.5k+39.5k).
7. Mở `/admin?tab=orders` bằng tài khoản admin, chụp tab + drawer 2 đơn đại diện (1 thuần auto, 1 trộn).
8. Ghi kết quả vào `reports/verification.md` kèm mốc thời gian query.

## Todo List

- [ ] test allocator (8 case, có ca nạp lại sau khi về 0)
- [ ] `bun test` file mới
- [ ] check-types API + web
- [ ] lint
- [ ] đối chứng prod (55 / 6 auto 443,400 / 45 manual / 2 refund / 2 trộn / mismatch 0)
- [ ] screenshot tab + drawer
- [ ] `reports/verification.md`

## Success Criteria

- Test allocator pass hết; ca số dư quay lại 0 ra đúng 2 phân bổ; case lệch trả `allocation_mismatch`.
- Không lỗi type/lint.
- Số trên UI khớp SQL đối chứng từng nhóm: 6 / 45 / 2 / 2, tổng 4,164,400.
- Drawer chứng minh được: 1 chuyển khoản `103112353` → 1 đơn 2 lượt; 5 chuyển khoản Long → 4 đơn; đơn `imdinoob` 24/10 hiện đúng 50% ảnh + 50% hoàn tiền.

## Risk Assessment

| Risk | Mitigation |
|---|---|
| Test phụ thuộc DB local thiếu fixture (9 test đang fail) | test mới là pure, không chạm DB |
| Số liệu prod đổi trong lúc làm | đối chứng lại bằng query trước khi kết luận, ghi mốc thời gian |
| UI lệch do timezone | hiển thị `toLocaleString("vi-VN")`, so với DB UTC đã biết |

## Security Considerations

- Truy vấn prod chỉ qua `READONLY_DATABASE_URL`/`guest`; không dùng `DATABASE_URL`.
- Không log token/session khi verify UI.

import type { Prisma } from "@prisma/client";
import { prisma } from "../../../db.js";

const orderListSelect = {
  id: true,
  total_amount: true,
  status: true,
  wallet_transaction_id: true,
  metadata_json: true,
  created_at: true,
  user: { select: { id: true, name: true, email: true, display_username: true, is_dev: true } },
  items: {
    select: {
      id: true,
      service_type: true,
      quantity: true,
      unit_price: true,
      amount: true,
      package: { select: { id: true, name: true } },
    },
  },
  receivable: {
    select: {
      id: true,
      code: true,
      amount_due: true,
      payments: { select: { applied_amount: true } },
      adjustments: { select: { amount: true } },
    },
  },
  discount_redemption: { select: { code: { select: { code: true } } } },
} satisfies Prisma.OrderSelect;

export type AdminOrderRecord = Prisma.OrderGetPayload<{ select: typeof orderListSelect }>;

const ledgerSelect = {
  id: true,
  wallet_id: true,
  type: true,
  amount: true,
  balance_before: true,
  balance_after: true,
  source_id: true,
  source_type: true,
  created_at: true,
} satisfies Prisma.WalletTransactionSelect;

export type WalletLedgerRecord = Prisma.WalletTransactionGetPayload<{ select: typeof ledgerSelect }>;

/**
 * shortcut: fetch every matching order and allocate in memory; upgrade to a SQL keyed allocator
 * when orders exceed ~5k rows (filtering by payment_kind is derived, not stored).
 */
export async function findAdminOrders(filter: {
  status?: string;
  from?: Date;
  to?: Date;
  includeDev?: boolean;
}): Promise<AdminOrderRecord[]> {
  return prisma.order.findMany({
    where: {
      // Dev accounts are test data; exclude them from business counts by default.
      ...(filter.includeDev ? {} : { user: { is_dev: false } }),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.from || filter.to
        ? {
            created_at: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lte: filter.to } : {}),
            },
          }
        : {}),
    },
    select: orderListSelect,
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: 5000,
  });
}

export async function findAdminOrderById(id: string): Promise<AdminOrderRecord | null> {
  return prisma.order.findUnique({ where: { id }, select: orderListSelect });
}

export async function findOrderWithdrawals(orderIds: string[]) {
  if (orderIds.length === 0) return [];
  return prisma.walletTransaction.findMany({
    where: { type: "withdrawal", source_type: "order", source_id: { in: orderIds } },
    select: { id: true, wallet_id: true, source_id: true, amount: true, created_at: true },
  });
}

export async function findWalletLedgerRows(walletIds: string[]): Promise<WalletLedgerRecord[]> {
  if (walletIds.length === 0) return [];
  return prisma.walletTransaction.findMany({
    where: { wallet_id: { in: walletIds } },
    select: ledgerSelect,
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
  });
}

const creditRowSelect = {
  id: true,
  case_id: true,
  service_type_id: true,
  amount: true,
  balance_after: true,
  reference_id: true,
  created_at: true,
  case: { select: { case_code: true } },
  service_type: { select: { name: true } },
} satisfies Prisma.CreditLedgerSelect;

export type CreditLedgerRecord = Prisma.CreditLedgerGetPayload<{ select: typeof creditRowSelect }>;

export async function findCreditRows(orderIds: string[]): Promise<CreditLedgerRecord[]> {
  if (orderIds.length === 0) return [];
  return prisma.creditLedger.findMany({
    where: { reference_id: { in: orderIds }, type: "purchase" },
    select: creditRowSelect,
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
  });
}

export async function findDepositOrigins(ids: string[]) {
  if (ids.length === 0) return [];
  return prisma.deposit.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      transfer_content: true,
      bank_transaction_id: true,
      verification_source: true,
      proof_file_url: true,
      bank_credited_at: true,
    },
  });
}

export async function findReceivableOrigins(ids: string[]) {
  if (ids.length === 0) return [];
  return prisma.receivable.findMany({
    where: { id: { in: ids } },
    select: { id: true, code: true, amount_due: true },
  });
}

export async function findCaseOrigins(ids: string[]) {
  if (ids.length === 0) return [];
  return prisma.case.findMany({
    where: { id: { in: ids } },
    select: { id: true, case_code: true },
  });
}

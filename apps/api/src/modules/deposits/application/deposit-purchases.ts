import { prisma } from "../../../db.js";
import { allocateFunding, type FundingLedgerRow } from "../../admin/domain/order-funding.js";

export interface DepositPurchases {
  orders: number;
  amount: number;
  credits: number;
}

/**
 * For each deposit, how much of it was spent on orders and how many orders/credits that funded.
 * Credits are attributed proportionally when an order is funded by several deposits.
 */
export async function sumPurchasesByDepositIds(
  depositIds: string[],
): Promise<Map<string, DepositPurchases>> {
  const result = new Map<string, DepositPurchases>();
  for (const id of depositIds) result.set(id, { orders: 0, amount: 0, credits: 0 });
  if (depositIds.length === 0) return result;

  const creditRows = await prisma.walletTransaction.findMany({
    where: { type: "deposit", source_id: { in: depositIds } },
    select: { id: true, wallet_id: true, source_id: true },
  });
  if (creditRows.length === 0) return result;

  const walletIds = [...new Set(creditRows.map((row) => row.wallet_id))];
  const ledger: FundingLedgerRow[] = await prisma.walletTransaction.findMany({
    where: { wallet_id: { in: walletIds } },
    select: {
      id: true,
      wallet_id: true,
      type: true,
      amount: true,
      balance_before: true,
      balance_after: true,
      source_id: true,
      source_type: true,
      created_at: true,
    },
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
  });

  const orderIds = [
    ...new Set(
      ledger
        .filter((row) => row.type === "withdrawal" && row.source_type === "order" && !!row.source_id)
        .map((row) => row.source_id as string),
    ),
  ];
  if (orderIds.length === 0) return result;

  const { lines } = allocateFunding(ledger, orderIds);
  const [orders, creditSums] = await Promise.all([
    prisma.order.findMany({
      where: { id: { in: orderIds } },
      select: { id: true, total_amount: true },
    }),
    prisma.creditLedger.groupBy({
      by: ["reference_id"],
      where: { reference_id: { in: orderIds }, type: "purchase" },
      _sum: { amount: true },
    }),
  ]);
  const orderTotals = new Map(orders.map((order) => [order.id, order.total_amount]));
  const orderCredits = new Map<string, number>();
  for (const row of creditSums) {
    if (row.reference_id) orderCredits.set(row.reference_id, row._sum.amount ?? 0);
  }

  const depositByCreditId = new Map(
    creditRows.filter((row) => row.source_id).map((row) => [row.id, row.source_id as string]),
  );
  const perDeposit = new Map<string, Map<string, number>>();

  for (const line of lines) {
    const depositId = depositByCreditId.get(line.credit_id);
    if (!depositId) continue;
    const byOrder = perDeposit.get(depositId) ?? new Map<string, number>();
    byOrder.set(line.order_id, (byOrder.get(line.order_id) ?? 0) + line.amount);
    perDeposit.set(depositId, byOrder);
  }

  for (const [depositId, byOrder] of perDeposit) {
    let amount = 0;
    let credits = 0;
    for (const [orderId, allocated] of byOrder) {
      amount += allocated;
      const total = orderTotals.get(orderId) ?? 0;
      if (total > 0) credits += Math.round((orderCredits.get(orderId) ?? 0) * (allocated / total));
    }
    result.set(depositId, { orders: byOrder.size, amount, credits });
  }

  return result;
}

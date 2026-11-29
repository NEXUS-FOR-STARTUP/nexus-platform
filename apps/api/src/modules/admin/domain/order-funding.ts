/**
 * FIFO allocation of wallet credits to order withdrawals.
 *
 * Why not balance ranges: a wallet can return to a previous balance (deposit -> spend all -> deposit again),
 * which makes `[balance_before, balance_after)` overlap and double-count. Replaying credits in time order is
 * the only faithful model; `balance_before/after` is used as a continuity self-check.
 */

export interface FundingLedgerRow {
  id: string;
  wallet_id: string;
  type: string;
  amount: number;
  balance_before: number;
  balance_after: number;
  source_id: string | null;
  source_type: string | null;
  created_at: Date;
}

export interface FundingLine {
  order_id: string;
  credit_id: string;
  credit_source_id: string | null;
  credit_type: string;
  amount: number;
}

export interface AllocationResult {
  lines: FundingLine[];
  /** Orders whose withdrawal sum does not match, or whose wallet balance chain is broken. */
  mismatch_order_ids: string[];
}

const isOrderWithdrawal = (row: FundingLedgerRow, orderIds: Set<string>): row is FundingLedgerRow & {
  source_id: string;
} => row.type === "withdrawal" && row.source_type === "order" && !!row.source_id && orderIds.has(row.source_id);

/**
 * Sort by time, then resolve equal-timestamp runs by the balance chain (`balance_before` must continue
 * `balance_after` of the previous row). Falls back to id order when the chain gives no unique candidate.
 */
function sortWalletRows(rows: FundingLedgerRow[]): FundingLedgerRow[] {
  const sorted = [...rows].sort((a, b) => {
    const byTime = a.created_at.getTime() - b.created_at.getTime();
    if (byTime !== 0) return byTime;
    // Equal timestamp: credits first, then id. A withdrawal can only spend a credit created before it;
    // when the ledger itself cannot tell the order, this keeps the allocation from stealing the new credit.
    const bySign = (b.amount > 0 ? 1 : 0) - (a.amount > 0 ? 1 : 0);
    return bySign !== 0 ? bySign : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  let lastBalance: number | null = null;
  let start = 0;
  while (start < sorted.length) {
    let end = start;
    while (end + 1 < sorted.length && sorted[end + 1].created_at.getTime() === sorted[start].created_at.getTime()) {
      end += 1;
    }

    if (end > start) {
      const run = sorted.slice(start, end + 1);
      const ordered: FundingLedgerRow[] = [];
      let balance = lastBalance ?? run[0].balance_before;
      while (run.length > 0) {
        let index = run.findIndex((row) => row.balance_before === balance);
        if (index === -1) index = 0;
        const [row] = run.splice(index, 1);
        ordered.push(row);
        balance = row.balance_after;
      }
      sorted.splice(start, ordered.length, ...ordered);
    }

    lastBalance = sorted[end].balance_after;
    start = end + 1;
  }

  return sorted;
}

/** Allocate credits to the given order withdrawals, FIFO per wallet. Pure; no I/O. */
export function allocateFunding(rows: FundingLedgerRow[], orderIds: Iterable<string>): AllocationResult {
  const orderSet = new Set(orderIds);
  const byWallet = new Map<string, FundingLedgerRow[]>();
  for (const row of rows) {
    const list = byWallet.get(row.wallet_id);
    if (list) list.push(row);
    else byWallet.set(row.wallet_id, [row]);
  }

  const lines: FundingLine[] = [];
  const mismatch = new Set<string>();

  for (const walletRows of byWallet.values()) {
    const sorted = sortWalletRows(walletRows);
    const credits: { id: string; source_id: string | null; type: string; remaining: number }[] = [];
    let balanceOk = true;
    const walletOrderIds = new Set<string>();

    for (let i = 0; i < sorted.length; i += 1) {
      const row = sorted[i];
      if (i > 0 && row.balance_before !== sorted[i - 1].balance_after) {
        balanceOk = false;
      }

      if (row.amount > 0) {
        credits.push({ id: row.id, source_id: row.source_id, type: row.type, remaining: row.amount });
        continue;
      }

      let need = -row.amount;
      const forOrder = isOrderWithdrawal(row, orderSet);
      if (forOrder) walletOrderIds.add(row.source_id);

      while (need > 0 && credits.length > 0) {
        const credit = credits[0];
        const take = Math.min(need, credit.remaining);
        if (forOrder) {
          lines.push({
            order_id: row.source_id,
            credit_id: credit.id,
            credit_source_id: credit.source_id,
            credit_type: credit.type,
            amount: take,
          });
        }
        credit.remaining -= take;
        need -= take;
        if (credit.remaining === 0) credits.shift();
      }

      if (forOrder && need > 0) {
        mismatch.add(row.source_id);
      }
    }

    if (!balanceOk) {
      for (const orderId of walletOrderIds) mismatch.add(orderId);
    }
  }

  return { lines, mismatch_order_ids: [...mismatch] };
}

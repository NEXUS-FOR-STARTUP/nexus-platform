import { AppError } from "../../../shared/domain/app-error.js";
import { allocateFunding } from "../domain/order-funding.js";
import {
  findAdminOrderById,
  findCaseOrigins,
  findCreditRows,
  findDepositOrigins,
  findOrderWithdrawals,
  findReceivableOrigins,
  findWalletLedgerRows,
} from "../infrastructure/admin-order.repository.js";
import {
  buildFundingContext,
  classifyFundingLine,
  describeFundingParts,
  describeMismatch,
  describeWalletRow,
  paymentKindFor,
  readOrderMeta,
  summarizeFunding,
  toReceivableView,
} from "./order-funding-view.js";
import type {
  AdminOrderCreditRow,
  AdminOrderDetail,
  AdminOrderFundingLine,
  AdminOrderItemRow,
  AdminOrderWalletRow,
} from "./admin-orders.dto.js";

const unique = (ids: (string | null | undefined)[]): string[] => [
  ...new Set(ids.filter((id): id is string => !!id)),
];

export async function getAdminOrderDetailUseCase(id: string): Promise<AdminOrderDetail> {
  if (!id) throw new AppError(400, "INVALID_ORDER_ID", "Mã đơn không hợp lệ");

  const order = await findAdminOrderById(id);
  if (!order) throw new AppError(404, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng");

  const [credits, withdrawals] = await Promise.all([
    findCreditRows([order.id]),
    findOrderWithdrawals([order.id]),
  ]);
  const walletIds = [...new Set(withdrawals.map((row) => row.wallet_id))];
  const ledger = await findWalletLedgerRows(walletIds);
  const { lines, mismatch_order_ids } = allocateFunding(ledger, [order.id]);

  const creditSourceIds = unique(lines.map((line) => line.credit_source_id));
  const walletDepositIds = unique(ledger.filter((row) => row.type === "deposit").map((row) => row.source_id));
  const walletReceivableIds = unique(ledger.filter((row) => row.type === "adjustment").map((row) => row.source_id));
  const walletCaseIds = unique(ledger.filter((row) => row.type === "refund").map((row) => row.source_id));
  const caseIds = unique(credits.map((row) => row.case_id));

  const [deposits, receivables, cases] = await Promise.all([
    findDepositOrigins(unique([...creditSourceIds, ...walletDepositIds])),
    findReceivableOrigins(unique([...creditSourceIds, ...walletReceivableIds])),
    findCaseOrigins(unique([...creditSourceIds, ...walletCaseIds])),
  ]);
  const ctx = buildFundingContext(deposits, receivables, cases);

  const { funding, allocated } = summarizeFunding(lines, ctx);
  const mismatch = mismatch_order_ids.includes(order.id) || (order.total_amount > 0 && allocated !== order.total_amount);
  const meta = readOrderMeta(order);

  const fundingLines: AdminOrderFundingLine[] = lines.map((line) => {
    const method = classifyFundingLine(line, ctx);
    const deposit = line.credit_source_id ? ctx.deposits.get(line.credit_source_id) : undefined;
    const receivable = line.credit_source_id ? ctx.receivables.get(line.credit_source_id) : undefined;
    const caseOrigin = line.credit_source_id ? ctx.cases.get(line.credit_source_id) : undefined;
    return {
      order_id: line.order_id,
      amount: line.amount,
      method,
      credit_type: line.credit_type,
      credit_source_id: line.credit_source_id,
      transfer_content: deposit?.transfer_content ?? null,
      bank_transaction_id: deposit?.bank_transaction_id ?? null,
      proof_file_url: deposit?.proof_file_url ?? null,
      case_code: caseOrigin?.case_code ?? null,
      case_id: caseOrigin?.id ?? null,
      receivable_code: receivable?.code ?? null,
    };
  });

  const creditRows: AdminOrderCreditRow[] = credits.map((row) => ({
    id: row.id,
    case_id: row.case_id,
    case_code: row.case.case_code,
    service_type: row.service_type?.name ?? null,
    amount: row.amount,
    balance_after: row.balance_after,
    created_at: row.created_at.toISOString(),
  }));

  // Newest first for the UI; the allocator already used the ascending copy.
  const walletLedger: AdminOrderWalletRow[] = [...ledger].reverse().map((row) => {
    const view = describeWalletRow(row, ctx);
    return {
      id: row.id,
      type: row.type,
      ...view,
      amount: row.amount,
      balance_before: row.balance_before,
      balance_after: row.balance_after,
      source_id: row.source_id,
      created_at: row.created_at.toISOString(),
      is_order_withdrawal:
        row.type === "withdrawal" && row.source_type === "order" && row.source_id === order.id,
    };
  });

  const items: AdminOrderItemRow[] = order.items.map((item) => ({
    id: item.id,
    service_type: item.service_type,
    quantity: item.quantity,
    amount: item.amount,
    unit_price: item.unit_price,
    package_name: item.package?.name ?? null,
  }));

  return {
    id: order.id,
    user: order.user
      ? {
          id: order.user.id,
          name: order.user.name,
          email: order.user.email,
          display_username: order.user.display_username,
          is_dev: order.user.is_dev,
        }
      : null,
    total_amount: order.total_amount,
    list_price: meta.list_price,
    discount_code: meta.discount_code,
    status: order.status,
    created_at: order.created_at.toISOString(),
    credits: credits.reduce((sum, row) => sum + row.amount, 0),
    case_ids: caseIds,
    case_codes: [...new Set(creditRows.map((row) => row.case_code))],
    payment_kind: paymentKindFor(order),
    funding: mismatch ? null : funding,
    funding_parts: describeFundingParts(lines, ctx),
    allocation_mismatch: mismatch,
    mismatch_reason: describeMismatch(order.total_amount, allocated, mismatch),
    receivable: toReceivableView(order.receivable),
    items,
    credit_rows: creditRows,
    funding_lines: fundingLines,
    wallet_ledger: walletLedger,
    wallet_ledger_total: ledger.length,
  };
}

import { AppError } from "../../../shared/domain/app-error.js";
import { allocateFunding } from "../domain/order-funding.js";
import {
  findAdminOrders,
  findCaseOrigins,
  findCreditRows,
  findDepositOrigins,
  findOrderWithdrawals,
  findReceivableOrigins,
  findWalletLedgerRows,
} from "../infrastructure/admin-order.repository.js";
import {
  buildFundingContext,
  describeFundingParts,
  describeMismatch,
  paymentKindFor,
  readOrderMeta,
  summarizeFunding,
  toReceivableView,
} from "./order-funding-view.js";
import type { AdminOrderFunding, AdminOrderListItem, AdminOrdersResponse } from "./admin-orders.dto.js";

const STATUSES = ["pending", "paid", "refunded", "cancelled"];
const PAYMENT_KINDS = ["wallet", "paylater", "free"];
const DEPOSIT_METHODS = ["auto", "manual", "other", "none"];
const SORTS = ["created_at", "total_amount"];

export interface ListAdminOrdersQuery {
  search?: string;
  status?: string;
  payment_kind?: string;
  deposit_method?: string;
  from?: string;
  to?: string;
  sort?: string;
  direction?: string;
  limit?: string;
  offset?: string;
  include_dev?: string;
}

function parseDate(value: string | undefined, field: string): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, "INVALID_QUERY", `${field} không hợp lệ`);
  }
  return date;
}

export async function listAdminOrdersUseCase(query: ListAdminOrdersQuery = {}): Promise<AdminOrdersResponse> {
  const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
  const offset = Math.max(Number(query.offset) || 0, 0);
  const status = query.status && query.status !== "all" ? query.status : undefined;
  const paymentKind = query.payment_kind && query.payment_kind !== "all" ? query.payment_kind : undefined;
  const depositMethod = query.deposit_method && query.deposit_method !== "all" ? query.deposit_method : undefined;
  const includeDev = query.include_dev === "true" || query.include_dev === "1";
  const sort = query.sort && SORTS.includes(query.sort) ? query.sort : "created_at";
  const direction = query.direction === "asc" ? "asc" : "desc";

  if (status && !STATUSES.includes(status)) throw new AppError(400, "INVALID_QUERY", "status không hợp lệ");
  if (paymentKind && !PAYMENT_KINDS.includes(paymentKind)) {
    throw new AppError(400, "INVALID_QUERY", "payment_kind không hợp lệ");
  }
  if (depositMethod && !DEPOSIT_METHODS.includes(depositMethod)) {
    throw new AppError(400, "INVALID_QUERY", "deposit_method không hợp lệ");
  }

  const from = parseDate(query.from, "from");
  const to = parseDate(query.to, "to");
  if (from && to && from.getTime() > to.getTime()) {
    throw new AppError(400, "INVALID_QUERY", "Khoảng ngày không hợp lệ");
  }

  const orders = await findAdminOrders({ status, from, to, includeDev });
  const orderIds = orders.map((order) => order.id);
  const withdrawals = await findOrderWithdrawals(orderIds);
  const walletIds = [...new Set(withdrawals.map((row) => row.wallet_id))];
  const ledger = await findWalletLedgerRows(walletIds);
  const { lines, mismatch_order_ids } = allocateFunding(ledger, orderIds);

  const creditSourceIds = [
    ...new Set(lines.map((line) => line.credit_source_id).filter((id): id is string => !!id)),
  ];
  const [deposits, receivables, cases] = await Promise.all([
    findDepositOrigins(creditSourceIds),
    findReceivableOrigins(creditSourceIds),
    findCaseOrigins(creditSourceIds),
  ]);
  const ctx = buildFundingContext(deposits, receivables, cases);

  const linesByOrder = new Map<string, typeof lines>();
  for (const line of lines) {
    const list = linesByOrder.get(line.order_id);
    if (list) list.push(line);
    else linesByOrder.set(line.order_id, [line]);
  }
  const mismatched = new Set(mismatch_order_ids);

  type Entry = { item: AdminOrderListItem; searchText: string; sepay: number };
  let entries: Entry[] = orders.map((order) => {
    const orderLines = linesByOrder.get(order.id) ?? [];
    const { funding, allocated } = summarizeFunding(orderLines, ctx);
    const mismatch = mismatched.has(order.id) || (order.total_amount > 0 && allocated !== order.total_amount);
    const meta = readOrderMeta(order);
    const paymentKindForOrder = paymentKindFor(order);
    const depositText = orderLines
      .map((line) => (line.credit_source_id ? ctx.deposits.get(line.credit_source_id) : undefined))
      .filter((deposit): deposit is NonNullable<typeof deposit> => !!deposit)
      .flatMap((deposit) => [deposit.transfer_content ?? "", deposit.bank_transaction_id ?? ""])
      .join(" ");

    const item: AdminOrderListItem = {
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
      credits: 0,
      case_ids: [],
      case_codes: [],
      payment_kind: paymentKindForOrder,
      funding: mismatch ? null : funding,
      funding_parts: describeFundingParts(orderLines, ctx),
      allocation_mismatch: mismatch,
      mismatch_reason: describeMismatch(order.total_amount, allocated, mismatch),
      receivable: toReceivableView(order.receivable),
    };

    const searchText = [
      order.id,
      order.user?.name ?? "",
      order.user?.email ?? "",
      order.user?.display_username ?? "",
      depositText,
    ]
      .join(" ")
      .toLowerCase();

    return { item, searchText, sepay: funding.auto };
  });

  const search = query.search?.trim().toLowerCase();
  if (search) entries = entries.filter((entry) => entry.searchText.includes(search));

  if (paymentKind) entries = entries.filter((entry) => entry.item.payment_kind === paymentKind);

  if (depositMethod) {
    entries = entries.filter((entry) => {
      const funding: AdminOrderFunding | null = entry.item.funding;
      if (!funding) return depositMethod === "none";
      if (depositMethod === "none") return funding.auto + funding.manual + funding.other === 0;
      if (depositMethod === "auto") return funding.auto > 0;
      if (depositMethod === "manual") return funding.manual > 0;
      return funding.other > 0;
    });
  }

  const factor = direction === "asc" ? 1 : -1;
  entries.sort((a, b) => {
    const delta =
      sort === "total_amount"
        ? a.item.total_amount - b.item.total_amount
        : new Date(a.item.created_at).getTime() - new Date(b.item.created_at).getTime();
    return delta !== 0 ? delta * factor : (a.item.id < b.item.id ? -1 : 1) * factor;
  });

  const total = entries.length;
  const amount = entries.reduce((sum, entry) => sum + entry.item.total_amount, 0);
  const sepayCollected = entries.reduce((sum, entry) => sum + entry.sepay, 0);
  const receivableDue = entries.reduce((sum, entry) => sum + (entry.item.receivable?.outstanding ?? 0), 0);
  const page = entries.slice(offset, offset + limit);

  const pageIds = page.map((entry) => entry.item.id);
  const creditRows = await findCreditRows(pageIds);
  const creditsByOrder = new Map<string, { credits: number; caseIds: Set<string>; caseCodes: Set<string> }>();
  for (const row of creditRows) {
    const orderId = row.reference_id;
    if (!orderId) continue;
    const bucket = creditsByOrder.get(orderId) ?? {
      credits: 0,
      caseIds: new Set<string>(),
      caseCodes: new Set<string>(),
    };
    bucket.credits += row.amount;
    bucket.caseIds.add(row.case_id);
    bucket.caseCodes.add(row.case.case_code);
    creditsByOrder.set(orderId, bucket);
  }

  const items = page.map(({ item }) => {
    const bucket = creditsByOrder.get(item.id);
    return {
      ...item,
      credits: bucket?.credits ?? 0,
      case_ids: bucket ? [...bucket.caseIds] : [],
      case_codes: bucket ? [...bucket.caseCodes] : [],
    };
  });

  return {
    items,
    total,
    limit,
    offset,
    kpis: {
      orders: total,
      amount,
      sepay_collected: sepayCollected,
      receivable_due: receivableDue,
    },
  };
}

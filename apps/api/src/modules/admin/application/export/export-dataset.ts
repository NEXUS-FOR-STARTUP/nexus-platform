import { prisma } from "../../../../db.js";
import { AppError } from "../../../../shared/domain/app-error.js";
import {
  findAdminOrders,
  findCreditRows,
} from "../../infrastructure/admin-order.repository.js";
import { paymentKindFor, readOrderMeta } from "../order-funding-view.js";
import { computeOutstanding } from "../../../receivables/domain/receivable.domain.js";
import type { ExportRange } from "./export-range.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExportCaseRow {
  id: string;
  case_code: string;
  group_no: string | null;
  team_name: string | null;
  school: string | null;
  owner_name: string;
  owner_email: string;
  package_name: string | null;
  price: number;
  user_facing_stage: string;
  internal_status: string;
  payment_status: string;
  supporter_name: string | null;
  created_at: Date;
  updated_at: Date;
  deadline: Date | null;
  sla_deadline_at: Date | null;
  credits: number;
  order_count: number;
}

export interface ExportOrderRow {
  id: string;
  created_at: Date;
  user_name: string;
  user_email: string;
  total_amount: number;
  list_price: number | null;
  discount_amount: number;
  discount_code: string | null;
  payment_kind: "wallet" | "paylater" | "free";
  status: string;
  credits: number;
  case_codes: string[];
  receivable_outstanding: number;
  mismatch: boolean;
  mismatch_reason: string | null;
}

export interface ExportOrderItemRow {
  order_id: string;
  service_type: string;
  package_name: string | null;
  quantity: number;
  unit_price: number;
  amount: number;
}

export interface ExportDepositRow {
  id: string;
  created_at: Date;
  user_name: string;
  user_email: string;
  amount: number;
  transfer_content: string;
  status: string;
  rejection_reason: string | null;
  verified_by_name: string | null;
  verification_source: string;
  bank_transaction_id: string | null;
  bank_credited_at: Date | null;
  in_range: boolean;
  pending_days: number | null;
}

export interface ExportTransactionRow {
  id: string;
  wallet_id: string;
  created_at: Date;
  user_id: string;
  user_name: string;
  user_email: string;
  type: string;
  amount: number;
  balance_before: number;
  balance_after: number;
  source_type: string;
  source_id: string | null;
  reference_type: string | null;
  reference_id: string | null;
}

export interface ExportReceivableRow {
  id: string;
  code: string;
  created_at: Date;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  case_code: string | null;
  amount_due: number;
  paid: number;
  outstanding: number;
  due_at: Date;
  overdue: boolean;
  review_reason: string | null;
  in_range: boolean;
}

export interface ExportDiscountRow {
  id: string;
  created_at: Date;
  code: string;
  user_email: string;
  order_total: number;
}

export interface ExportDataset {
  range: ExportRange;
  cases: ExportCaseRow[];
  orders: ExportOrderRow[];
  orderItems: ExportOrderItemRow[];
  deposits: ExportDepositRow[];
  transactions: ExportTransactionRow[];
  walletBalance: number;
  walletCount: number;
  receivables: ExportReceivableRow[];
  discounts: ExportDiscountRow[];
  devUserCount: number;
  counts: { orders: number; cases: number; deposits: number };
}

export async function buildExportDataset(range: ExportRange, includeDev = false): Promise<ExportDataset> {
  const inRange = { gte: range.from, lt: range.toExclusive };

  const [casesRaw, depositsRaw, txRaw, walletRows, ordersRaw, receivablesRaw, discountsRaw, devUserCount] =
    await Promise.all([
      prisma.case.findMany({
        where: {
          created_at: inRange,
          ...(includeDev ? {} : { owner: { is_dev: false } }),
        },
        select: {
          id: true,
          case_code: true,
          group_no: true,
          team_name: true,
          school: true,
          locked_price: true,
          user_facing_stage: true,
          internal_status: true,
          payment_status: true,
          created_at: true,
          updated_at: true,
          deadline: true,
          sla_deadline_at: true,
          owner: { select: { name: true, email: true } },
          package: { select: { name: true, price: true } },
          assigned_supporter: { select: { name: true } },
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      }),
      prisma.deposit.findMany({
        where: {
          ...(includeDev ? {} : { user: { is_dev: false } }),
          created_at: { lt: range.toExclusive },
          OR: [{ created_at: { gte: range.from } }, { status: "pending" }],
        },
        select: {
          id: true,
          created_at: true,
          amount: true,
          transfer_content: true,
          status: true,
          rejection_reason: true,
          verified_by: true,
          verification_source: true,
          bank_transaction_id: true,
          bank_credited_at: true,
          user: { select: { name: true, email: true } },
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      }),
      prisma.walletTransaction.findMany({
        where: {
          created_at: inRange,
          ...(includeDev ? {} : { wallet: { user: { is_dev: false } } }),
        },
        select: {
          id: true,
          created_at: true,
          type: true,
          amount: true,
          balance_before: true,
          balance_after: true,
          source_type: true,
          source_id: true,
          reference_type: true,
          reference_id: true,
          wallet: {
            select: {
              id: true,
              user_id: true,
              user: { select: { name: true, email: true } },
            },
          },
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      }),
      prisma.walletTransaction.findMany({
        where: {
          created_at: { lt: range.toExclusive },
          ...(includeDev ? {} : { wallet: { user: { is_dev: false } } }),
        },
        select: { wallet_id: true, balance_after: true },
        orderBy: [{ wallet_id: "asc" }, { created_at: "desc" }, { id: "desc" }],
      }),
      findAdminOrders({ from: range.from, to: new Date(range.toExclusive.getTime() - 1), includeDev }),
      prisma.receivable.findMany({
        where: {
          created_at: { lt: range.toExclusive },
          ...(includeDev ? {} : { OR: [{ case_id: null }, { case: { owner: { is_dev: false } } }] }),
        },
        select: {
          id: true,
          code: true,
          created_at: true,
          customer_name: true,
          customer_phone: true,
          customer_email: true,
          amount_due: true,
          due_at: true,
          review_reason: true,
          case: { select: { case_code: true } },
          payments: { select: { applied_amount: true } },
          adjustments: { select: { amount: true } },
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      }),
      prisma.discountRedemption.findMany({
        where: {
          created_at: inRange,
          ...(includeDev ? {} : { user: { is_dev: false } }),
        },
        select: {
          id: true,
          created_at: true,
          code: { select: { code: true } },
          order: { select: { total_amount: true } },
          user: { select: { email: true } },
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      }),
      prisma.user.count({ where: { is_dev: true } }),
    ]);

  if (ordersRaw.length >= 5000) {
    throw new AppError(400, "EXPORT_TOO_LARGE", "Quá 5.000 đơn trong kỳ. Thu hẹp khoảng ngày.");
  }

  const verifiedByIds = [
    ...new Set(depositsRaw.map((row) => row.verified_by).filter((id): id is string => !!id)),
  ];
  const verifiers =
    verifiedByIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: verifiedByIds } },
          select: { id: true, name: true },
        })
      : [];
  const verifierName = new Map(verifiers.map((user) => [user.id, user.name]));

  if (casesRaw.length > 10_000) {
    throw new AppError(400, "EXPORT_TOO_LARGE", "Quá 10.000 hồ sơ trong kỳ. Thu hẹp khoảng ngày.");
  }

  const caseIds = casesRaw.map((row) => row.id);
  const creditRows =
    caseIds.length > 0
      ? await prisma.creditLedger.findMany({
          where: { case_id: { in: caseIds }, type: "purchase" },
          select: { case_id: true, amount: true, reference_id: true },
        })
      : [];
  const creditByCase = new Map<string, { amount: number; orderIds: Set<string> }>();
  for (const row of creditRows) {
    const bucket = creditByCase.get(row.case_id) ?? { amount: 0, orderIds: new Set<string>() };
    bucket.amount += row.amount;
    if (row.reference_id) bucket.orderIds.add(row.reference_id);
    creditByCase.set(row.case_id, bucket);
  }

  const cases: ExportCaseRow[] = casesRaw.map((row) => {
    const bucket = creditByCase.get(row.id);
    return {
      id: row.id,
      case_code: row.case_code,
      group_no: row.group_no,
      team_name: row.team_name,
      school: row.school,
      owner_name: row.owner?.name ?? "—",
      owner_email: row.owner?.email ?? "",
      package_name: row.package?.name ?? null,
      price: row.locked_price ?? row.package?.price ?? 0,
      user_facing_stage: row.user_facing_stage,
      internal_status: row.internal_status,
      payment_status: row.payment_status,
      supporter_name: row.assigned_supporter?.name ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at,
      deadline: row.deadline,
      sla_deadline_at: row.sla_deadline_at,
      credits: bucket?.amount ?? 0,
      order_count: bucket?.orderIds.size ?? 0,
    };
  });

  const orderIds = ordersRaw.map((row) => row.id);
  const orderCreditRows = await findCreditRows(orderIds);
  const orderCredits = new Map<string, { amount: number; caseCodes: Set<string> }>();
  for (const row of orderCreditRows) {
    if (!row.reference_id) continue;
    const bucket = orderCredits.get(row.reference_id) ?? { amount: 0, caseCodes: new Set<string>() };
    bucket.amount += row.amount;
    bucket.caseCodes.add(row.case.case_code);
    orderCredits.set(row.reference_id, bucket);
  }

  const orders: ExportOrderRow[] = [];
  const orderItems: ExportOrderItemRow[] = [];
  for (const row of ordersRaw) {
    const meta = readOrderMeta(row);
    const paymentKind = paymentKindFor(row);
    const applied = row.receivable ? row.receivable.payments.reduce((sum, p) => sum + p.applied_amount, 0) : 0;
    const writtenOff = row.receivable
      ? row.receivable.adjustments.reduce((sum, adjustment) => sum + adjustment.amount, 0)
      : 0;
    const outstanding = row.receivable
      ? computeOutstanding(row.receivable.amount_due, applied, writtenOff)
      : 0;
    const mismatch = paymentKind === "wallet" && row.total_amount > 0 && !row.wallet_transaction_id;
    const bucket = orderCredits.get(row.id);
    orders.push({
      id: row.id,
      created_at: row.created_at,
      user_name: row.user?.name ?? "",
      user_email: row.user?.email ?? "",
      total_amount: row.total_amount,
      list_price: meta.list_price,
      discount_amount: meta.list_price !== null ? Math.max(0, meta.list_price - row.total_amount) : 0,
      discount_code: meta.discount_code,
      payment_kind: paymentKind,
      status: row.status,
      credits: bucket?.amount ?? 0,
      case_codes: bucket ? [...bucket.caseCodes] : [],
      receivable_outstanding: outstanding,
      mismatch,
      mismatch_reason: mismatch ? "Thiếu giao dịch ví" : null,
    });
    for (const item of row.items) {
      orderItems.push({
        order_id: row.id,
        service_type: item.service_type,
        package_name: item.package?.name ?? null,
        quantity: item.quantity,
        unit_price: item.unit_price,
        amount: item.amount,
      });
    }
  }

  const deposits: ExportDepositRow[] = depositsRaw.map((row) => {
    const inWindow = row.created_at.getTime() >= range.from.getTime();
    return {
      id: row.id,
      created_at: row.created_at,
      user_name: row.user.name,
      user_email: row.user.email,
      amount: row.amount,
      transfer_content: row.transfer_content,
      status: row.status,
      rejection_reason: row.rejection_reason,
      verified_by_name: row.verified_by ? (verifierName.get(row.verified_by) ?? row.verified_by) : null,
      verification_source: row.verification_source,
      bank_transaction_id: row.bank_transaction_id,
      bank_credited_at: row.bank_credited_at,
      in_range: inWindow,
      pending_days:
        row.status === "pending"
          ? Math.max(0, Math.floor((range.asOf.getTime() - row.created_at.getTime()) / DAY_MS))
          : null,
    };
  });

  const transactions: ExportTransactionRow[] = txRaw.map((row) => ({
    id: row.id,
    wallet_id: row.wallet.id,
    created_at: row.created_at,
    user_id: row.wallet.user_id,
    user_name: row.wallet.user.name,
    user_email: row.wallet.user.email,
    type: row.type,
    amount: row.amount,
    balance_before: row.balance_before,
    balance_after: row.balance_after,
    source_type: row.source_type,
    source_id: row.source_id,
    reference_type: row.reference_type,
    reference_id: row.reference_id,
  }));

  const latestByWallet = new Map<string, number>();
  for (const row of walletRows) {
    if (!latestByWallet.has(row.wallet_id)) latestByWallet.set(row.wallet_id, row.balance_after);
  }
  const walletBalance = [...latestByWallet.values()].reduce((sum, value) => sum + value, 0);
  const walletCount = latestByWallet.size;

  const receivables: ExportReceivableRow[] = [];
  for (const row of receivablesRaw) {
    const applied = row.payments.reduce((sum, payment) => sum + payment.applied_amount, 0);
    const writtenOff = row.adjustments.reduce((sum, adjustment) => sum + adjustment.amount, 0);
    const outstanding = computeOutstanding(row.amount_due, applied, writtenOff);
    const inWindow = row.created_at.getTime() >= range.from.getTime();
    if (!inWindow && outstanding === 0) continue;
    receivables.push({
      id: row.id,
      code: row.code,
      created_at: row.created_at,
      customer_name: row.customer_name,
      customer_phone: row.customer_phone,
      customer_email: row.customer_email,
      case_code: row.case?.case_code ?? null,
      amount_due: row.amount_due,
      paid: applied,
      outstanding,
      due_at: row.due_at,
      overdue: row.due_at.getTime() < range.asOf.getTime() && outstanding > 0,
      review_reason: row.review_reason,
      in_range: inWindow,
    });
  }

  const discounts: ExportDiscountRow[] = discountsRaw.map((row) => ({
    id: row.id,
    created_at: row.created_at,
    code: row.code.code,
    user_email: row.user.email,
    order_total: row.order.total_amount,
  }));

  return {
    range,
    cases,
    orders,
    orderItems,
    deposits,
    transactions,
    walletBalance,
    walletCount,
    receivables,
    discounts,
    devUserCount,
    counts: { orders: orders.length, cases: cases.length, deposits: deposits.length },
  };
}

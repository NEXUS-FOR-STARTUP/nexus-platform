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
  owner_id: string;
  owner_name: string;
  owner_email: string;
  package_id: string | null;
  package_name: string | null;
  price: number;
  user_facing_stage: string;
  internal_status: string;
  payment_status: string;
  supporter_id: string | null;
  supporter_name: string | null;
  created_at: Date;
  updated_at: Date;
  deadline: Date | null;
  sla_deadline_at: Date | null;
  created_in_range: boolean;
  active_at_end: boolean;
  credits: number;
  order_count: number;
}

export interface ExportOrderRow {
  id: string;
  created_at: Date;
  user_id: string;
  user_name: string;
  user_email: string;
  user_display: string | null;
  total_amount: number;
  list_price: number | null;
  discount_amount: number;
  discount_code: string | null;
  payment_kind: "wallet" | "paylater" | "free";
  status: string;
  credits: number;
  case_ids: string[];
  case_codes: string[];
  wallet_transaction_id: string | null;
  receivable_code: string | null;
  receivable_outstanding: number;
  mismatch: boolean;
  mismatch_reason: string | null;
}

export interface ExportOrderItemRow {
  id: string;
  order_id: string;
  service_type: string;
  package_id: string | null;
  package_name: string | null;
  quantity: number;
  unit_price: number;
  amount: number;
}

export interface ExportDepositRow {
  id: string;
  created_at: Date;
  user_id: string;
  user_name: string;
  user_email: string;
  amount: number;
  currency: string;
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
  currency: string;
  balance_before: number;
  balance_after: number;
  source_type: string;
  source_id: string | null;
  reference_type: string | null;
  reference_id: string | null;
}

export interface ExportWalletRow {
  wallet_id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  opening_balance: number;
  closing_balance: number;
  transaction_count: number;
}

export interface ExportReceivableRow {
  id: string;
  code: string;
  created_at: Date;
  user_id: string | null;
  customer_name: string;
  customer_phone: string | null;
  customer_email: string | null;
  case_code: string | null;
  amount_due: number;
  paid: number;
  outstanding: number;
  due_at: Date;
  overdue: boolean;
  aging_bucket: "settled" | "0-30" | "31-60" | "61-90" | "90+";
  payment_count: number;
  last_payment_at: Date | null;
  adjustment_total: number;
  review_reason: string | null;
  in_range: boolean;
}

export interface ExportDiscountRow {
  id: string;
  created_at: Date;
  code: string;
  percent_off: number;
  service_type_name: string | null;
  user_id: string;
  user_email: string;
  order_id: string;
  order_status: string;
  order_total: number;
  list_price: number | null;
  discount_amount: number;
}

export interface ExportRefundRow {
  id: string;
  created_at: Date;
  user_id: string;
  user_email: string;
  amount: number;
  source_type: string;
  source_id: string | null;
  reference_type: string | null;
  reference_id: string | null;
}

export interface ExportAccountRow {
  user_id: string;
  name: string;
  email: string;
  display_username: string | null;
  role: string;
  created_at: Date;
  email_verified: boolean;
  banned: boolean;
  is_dev: boolean;
  signup_in_range: boolean;
  case_count: number;
  active_case_count: number;
  case_created_in_range: number;
  free_case_count: number;
  paid_case_count: number;
  order_count: number;
  order_in_range: number;
  paid_order_count: number;
  settled_order_count: number;
  outstanding_order_count: number;
  paid_in_range: boolean;
  settled_in_range: boolean;
  paid_amount_lifetime: number;
  paid_amount_in_range: number;
  settled_amount_lifetime: number;
  outstanding_amount_lifetime: number;
  refund_amount_in_range: number;
  first_paid_at: Date | null;
  last_paid_at: Date | null;
  wallet_balance: number;
  has_purchased: boolean;
  has_settled: boolean;
  is_free: boolean;
  segment: "free" | "purchased" | "settled";
}

export interface ExportDataset {
  range: ExportRange;
  cases: ExportCaseRow[];
  orders: ExportOrderRow[];
  orderItems: ExportOrderItemRow[];
  deposits: ExportDepositRow[];
  transactions: ExportTransactionRow[];
  walletBalances: ExportWalletRow[];
  walletBalance: number;
  walletCount: number;
  receivables: ExportReceivableRow[];
  discounts: ExportDiscountRow[];
  refunds: ExportRefundRow[];
  accounts: ExportAccountRow[];
  devUserCount: number;
  counts: {
    orders: number;
    cases: number;
    deposits: number;
    transactions: number;
    receivables: number;
    discounts: number;
    accounts: number;
    orderItems: number;
    refunds: number;
    walletBalances: number;
  };
}

export async function buildExportDataset(range: ExportRange, includeDev = false): Promise<ExportDataset> {
  const inRange = { gte: range.from, lt: range.toExclusive };

  const [
    casesRaw,
    depositsRaw,
    txRaw,
    walletRows,
    ordersRaw,
    receivablesRaw,
    discountsRaw,
    accountUsersRaw,
    lifetimeCasesRaw,
    lifetimeOrdersRaw,
    accountWalletsRaw,
    devUserCount,
  ] = await Promise.all([
      prisma.case.findMany({
        where: {
          created_at: { lt: range.toExclusive },
          OR: [{ created_at: inRange }, { internal_status: { notIn: ["done", "cancelled"] } }],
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
          owner: { select: { id: true, name: true, email: true } },
          package: { select: { id: true, name: true, price: true } },
          assigned_supporter: { select: { id: true, name: true } },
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
          currency: true,
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      }),
      prisma.walletTransaction.findMany({
        where: {
          created_at: inRange,
          wallet: { user: { role: "user", ...(includeDev ? {} : { is_dev: false }) } },
        },
        select: {
          id: true,
          created_at: true,
          type: true,
          amount: true,
          currency: true,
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
          wallet: { user: { role: "user", ...(includeDev ? {} : { is_dev: false }) } },
        },
        select: { wallet_id: true, balance_after: true, created_at: true },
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
          case: { select: { case_code: true, owner_auth_user_id: true } },
          payments: { select: { applied_amount: true, created_at: true } },
          adjustments: { select: { amount: true, created_at: true } },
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
          code: {
            select: {
              code: true,
              percent_off: true,
              service_type: { select: { name: true } },
            },
          },
          order: { select: { id: true, total_amount: true, status: true, metadata_json: true } },
          user: { select: { id: true, email: true } },
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      }),
      prisma.user.findMany({
        where: {
          role: "user",
          created_at: { lt: range.toExclusive },
          ...(includeDev ? {} : { is_dev: false }),
        },
        select: {
          id: true,
          name: true,
          email: true,
          display_username: true,
          role: true,
          created_at: true,
          email_verified: true,
          banned: true,
          is_dev: true,
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      }),
      prisma.case.findMany({
        where: {
          created_at: { lt: range.toExclusive },
          ...(includeDev ? {} : { owner: { is_dev: false } }),
        },
        select: {
          owner_auth_user_id: true,
          package_id: true,
          internal_status: true,
          created_at: true,
        },
      }),
      prisma.order.findMany({
        where: {
          created_at: { lt: range.toExclusive },
          user: { role: "user", ...(includeDev ? {} : { is_dev: false }) },
        },
        select: {
          id: true,
          user_id: true,
          total_amount: true,
          status: true,
          created_at: true,
          receivable: {
            select: {
              amount_due: true,
              payments: { select: { applied_amount: true } },
              adjustments: { select: { amount: true } },
            },
          },
        },
      }),
      prisma.userWallet.findMany({
        where: { user: { role: "user", ...(includeDev ? {} : { is_dev: false }) } },
        select: {
          id: true,
          user_id: true,
          balance: true,
          user: { select: { name: true, email: true } },
        },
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
      owner_id: row.owner.id,
      owner_name: row.owner.name,
      owner_email: row.owner.email,
      package_id: row.package?.id ?? null,
      package_name: row.package?.name ?? null,
      price: row.locked_price ?? row.package?.price ?? 0,
      user_facing_stage: row.user_facing_stage,
      internal_status: row.internal_status,
      payment_status: row.payment_status,
      supporter_id: row.assigned_supporter?.id ?? null,
      supporter_name: row.assigned_supporter?.name ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at,
      deadline: row.deadline,
      sla_deadline_at: row.sla_deadline_at,
      created_in_range: row.created_at.getTime() >= range.from.getTime(),
      active_at_end: row.internal_status !== "done" && row.internal_status !== "cancelled",
      credits: bucket?.amount ?? 0,
      order_count: bucket?.orderIds.size ?? 0,
    };
  });

  const orderIds = ordersRaw.map((row) => row.id);
  const orderCreditRows = await findCreditRows(orderIds);
  const orderCredits = new Map<string, { amount: number; caseCodes: Set<string>; caseIds: Set<string> }>();
  for (const row of orderCreditRows) {
    if (!row.reference_id) continue;
    const bucket = orderCredits.get(row.reference_id) ?? {
      amount: 0,
      caseCodes: new Set<string>(),
      caseIds: new Set<string>(),
    };
    bucket.amount += row.amount;
    bucket.caseCodes.add(row.case.case_code);
    bucket.caseIds.add(row.case_id);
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
      user_id: row.user.id,
      user_name: row.user.name,
      user_email: row.user.email,
      user_display: row.user.display_username ?? null,
      total_amount: row.total_amount,
      list_price: meta.list_price,
      discount_amount: meta.list_price !== null ? Math.max(0, meta.list_price - row.total_amount) : 0,
      discount_code: meta.discount_code,
      payment_kind: paymentKind,
      status: row.status,
      credits: bucket?.amount ?? 0,
      case_ids: bucket ? [...bucket.caseIds] : [],
      case_codes: bucket ? [...bucket.caseCodes] : [],
      wallet_transaction_id: row.wallet_transaction_id ?? null,
      receivable_code: row.receivable?.code ?? null,
      receivable_outstanding: outstanding,
      mismatch,
      mismatch_reason: mismatch ? "Thiếu giao dịch ví" : null,
    });
    for (const item of row.items) {
      orderItems.push({
        id: item.id,
        order_id: row.id,
        service_type: item.service_type,
        package_id: item.package?.id ?? null,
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
      user_id: row.user.id,
      user_name: row.user.name,
      user_email: row.user.email,
      amount: row.amount,
      currency: row.currency,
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
    currency: row.currency,
    balance_before: row.balance_before,
    balance_after: row.balance_after,
    source_type: row.source_type,
    source_id: row.source_id,
    reference_type: row.reference_type,
    reference_id: row.reference_id,
  }));

  const latestByWallet = new Map<string, number>();
  const openingByWallet = new Map<string, number>();
  for (const row of walletRows) {
    if (!latestByWallet.has(row.wallet_id)) latestByWallet.set(row.wallet_id, row.balance_after);
    if (row.created_at.getTime() < range.from.getTime() && !openingByWallet.has(row.wallet_id)) {
      openingByWallet.set(row.wallet_id, row.balance_after);
    }
  }
  const txCountByWallet = new Map<string, number>();
  for (const row of txRaw) {
    txCountByWallet.set(row.wallet.id, (txCountByWallet.get(row.wallet.id) ?? 0) + 1);
  }
  const walletBalances: ExportWalletRow[] = accountWalletsRaw.map((row) => ({
    wallet_id: row.id,
    user_id: row.user_id,
    user_name: row.user.name,
    user_email: row.user.email,
    opening_balance: openingByWallet.get(row.id) ?? 0,
    closing_balance: latestByWallet.get(row.id) ?? 0,
    transaction_count: txCountByWallet.get(row.id) ?? 0,
  }));
  const walletBalance = walletBalances.reduce((sum, row) => sum + row.closing_balance, 0);
  const walletCount = latestByWallet.size;

  const receivables: ExportReceivableRow[] = [];
  for (const row of receivablesRaw) {
    const applied = row.payments.reduce((sum, payment) => sum + payment.applied_amount, 0);
    const writtenOff = row.adjustments.reduce((sum, adjustment) => sum + adjustment.amount, 0);
    const outstanding = computeOutstanding(row.amount_due, applied, writtenOff);
    const inWindow = row.created_at.getTime() >= range.from.getTime();
    if (!inWindow && outstanding === 0) continue;
    const overdueDays = Math.max(
      0,
      Math.floor((range.asOf.getTime() - row.due_at.getTime()) / DAY_MS),
    );
    const aging_bucket =
      outstanding === 0
        ? ("settled" as const)
        : overdueDays <= 30
          ? ("0-30" as const)
          : overdueDays <= 60
            ? ("31-60" as const)
            : overdueDays <= 90
              ? ("61-90" as const)
              : ("90+" as const);
    const paymentDates = row.payments.map((payment) => payment.created_at).filter(Boolean);
    receivables.push({
      id: row.id,
      code: row.code,
      created_at: row.created_at,
      user_id: row.case?.owner_auth_user_id ?? null,
      customer_name: row.customer_name,
      customer_phone: row.customer_phone,
      customer_email: row.customer_email,
      case_code: row.case?.case_code ?? null,
      amount_due: row.amount_due,
      paid: applied,
      outstanding,
      due_at: row.due_at,
      overdue: row.due_at.getTime() < range.asOf.getTime() && outstanding > 0,
      aging_bucket,
      payment_count: row.payments.length,
      last_payment_at:
        paymentDates.length > 0 ? new Date(Math.max(...paymentDates.map((date) => date.getTime()))) : null,
      adjustment_total: writtenOff,
      review_reason: row.review_reason,
      in_range: inWindow,
    });
  }

  const discounts: ExportDiscountRow[] = discountsRaw.map((row) => {
    const raw = row.order.metadata_json;
    const meta = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
    const listPrice = typeof meta.list_price === "number" ? meta.list_price : null;
    return {
      id: row.id,
      created_at: row.created_at,
      code: row.code.code,
      percent_off: row.code.percent_off,
      service_type_name: row.code.service_type?.name ?? null,
      user_id: row.user.id,
      user_email: row.user.email,
      order_id: row.order.id,
      order_status: row.order.status,
      order_total: row.order.total_amount,
      list_price: listPrice,
      discount_amount: listPrice !== null ? Math.max(0, listPrice - row.order.total_amount) : 0,
    };
  });

  const refunds: ExportRefundRow[] = transactions
    .filter((row) => row.type === "refund")
    .map((row) => ({
      id: row.id,
      created_at: row.created_at,
      user_id: row.user_id,
      user_email: row.user_email,
      amount: Math.abs(row.amount),
      source_type: row.source_type,
      source_id: row.source_id,
      reference_type: row.reference_type,
      reference_id: row.reference_id,
    }));

  const accountById = new Map<string, ExportAccountRow>();
  for (const row of accountUsersRaw) {
    accountById.set(row.id, {
      user_id: row.id,
      name: row.name,
      email: row.email,
      display_username: row.display_username,
      role: row.role,
      created_at: row.created_at,
      email_verified: row.email_verified,
      banned: row.banned,
      is_dev: row.is_dev,
      signup_in_range: row.created_at.getTime() >= range.from.getTime(),
      case_count: 0,
      active_case_count: 0,
      case_created_in_range: 0,
      free_case_count: 0,
      paid_case_count: 0,
      order_count: 0,
      order_in_range: 0,
      paid_order_count: 0,
      settled_order_count: 0,
      outstanding_order_count: 0,
      paid_in_range: false,
      settled_in_range: false,
      paid_amount_lifetime: 0,
      paid_amount_in_range: 0,
      settled_amount_lifetime: 0,
      outstanding_amount_lifetime: 0,
      refund_amount_in_range: 0,
      first_paid_at: null,
      last_paid_at: null,
      wallet_balance: 0,
      has_purchased: false,
      has_settled: false,
      is_free: true,
      segment: "free",
    });
  }

  for (const row of lifetimeCasesRaw) {
    const account = accountById.get(row.owner_auth_user_id);
    if (!account) continue;
    account.case_count += 1;
    if (row.internal_status !== "done" && row.internal_status !== "cancelled") account.active_case_count += 1;
    if (row.created_at.getTime() >= range.from.getTime()) account.case_created_in_range += 1;
    if (!row.package_id || row.package_id === "pkg_tf_free") account.free_case_count += 1;
    else account.paid_case_count += 1;
  }

  for (const row of lifetimeOrdersRaw) {
    const account = accountById.get(row.user_id);
    if (!account) continue;
    account.order_count += 1;
    if (row.created_at.getTime() >= range.from.getTime()) account.order_in_range += 1;
    if (row.status !== "paid" || row.total_amount <= 0) continue;
    const applied = row.receivable
      ? row.receivable.payments.reduce((sum, payment) => sum + payment.applied_amount, 0)
      : 0;
    const writtenOff = row.receivable
      ? row.receivable.adjustments.reduce((sum, adjustment) => sum + adjustment.amount, 0)
      : 0;
    const outstanding = row.receivable
      ? computeOutstanding(row.receivable.amount_due, applied, writtenOff)
      : 0;
    const inRange = row.created_at.getTime() >= range.from.getTime();
    account.paid_order_count += 1;
    account.paid_amount_lifetime += row.total_amount;
    if (inRange) {
      account.paid_in_range = true;
      account.paid_amount_in_range += row.total_amount;
    }
    if (outstanding > 0) {
      account.outstanding_order_count += 1;
      account.outstanding_amount_lifetime += outstanding;
    } else {
      account.settled_order_count += 1;
      account.settled_amount_lifetime += row.total_amount;
      if (inRange) account.settled_in_range = true;
    }
    if (!account.first_paid_at || row.created_at < account.first_paid_at) account.first_paid_at = row.created_at;
    if (!account.last_paid_at || row.created_at > account.last_paid_at) account.last_paid_at = row.created_at;
  }

  for (const row of refunds) {
    const account = accountById.get(row.user_id);
    if (account) account.refund_amount_in_range += row.amount;
  }
  for (const row of walletBalances) {
    const account = accountById.get(row.user_id);
    if (account) account.wallet_balance = row.closing_balance;
  }

  const accounts = [...accountById.values()].map((account) => {
    const has_purchased = account.paid_order_count > 0;
    const has_settled = account.settled_order_count > 0;
    return {
      ...account,
      has_purchased,
      has_settled,
      is_free: !has_purchased,
      segment: has_settled ? ("settled" as const) : has_purchased ? ("purchased" as const) : ("free" as const),
    };
  });

  return {
    range,
    cases,
    orders,
    orderItems,
    deposits,
    transactions,
    walletBalances,
    walletBalance,
    walletCount,
    receivables,
    discounts,
    refunds,
    accounts,
    devUserCount,
    counts: {
      orders: orders.length,
      cases: cases.length,
      deposits: deposits.length,
      transactions: transactions.length,
      receivables: receivables.length,
      discounts: discounts.length,
      accounts: accounts.length,
      orderItems: orderItems.length,
      refunds: refunds.length,
      walletBalances: walletBalances.length,
    },
  };
}

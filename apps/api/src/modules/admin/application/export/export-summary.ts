import type { ExportDataset } from "./export-dataset.js";

export interface SummaryRow {
  label: string;
  value: number | string | null;
  money?: boolean;
  percent?: boolean;
  note?: string;
}

export interface ExportSummary {
  kpi: SummaryRow[];
  accountingInRange: SummaryRow[];
  balances: SummaryRow[];
  reconciliation: SummaryRow[];
}

function rate(numerator: number, denominator: number | null): number | null {
  if (!denominator) return null;
  return numerator / denominator;
}

function paycheck(value: number | null): number | string | null {
  return value === null ? "—" : value;
}

export function computeExportSummary(dataset: ExportDataset): ExportSummary {
  const allOrders = dataset.orders;
  const paidOrders = allOrders.filter((row) => row.status === "paid");
  const outstandingOrders = paidOrders.filter((row) => row.receivable_outstanding > 0);
  const depositVerified = dataset.deposits.filter((row) => row.in_range && row.status === "verified");
  const depositPending = dataset.deposits.filter((row) => row.in_range && row.status === "pending");
  const depositRejected = dataset.deposits.filter((row) => row.in_range && row.status === "rejected");
  const pendingCarry = dataset.deposits.filter((row) => !row.in_range && row.status === "pending");
  const withdrawals = dataset.transactions.filter((row) => row.type === "withdrawal" && row.amount < 0);
  const refunds = dataset.transactions.filter((row) => row.type === "refund");
  const withdrawalsAbs = withdrawals.reduce((sum, row) => sum + Math.abs(row.amount), 0);
  const refundTotal = refunds.reduce((sum, row) => sum + Math.abs(row.amount), 0);

  const allOrderTotal = allOrders.reduce((sum, row) => sum + row.total_amount, 0);
  const paidTotal = paidOrders.reduce((sum, row) => sum + row.total_amount, 0);
  const listTotal = allOrders.reduce((sum, row) => sum + (row.list_price ?? 0), 0);
  const discountTotal = allOrders.reduce((sum, row) => sum + row.discount_amount, 0);
  const creditsTotal = allOrders.reduce((sum, row) => sum + row.credits, 0);
  const cashFromOrders = paidOrders.reduce(
    (sum, row) => sum + Math.max(0, row.total_amount - row.receivable_outstanding),
    0,
  );
  const outstandingFromOrders = outstandingOrders.reduce(
    (sum, row) => sum + row.receivable_outstanding,
    0,
  );
  const netRevenue = paidTotal - refundTotal;

  const stageCount = new Map<string, number>();
  for (const row of dataset.cases) {
    stageCount.set(row.user_facing_stage, (stageCount.get(row.user_facing_stage) ?? 0) + 1);
  }
  const overdueSla = dataset.cases.filter(
    (row) =>
      row.sla_deadline_at !== null &&
      row.sla_deadline_at.getTime() < dataset.range.asOf.getTime() &&
      row.internal_status !== "done" &&
      row.internal_status !== "cancelled",
  );
  const createdCases = dataset.cases.filter((row) => row.created_in_range).length;
  const activeCases = dataset.cases.filter((row) => row.active_at_end).length;

  const verifiedTotal = depositVerified.reduce((sum, row) => sum + row.amount, 0);
  const autoTotal = depositVerified
    .filter((row) => row.verification_source === "auto")
    .reduce((sum, row) => sum + row.amount, 0);
  const manualTotal = verifiedTotal - autoTotal;

  const pendingCarryTotal = pendingCarry.reduce((sum, row) => sum + row.amount, 0);
  const receivableTotal = dataset.receivables.reduce((sum, row) => sum + row.outstanding, 0);
  const receivableOverdue = dataset.receivables.filter((row) => row.overdue);
  const walletOpening = dataset.walletBalances.reduce((sum, row) => sum + row.opening_balance, 0);

  const mismatchOrders = allOrders.filter((row) => row.mismatch);
  const mismatchTotal = mismatchOrders.reduce((sum, row) => sum + row.total_amount, 0);

  const reconcileDiff =
    dataset.range.preset === "all" ? verifiedTotal - withdrawalsAbs - dataset.walletBalance : null;

  const accounts = dataset.accounts;
  const newAccounts = accounts.filter((row) => row.signup_in_range);
  const verifiedAccounts = accounts.filter((row) => row.email_verified);
  const freeAccounts = accounts.filter((row) => row.is_free);
  const purchasedAccounts = accounts.filter((row) => row.has_purchased);
  const settledAccounts = accounts.filter((row) => row.has_settled);
  const accountsWithCases = accounts.filter((row) => row.case_count > 0);
  const accountRevenue = settledAccounts.reduce((sum, row) => sum + row.settled_amount_lifetime, 0);
  const purchasedRevenue = purchasedAccounts.reduce((sum, row) => sum + row.paid_amount_lifetime, 0);

  return {
    kpi: [
      { label: "Tổng đơn", value: allOrders.length },
      { label: "Đơn đã thanh toán", value: paidOrders.length },
      { label: "Đơn chờ thanh toán", value: allOrders.filter((row) => row.status === "pending").length },
      { label: "Đơn huỷ", value: allOrders.filter((row) => row.status === "cancelled").length },
      { label: "Đơn hoàn", value: allOrders.filter((row) => row.status === "refunded").length },
      { label: "Tổng giá trị đơn (mọi trạng thái)", value: allOrderTotal, money: true },
      { label: "Tổng giá niêm yết", value: listTotal, money: true },
      { label: "Tổng giảm giá", value: discountTotal, money: true },
      { label: "Doanh thu (đơn đã thanh toán)", value: paidTotal, money: true },
      { label: "Tiền đã thu từ đơn", value: cashFromOrders, money: true },
      { label: "Còn phải thu từ đơn", value: outstandingFromOrders, money: true },
      { label: "Hoàn tiền trong kỳ", value: refundTotal, money: true },
      { label: "Doanh thu thuần", value: netRevenue, money: true, note: "Doanh thu đã thanh toán − hoàn tiền" },
      { label: "Đơn ví (đã thanh toán)", value: paidOrders.filter((row) => row.payment_kind === "wallet").length },
      { label: "Đơn trả sau (đã thanh toán)", value: paidOrders.filter((row) => row.payment_kind === "paylater").length },
      { label: "Đơn miễn phí (đã thanh toán)", value: paidOrders.filter((row) => row.payment_kind === "free").length },
      { label: "Số lượt đã cấp", value: creditsTotal },
      { label: "Tổng hồ sơ", value: dataset.cases.length },
      { label: "Hồ sơ tạo mới trong kỳ", value: createdCases },
      { label: "Hồ sơ còn hoạt động", value: activeCases },
      ...["intake", "submitted", "under_review", "completed", "rejected"].map((stage) => ({
        label: `Hồ sơ · ${stage}`,
        value: stageCount.get(stage) ?? 0,
      })),
      { label: "Hồ sơ quá hạn SLA", value: overdueSla.length },
      { label: "Tổng tài khoản", value: accounts.length },
      { label: "Đăng ký mới trong kỳ", value: newAccounts.length },
      { label: "Tài khoản đã xác thực email", value: verifiedAccounts.length },
      { label: "Tài khoản có hồ sơ", value: accountsWithCases.length },
      { label: "User free", value: freeAccounts.length },
      { label: "User đã mua", value: purchasedAccounts.length },
      { label: "User đã trả tiền", value: settledAccounts.length },
      { label: "Tỷ lệ free → đã mua", value: rate(purchasedAccounts.length, accounts.length), percent: true },
      { label: "Tỷ lệ free → đã trả tiền", value: rate(settledAccounts.length, accounts.length), percent: true },
      { label: "ARPPU (user đã trả tiền)", value: rate(accountRevenue, settledAccounts.length), money: true },
      { label: "Doanh thu / user đã mua", value: rate(purchasedRevenue, purchasedAccounts.length), money: true },
    ],
    accountingInRange: [
      { label: "Tiền đã thu (nạp đã duyệt)", value: verifiedTotal, money: true },
      { label: "Nạp chờ duyệt (trong kỳ)", value: depositPending.reduce((sum, row) => sum + row.amount, 0), money: true },
      { label: "Nạp bị từ chối", value: depositRejected.reduce((sum, row) => sum + row.amount, 0), money: true },
      { label: "Thu tự động SePay", value: autoTotal, money: true },
      { label: "Thu ảnh chuyển khoản", value: manualTotal, money: true },
      { label: "Hoàn tiền trong kỳ", value: refundTotal, money: true },
      { label: "Doanh thu thuần", value: netRevenue, money: true },
      { label: "Còn phải thu từ đơn", value: outstandingFromOrders, money: true },
      { label: "Số đơn lệch", value: mismatchOrders.length },
      { label: "Tiền đơn lệch", value: mismatchTotal, money: true },
      { label: "Mã giảm giá đã dùng", value: dataset.discounts.length },
      { label: "Giá trị đơn có mã", value: dataset.discounts.reduce((sum, row) => sum + row.order_total, 0), money: true },
      { label: "Giảm giá theo mã", value: dataset.discounts.reduce((sum, row) => sum + row.discount_amount, 0), money: true },
    ],
    balances: [
      { label: "Số dư ví đầu kỳ", value: walletOpening, money: true },
      { label: "Số dư ví còn lại (nợ với khách)", value: dataset.walletBalance, money: true, note: `${dataset.walletCount} ví có giao dịch` },
      { label: "Số ví có giao dịch", value: dataset.walletCount },
      { label: "Nạp chờ duyệt trước kỳ", value: pendingCarry.length, note: "khoản" },
      { label: "Tiền nạp chờ trước kỳ", value: pendingCarryTotal, money: true },
      { label: "Công nợ còn lại", value: receivableTotal, money: true },
      { label: "Số khoản quá hạn", value: receivableOverdue.length },
    ],
    reconciliation: [
      {
        label: "Nạp đã duyệt − chi tiêu − số dư ví",
        value: paycheck(reconcileDiff),
        money: true,
        note: dataset.range.preset === "all" ? "0 là khớp" : "chỉ đối chiếu khi chọn Tất cả",
      },
      { label: "Tổng chi tiêu ví trong kỳ", value: withdrawalsAbs, money: true },
    ],
  };
}

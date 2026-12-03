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
  const inRangeOrders = dataset.orders;
  const depositVerified = dataset.deposits.filter((row) => row.in_range && row.status === "verified");
  const depositPending = dataset.deposits.filter((row) => row.in_range && row.status === "pending");
  const depositRejected = dataset.deposits.filter((row) => row.in_range && row.status === "rejected");
  const pendingCarry = dataset.deposits.filter((row) => !row.in_range && row.status === "pending");
  const withdrawals = dataset.transactions.filter((row) => row.type === "withdrawal" && row.amount < 0);
  const withdrawalsAbs = withdrawals.reduce((sum, row) => sum + Math.abs(row.amount), 0);

  const total = inRangeOrders.reduce((sum, row) => sum + row.total_amount, 0);
  const listTotal = inRangeOrders.reduce((sum, row) => sum + (row.list_price ?? 0), 0);
  const discountTotal = inRangeOrders.reduce((sum, row) => sum + row.discount_amount, 0);
  const creditsTotal = inRangeOrders.reduce((sum, row) => sum + row.credits, 0);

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

  const verifiedTotal = depositVerified.reduce((sum, row) => sum + row.amount, 0);
  const autoTotal = depositVerified
    .filter((row) => row.verification_source === "auto")
    .reduce((sum, row) => sum + row.amount, 0);
  const manualTotal = verifiedTotal - autoTotal;

  const pendingCarryTotal = pendingCarry.reduce((sum, row) => sum + row.amount, 0);
  const receivableTotal = dataset.receivables.reduce((sum, row) => sum + row.outstanding, 0);
  const receivableOverdue = dataset.receivables.filter((row) => row.overdue);

  const mismatchOrders = inRangeOrders.filter((row) => row.mismatch);
  const mismatchTotal = mismatchOrders.reduce((sum, row) => sum + row.total_amount, 0);

  const reconcileDiff =
    dataset.range.preset === "all" ? verifiedTotal - withdrawalsAbs - dataset.walletBalance : null;

  return {
    kpi: [
      { label: "Tổng đơn", value: inRangeOrders.length },
      { label: "Tổng giá niêm yết", value: listTotal, money: true },
      { label: "Tổng giảm giá", value: discountTotal, money: true },
      { label: "Doanh thu (đơn đã thanh toán)", value: total, money: true },
      { label: "Đơn ví", value: inRangeOrders.filter((row) => row.payment_kind === "wallet").length },
      { label: "Đơn trả sau", value: inRangeOrders.filter((row) => row.payment_kind === "paylater").length },
      { label: "Đơn miễn phí", value: inRangeOrders.filter((row) => row.payment_kind === "free").length },
      { label: "Số lượt đã cấp", value: creditsTotal },
      { label: "Tổng hồ sơ", value: dataset.cases.length },
      ...["intake", "submitted", "under_review", "completed", "rejected"].map((stage) => ({
        label: `Hồ sơ · ${stage}`,
        value: stageCount.get(stage) ?? 0,
      })),
      { label: "Hồ sơ quá hạn SLA", value: overdueSla.length },
    ],
    accountingInRange: [
      { label: "Tiền đã thu (nạp đã duyệt)", value: verifiedTotal, money: true },
      { label: "Nạp chờ duyệt (trong kỳ)", value: depositPending.reduce((sum, row) => sum + row.amount, 0), money: true },
      { label: "Nạp bị từ chối", value: depositRejected.reduce((sum, row) => sum + row.amount, 0), money: true },
      { label: "Thu tự động SePay", value: autoTotal, money: true },
      { label: "Thu ảnh chuyển khoản", value: manualTotal, money: true },
      { label: "Thu từ hoàn tiền", value: 0, money: true },
      { label: "Thu khác", value: 0, money: true },
      { label: "Số đơn lệch", value: mismatchOrders.length },
      { label: "Tiền đơn lệch", value: mismatchTotal, money: true },
      { label: "Mã giảm giá đã dùng", value: dataset.discounts.length },
      { label: "Giá trị đơn có mã", value: dataset.discounts.reduce((sum, row) => sum + row.order_total, 0), money: true },
    ],
    balances: [
      { label: "Số dư ví còn lại (nợ với khách)", value: dataset.walletBalance, money: true, note: `${dataset.walletCount} ví có giao dịch` },
      { label: "Số ví còn tiền", value: dataset.walletCount },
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

import type { FundingLedgerRow, FundingLine } from "../domain/order-funding.js";
import type {
  AdminOrderFundingMethod,
  AdminOrderFundingPart,
  AdminOrderReceivable,
  AdminOrderWalletRow,
} from "./admin-orders.dto.js";
import type { AdminOrderRecord } from "../infrastructure/admin-order.repository.js";
import { computeOutstanding } from "../../receivables/domain/receivable.domain.js";

export interface DepositOrigin {
  id: string;
  transfer_content: string;
  bank_transaction_id: string | null;
  verification_source: string | null;
  proof_file_url: string | null;
  bank_credited_at: Date | null;
}

export interface ReceivableOrigin {
  id: string;
  code: string;
  amount_due: number;
}

export interface CaseOrigin {
  id: string;
  case_code: string;
}

export function toReceivableView(
  receivable: AdminOrderRecord["receivable"],
): AdminOrderReceivable | null {
  if (!receivable) return null;
  const applied = receivable.payments.reduce((sum, payment) => sum + payment.applied_amount, 0);
  const writtenOff = receivable.adjustments.reduce((sum, adjustment) => sum + adjustment.amount, 0);
  return {
    id: receivable.id,
    code: receivable.code,
    amount_due: receivable.amount_due,
    outstanding: computeOutstanding(receivable.amount_due, applied, writtenOff),
  };
}

export interface FundingContext {
  deposits: Map<string, DepositOrigin>;
  receivables: Map<string, ReceivableOrigin>;
  cases: Map<string, CaseOrigin>;
}

export function buildFundingContext(
  deposits: DepositOrigin[],
  receivables: ReceivableOrigin[],
  cases: CaseOrigin[],
): FundingContext {
  return {
    deposits: new Map(deposits.map((d) => [d.id, d])),
    receivables: new Map(receivables.map((r) => [r.id, r])),
    cases: new Map(cases.map((c) => [c.id, c])),
  };
}

export type FundingMethod = AdminOrderFundingMethod;

export function classifyFundingLine(line: FundingLine, ctx: FundingContext): FundingMethod {
  if (line.credit_type === "deposit") {
    const deposit = line.credit_source_id ? ctx.deposits.get(line.credit_source_id) : undefined;
    return deposit?.verification_source === "auto" && deposit.bank_transaction_id ? "auto" : "manual";
  }
  if (line.credit_type === "refund") return "refund";
  if (line.credit_type === "adjustment") return "paylater";
  return "other";
}

function fundingLabel(line: FundingLine, ctx: FundingContext, method: FundingMethod): string {
  if (method === "auto") return "SePay";
  if (method === "manual") return "Ảnh chuyển khoản";
  if (method === "refund") {
    const code = line.credit_source_id ? ctx.cases.get(line.credit_source_id)?.case_code : undefined;
    return code ? `Hoàn tiền hồ sơ ${code}` : "Hoàn tiền hồ sơ";
  }
  if (method === "paylater") {
    const code = line.credit_source_id ? ctx.receivables.get(line.credit_source_id)?.code : undefined;
    return code ? `Mua trả sau ${code}` : "Mua trả sau";
  }
  return "Khác";
}

const METHOD_ORDER: FundingMethod[] = ["auto", "manual", "refund", "paylater", "other"];

/** Named funding parts for the order list: "Ảnh chuyển khoản 60,000", "Hoàn tiền hồ sơ NX-1 19,000". */
export function describeFundingParts(lines: FundingLine[], ctx: FundingContext): AdminOrderFundingPart[] {
  const grouped = new Map<string, AdminOrderFundingPart>();
  for (const line of lines) {
    const method = classifyFundingLine(line, ctx);
    const label = fundingLabel(line, ctx, method);
    const key = `${method}:${label}`;
    const existing = grouped.get(key);
    if (existing) existing.amount += line.amount;
    else grouped.set(key, { method, amount: line.amount, label });
  }
  return [...grouped.values()].sort((a, b) => METHOD_ORDER.indexOf(a.method) - METHOD_ORDER.indexOf(b.method));
}

export function summarizeFunding(lines: FundingLine[], ctx: FundingContext) {
  let auto = 0;
  let manual = 0;
  let other = 0;
  for (const line of lines) {
    const method = classifyFundingLine(line, ctx);
    if (method === "auto") auto += line.amount;
    else if (method === "manual") manual += line.amount;
    else other += line.amount;
  }
  return { funding: { auto, manual, other }, allocated: auto + manual + other };
}

const vnd = (amount: number) => `${Math.round(amount).toLocaleString("en-US")} VND`;

/** Human reason for a wallet mismatch; the UI shows it next to the warning badge. */
export function describeMismatch(totalAmount: number, allocated: number, mismatch: boolean): string | null {
  if (!mismatch) return null;
  const gap = totalAmount - allocated;
  if (gap > 0) return `Thiếu ${vnd(gap)} trong sổ ví trước giao dịch`;
  if (gap < 0) return `Sổ ví ghi vượt ${vnd(-gap)} so với giá trị đơn`;
  return "Sổ ví bị đứt quãng, không khớp số dư";
}

/** Vietnamese label and code for one wallet ledger row. */
export function describeWalletRow(
  row: FundingLedgerRow,
  ctx: FundingContext,
): Pick<AdminOrderWalletRow, "type_label" | "reference_label" | "reference_kind"> {
  const sourceId = row.source_id;
  const reference = (
    label: string | null | undefined,
    kind: AdminOrderWalletRow["reference_kind"],
  ): Pick<AdminOrderWalletRow, "reference_label" | "reference_kind"> =>
    label ? { reference_label: label, reference_kind: kind } : { reference_label: null, reference_kind: null };

  if (row.type === "deposit") {
    return { type_label: "Nạp tiền", ...reference(sourceId ? ctx.deposits.get(sourceId)?.transfer_content : null, "deposit") };
  }
  if (row.type === "withdrawal") {
    if (row.source_type === "order" && sourceId) {
      return { type_label: "Trừ tiền cho đơn", ...reference(`#${sourceId.slice(0, 8)}`, "order") };
    }
    return { type_label: "Trừ ví", ...reference(null, null) };
  }
  if (row.type === "adjustment") {
    return {
      type_label: "Cấp tiền mua trả sau",
      ...reference(sourceId ? ctx.receivables.get(sourceId)?.code : null, "receivable"),
    };
  }
  if (row.type === "refund") {
    return { type_label: "Hoàn tiền cho hồ sơ", ...reference(sourceId ? ctx.cases.get(sourceId)?.case_code : null, "case") };
  }
  if (row.type === "migration") return { type_label: "Chuyển dữ liệu", ...reference(null, null) };
  if (row.type === "service_payment") return { type_label: "Trả tiền dịch vụ", ...reference(null, null) };
  return { type_label: row.type, ...reference(null, null) };
}

export function readOrderMeta(order: AdminOrderRecord) {
  const raw = order.metadata_json;
  const meta = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const listPrice = typeof meta.list_price === "number" ? meta.list_price : null;
  const discountCode =
    typeof meta.discount_code === "string" ? meta.discount_code : (order.discount_redemption?.code.code ?? null);
  return { list_price: listPrice, discount_code: discountCode };
}

export function paymentKindFor(order: AdminOrderRecord): "wallet" | "paylater" | "free" {
  if (order.receivable) return "paylater";
  if (order.total_amount === 0) return "free";
  return "wallet";
}

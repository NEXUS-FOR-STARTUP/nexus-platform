import type { FundingLine } from "../domain/order-funding.js";
import type { AdminOrderRecord } from "../infrastructure/admin-order.repository.js";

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

export type FundingMethod = "auto" | "manual" | "refund" | "paylater" | "other";

export function classifyFundingLine(line: FundingLine, ctx: FundingContext): FundingMethod {
  if (line.credit_type === "deposit") {
    const deposit = line.credit_source_id ? ctx.deposits.get(line.credit_source_id) : undefined;
    return deposit?.verification_source === "auto" && deposit.bank_transaction_id ? "auto" : "manual";
  }
  if (line.credit_type === "refund") return "refund";
  if (line.credit_type === "adjustment") return "paylater";
  return "other";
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

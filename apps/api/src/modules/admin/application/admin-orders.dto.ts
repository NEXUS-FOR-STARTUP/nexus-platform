export interface AdminOrderFunding {
  auto: number;
  manual: number;
  other: number;
}

export type AdminOrderFundingMethod = "auto" | "manual" | "refund" | "paylater" | "other";

export interface AdminOrderFundingPart {
  method: AdminOrderFundingMethod;
  amount: number;
  label: string;
}

export interface AdminOrderReceivable {
  id: string;
  code: string;
  amount_due: number;
  outstanding: number;
}

export interface AdminOrderListItem {
  id: string;
  user: { id: string; name: string; email: string; display_username: string | null; is_dev: boolean } | null;
  total_amount: number;
  list_price: number | null;
  discount_code: string | null;
  status: string;
  created_at: string;
  credits: number;
  case_ids: string[];
  case_codes: string[];
  payment_kind: "wallet" | "paylater" | "free";
  funding: AdminOrderFunding | null;
  funding_parts: AdminOrderFundingPart[];
  allocation_mismatch: boolean;
  mismatch_reason: string | null;
  receivable: AdminOrderReceivable | null;
}

export interface AdminOrdersResponse {
  items: AdminOrderListItem[];
  total: number;
  limit: number;
  offset: number;
  kpis: {
    orders: number;
    amount: number;
    sepay_collected: number;
    receivable_due: number;
  };
}

export interface AdminOrderFundingLine {
  order_id: string;
  amount: number;
  method: AdminOrderFundingMethod;
  credit_type: string;
  credit_source_id: string | null;
  transfer_content: string | null;
  bank_transaction_id: string | null;
  proof_file_url: string | null;
  case_code: string | null;
  case_id: string | null;
  receivable_code: string | null;
}

export interface AdminOrderCreditRow {
  id: string;
  case_id: string;
  case_code: string;
  service_type: string | null;
  amount: number;
  balance_after: number;
  created_at: string;
}

export interface AdminOrderWalletRow {
  id: string;
  type: string;
  type_label: string;
  amount: number;
  balance_before: number;
  balance_after: number;
  source_id: string | null;
  reference_label: string | null;
  reference_kind: "order" | "deposit" | "receivable" | "case" | null;
  created_at: string;
  is_order_withdrawal: boolean;
}

export interface AdminOrderItemRow {
  id: string;
  service_type: string;
  quantity: number;
  unit_price: number;
  amount: number;
  package_name: string | null;
}

export interface AdminOrderDetail extends AdminOrderListItem {
  items: AdminOrderItemRow[];
  credit_rows: AdminOrderCreditRow[];
  funding_lines: AdminOrderFundingLine[];
  wallet_ledger: AdminOrderWalletRow[];
  wallet_ledger_total: number;
}

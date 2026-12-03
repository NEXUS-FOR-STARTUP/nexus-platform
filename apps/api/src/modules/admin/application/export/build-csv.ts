import type { AdminExportCsvResource } from "@repo/validation";
import { serializeCsvRow } from "../csv-serialize.js";
import { COLUMN_DICTIONARY } from "./export-labels.js";
import { computeExportSummary } from "./export-summary.js";
import type { ExportDataset } from "./export-dataset.js";

export type CsvResource = AdminExportCsvResource | "dictionary";

function iso(value: Date | null | undefined): string {
  return value ? value.toISOString() : "";
}

function buildRows(dataset: ExportDataset, resource: CsvResource): { headers: string[]; rows: unknown[][] } {
  if (resource === "cases") {
    return {
      headers: [
        "id", "case_code", "group_no", "team_name", "school", "owner_id", "owner_email",
        "package_id", "package_name", "price", "user_facing_stage", "internal_status",
        "payment_status", "supporter_id", "supporter_name", "credits", "order_count",
        "created_at", "deadline", "sla_deadline_at", "created_in_range", "active_at_end",
      ],
      rows: dataset.cases.map((row) => [
        row.id, row.case_code, row.group_no ?? "", row.team_name ?? "", row.school ?? "",
        row.owner_id, row.owner_email, row.package_id ?? "", row.package_name ?? "", row.price,
        row.user_facing_stage, row.internal_status, row.payment_status, row.supporter_id ?? "",
        row.supporter_name ?? "", row.credits, row.order_count, iso(row.created_at),
        iso(row.deadline), iso(row.sla_deadline_at), row.created_in_range, row.active_at_end,
      ]),
    };
  }
  if (resource === "accounts") {
    return {
      headers: [
        "user_id", "name", "email", "display_username", "role", "created_at", "email_verified",
        "banned", "is_dev", "signup_in_range", "case_count", "active_case_count",
        "case_created_in_range", "free_case_count", "paid_case_count", "order_count",
        "order_in_range", "paid_order_count", "settled_order_count", "outstanding_order_count",
        "paid_amount_lifetime", "paid_amount_in_range", "settled_amount_lifetime",
        "outstanding_amount_lifetime", "refund_amount_in_range", "first_paid_at", "last_paid_at",
        "wallet_balance", "has_purchased", "has_settled", "is_free", "segment",
        "paid_in_range", "settled_in_range",
      ],
      rows: dataset.accounts.map((row) => [
        row.user_id, row.name, row.email, row.display_username ?? "", row.role, iso(row.created_at),
        row.email_verified, row.banned, row.is_dev, row.signup_in_range, row.case_count,
        row.active_case_count, row.case_created_in_range, row.free_case_count, row.paid_case_count,
        row.order_count, row.order_in_range, row.paid_order_count, row.settled_order_count,
        row.outstanding_order_count, row.paid_amount_lifetime, row.paid_amount_in_range,
        row.settled_amount_lifetime, row.outstanding_amount_lifetime, row.refund_amount_in_range,
        iso(row.first_paid_at), iso(row.last_paid_at), row.wallet_balance, row.has_purchased,
        row.has_settled, row.is_free, row.segment, row.paid_in_range, row.settled_in_range,
      ]),
    };
  }
  if (resource === "deposits") {
    return {
      headers: [
        "id", "user_id", "user_email", "amount", "currency", "transfer_content", "status",
        "rejection_reason", "bank_transaction_id", "bank_credited_at", "verified_by",
        "verification_source", "created_at", "in_range", "pending_days",
      ],
      rows: dataset.deposits.map((row) => [
        row.id, row.user_id, row.user_email, row.amount, row.currency, row.transfer_content,
        row.status, row.rejection_reason ?? "", row.bank_transaction_id ?? "",
        iso(row.bank_credited_at), row.verified_by_name ?? "", row.verification_source,
        iso(row.created_at), row.in_range, row.pending_days ?? "",
      ]),
    };
  }
  if (resource === "transactions") {
    return {
      headers: [
        "id", "wallet_id", "user_id", "user_email", "type", "amount", "currency",
        "balance_before", "balance_after", "source_type", "source_id", "reference_type",
        "reference_id", "created_at",
      ],
      rows: dataset.transactions.map((row) => [
        row.id, row.wallet_id, row.user_id, row.user_email, row.type, row.amount, row.currency,
        row.balance_before, row.balance_after, row.source_type, row.source_id ?? "",
        row.reference_type ?? "", row.reference_id ?? "", iso(row.created_at),
      ]),
    };
  }
  if (resource === "wallet-balances") {
    return {
      headers: [
        "wallet_id", "user_id", "user_name", "user_email", "opening_balance",
        "closing_balance", "transaction_count",
      ],
      rows: dataset.walletBalances.map((row) => [
        row.wallet_id, row.user_id, row.user_name, row.user_email, row.opening_balance,
        row.closing_balance, row.transaction_count,
      ]),
    };
  }
  if (resource === "orders") {
    const itemsByOrder = new Map<string, string>();
    for (const item of dataset.orderItems) {
      const existing = itemsByOrder.get(item.order_id);
      const label = `${item.service_type} x${item.quantity}`;
      itemsByOrder.set(item.order_id, existing ? `${existing}; ${label}` : label);
    }
    return {
      headers: [
        "id", "created_at", "user_id", "user_name", "user_email", "display_username",
        "total_amount", "currency", "status", "payment_kind", "list_price", "discount_amount",
        "discount_code", "credits", "case_ids", "case_codes", "wallet_transaction_id",
        "receivable_code", "receivable_outstanding", "mismatch", "item_service_types",
      ],
      rows: dataset.orders.map((row) => [
        row.id, iso(row.created_at), row.user_id, row.user_name, row.user_email,
        row.user_display ?? "", row.total_amount, "VND", row.status, row.payment_kind,
        row.list_price ?? "", row.discount_amount, row.discount_code ?? "", row.credits,
        row.case_ids.join(";"), row.case_codes.join("; "), row.wallet_transaction_id ?? "",
        row.receivable_code ?? "", row.receivable_outstanding, row.mismatch,
        itemsByOrder.get(row.id) ?? "",
      ]),
    };
  }
  if (resource === "order-items") {
    return {
      headers: [
        "id", "order_id", "service_type", "package_id", "package_name", "quantity",
        "unit_price", "amount",
      ],
      rows: dataset.orderItems.map((row) => [
        row.id, row.order_id, row.service_type, row.package_id ?? "", row.package_name ?? "",
        row.quantity, row.unit_price, row.amount,
      ]),
    };
  }
  if (resource === "receivables") {
    return {
      headers: [
        "id", "code", "created_at", "user_id", "customer_name", "customer_phone",
        "customer_email", "case_code", "amount_due", "paid", "outstanding", "due_at",
        "overdue", "aging_bucket", "payment_count", "last_payment_at", "adjustment_total",
        "review_reason", "in_range",
      ],
      rows: dataset.receivables.map((row) => [
        row.id, row.code, iso(row.created_at), row.user_id ?? "", row.customer_name,
        row.customer_phone ?? "", row.customer_email ?? "", row.case_code ?? "", row.amount_due,
        row.paid, row.outstanding, iso(row.due_at), row.overdue, row.aging_bucket,
        row.payment_count, iso(row.last_payment_at), row.adjustment_total,
        row.review_reason ?? "", row.in_range,
      ]),
    };
  }
  if (resource === "discounts") {
    return {
      headers: [
        "id", "created_at", "code", "percent_off", "service_type_name", "user_id", "user_email",
        "order_id", "order_status", "order_total", "list_price", "discount_amount",
      ],
      rows: dataset.discounts.map((row) => [
        row.id, iso(row.created_at), row.code, row.percent_off, row.service_type_name ?? "",
        row.user_id, row.user_email, row.order_id, row.order_status, row.order_total,
        row.list_price ?? "", row.discount_amount,
      ]),
    };
  }
  if (resource === "refunds") {
    return {
      headers: [
        "id", "created_at", "user_id", "user_email", "amount", "source_type", "source_id",
        "reference_type", "reference_id",
      ],
      rows: dataset.refunds.map((row) => [
        row.id, iso(row.created_at), row.user_id, row.user_email, row.amount, row.source_type,
        row.source_id ?? "", row.reference_type ?? "", row.reference_id ?? "",
      ]),
    };
  }
  if (resource === "kpi") {
    const summary = computeExportSummary(dataset);
    const rows: unknown[][] = [];
    for (const [group, items] of [
      ["KPI", summary.kpi],
      ["Kế toán trong kỳ", summary.accountingInRange],
      ["Số dư & công nợ", summary.balances],
      ["Đối chiếu", summary.reconciliation],
    ] as const) {
      for (const row of items) rows.push([group, row.label, row.value, row.note ?? ""]);
    }
    return { headers: ["group", "label", "value", "note"], rows };
  }
  return {
    headers: ["sheet", "column", "field", "type", "description"],
    rows: COLUMN_DICTIONARY.map((row) => [row.sheet, row.column, row.field, row.type, row.description]),
  };
}

export function countCsvRows(dataset: ExportDataset, resource: CsvResource): number {
  return buildRows(dataset, resource).rows.length;
}

export function buildCsv(dataset: ExportDataset, resource: CsvResource): string {
  const { headers, rows } = buildRows(dataset, resource);
  let csv = `\uFEFF${serializeCsvRow(headers)}`;
  for (const row of rows) csv += serializeCsvRow(row);
  return csv;
}

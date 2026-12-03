import type { AdminExportCsvResource } from "@repo/validation";
import { serializeCsvRow } from "../csv-serialize.js";
import { COLUMN_DICTIONARY } from "./export-labels.js";
import type { ExportDataset } from "./export-dataset.js";

export type CsvResource = AdminExportCsvResource | "dictionary";

function iso(value: Date | null | undefined): string {
  return value ? value.toISOString() : "";
}

function buildRows(dataset: ExportDataset, resource: CsvResource): { headers: string[]; rows: unknown[][] } {
  if (resource === "cases") {
    return {
      headers: [
        "id", "case_code", "group_no", "team_name", "school", "owner_email", "package_name",
        "price", "user_facing_stage", "internal_status", "payment_status", "supporter_name",
        "credits", "order_count", "created_at", "deadline", "sla_deadline_at",
      ],
      rows: dataset.cases.map((row) => [
        row.id, row.case_code, row.group_no ?? "", row.team_name ?? "", row.school ?? "",
        row.owner_email, row.package_name ?? "", row.price, row.user_facing_stage,
        row.internal_status, row.payment_status, row.supporter_name ?? "", row.credits,
        row.order_count, iso(row.created_at), iso(row.deadline), iso(row.sla_deadline_at),
      ]),
    };
  }
  if (resource === "deposits") {
    return {
      headers: [
        "id", "user_email", "amount", "currency", "transfer_content", "status", "rejection_reason",
        "bank_transaction_id", "bank_credited_at", "verified_by", "verification_source",
        "created_at", "in_range", "pending_days",
      ],
      rows: dataset.deposits.map((row) => [
        row.id, row.user_email, row.amount, "VND", row.transfer_content, row.status,
        row.rejection_reason ?? "", row.bank_transaction_id ?? "", iso(row.bank_credited_at),
        row.verified_by_name ?? "", row.verification_source, iso(row.created_at),
        row.in_range, row.pending_days ?? "",
      ]),
    };
  }
  if (resource === "transactions") {
    return {
      headers: [
        "id", "wallet_id", "user_email", "type", "amount", "currency", "balance_before",
        "balance_after", "source_type", "source_id", "reference_type", "reference_id", "created_at",
      ],
      rows: dataset.transactions.map((row) => [
        row.id, row.wallet_id, row.user_email, row.type, row.amount, "VND", row.balance_before,
        row.balance_after, row.source_type, row.source_id ?? "", row.reference_type ?? "",
        row.reference_id ?? "", iso(row.created_at),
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
        "id", "user_email", "total_amount", "currency", "status", "payment_kind",
        "list_price", "discount_amount", "discount_code", "credits", "case_codes",
        "receivable_outstanding", "mismatch", "item_service_types", "created_at",
      ],
      rows: dataset.orders.map((row) => [
        row.id, row.user_email, row.total_amount, "VND", row.status, row.payment_kind,
        row.list_price ?? "", row.discount_amount, row.discount_code ?? "", row.credits,
        row.case_codes.join("; "), row.receivable_outstanding, row.mismatch,
        itemsByOrder.get(row.id) ?? "",
        iso(row.created_at),
      ]),
    };
  }
  if (resource === "receivables") {
    return {
      headers: [
        "id", "code", "customer_name", "customer_phone", "customer_email", "case_code",
        "amount_due", "paid", "outstanding", "due_at", "overdue", "review_reason", "created_at",
      ],
      rows: dataset.receivables.map((row) => [
        row.id, row.code, row.customer_name, row.customer_phone ?? "", row.customer_email ?? "",
        row.case_code ?? "", row.amount_due, row.paid, row.outstanding, iso(row.due_at),
        row.overdue, row.review_reason ?? "", iso(row.created_at),
      ]),
    };
  }
  return {
    headers: ["sheet", "column", "field", "type", "description"],
    rows: COLUMN_DICTIONARY.map((row) => [row.sheet, row.column, row.field, row.type, row.description]),
  };
}

export function buildCsv(dataset: ExportDataset, resource: CsvResource): string {
  const { headers, rows } = buildRows(dataset, resource);
  let csv = `\uFEFF${serializeCsvRow(headers)}`;
  for (const row of rows) csv += serializeCsvRow(row);
  return csv;
}


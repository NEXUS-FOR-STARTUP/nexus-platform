import ExcelJS from "exceljs";
import { Buffer } from "node:buffer";
import { COLUMN_DICTIONARY, label } from "./export-labels.js";
import type { ExportDataset } from "./export-dataset.js";
import { computeExportSummary } from "./export-summary.js";
import type { ExportSection } from "./export-sections.js";
import { SECTION_SHEETS } from "./export-sections.js";
import { formatVnDateTime } from "./export-range.js";

const MONEY = '#,##0" đ"';
const DATE_TIME = "dd/mm/yyyy hh:mm";
const DATE_ONLY = "dd/mm/yyyy";
const PERCENT = "0.0%";

type CellFormat = "money" | "datetime" | "date" | "percent" | "int" | "boolean" | "text";

interface SheetSpec {
  name: string;
  headers: string[];
  widths: number[];
  rows: unknown[][];
  formats: Record<number, CellFormat>;
}

function addTableSheet(workbook: ExcelJS.Workbook, spec: SheetSpec): void {
  const sheet = workbook.addWorksheet(spec.name);
  sheet.addRow(spec.headers);
  for (const row of spec.rows) sheet.addRow(row);
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDDEBF7" } };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: spec.headers.length } };
  sheet.columns.forEach((column, index) => {
    column.width = spec.widths[index] ?? 16;
    const format = spec.formats[index + 1];
    if (format) column.numFmt = format === "money" ? MONEY : format === "datetime" ? DATE_TIME : format === "date" ? DATE_ONLY : format === "percent" ? PERCENT : "#,##0";
  });
}

function addSummarySheet(
  workbook: ExcelJS.Workbook,
  dataset: ExportDataset,
  sections: ExportSection[],
): void {
  const sheet = workbook.addWorksheet("Tổng hợp");
  const summary = computeExportSummary(dataset);
  sheet.columns = [
    { width: 18 },
    { width: 42 },
    { width: 18 },
    { width: 42 },
  ];
  sheet.addRow([`Báo cáo Nexus · ${dataset.range.label}`]);
  sheet.getRow(1).font = { bold: true, size: 14 };
  sheet.addRow([`Kỳ dữ liệu: ${dataset.range.fromDay} → ${dataset.range.toDay}`]);
  sheet.addRow([`Xuất lúc: ${formatVnDateTime(new Date())} (giờ Việt Nam) · Người xuất: admin`]);
  sheet.addRow([]);
  const headerRow = sheet.addRow(["Nhóm", "Chỉ số", "Giá trị", "Ghi chú"]);
  headerRow.font = { bold: true };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDDEBF7" } };

  const sectionRows: Array<{ section: ExportSection; title: string; rows: typeof summary.kpi }> = [
    { section: "summary", title: "KPI", rows: summary.kpi },
    { section: "accounting", title: "Kế toán trong kỳ", rows: summary.accountingInRange },
    { section: "accounting", title: "Số dư & công nợ", rows: summary.balances },
    { section: "accounting", title: "Đối chiếu", rows: summary.reconciliation },
  ];
  for (const block of sectionRows) {
    if (!sections.includes(block.section)) continue;
    for (const row of block.rows) {
      const excelRow = sheet.addRow([block.title, row.label, row.value, row.note ?? ""]);
      if (row.money) excelRow.getCell(3).numFmt = MONEY;
      if (row.percent) excelRow.getCell(3).numFmt = PERCENT;
    }
  }


}

export async function buildWorkbook(
  dataset: ExportDataset,
  sections: ExportSection[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Nexus Admin";
  workbook.created = new Date();

  const sheetNames = new Set<string>();
  for (const section of sections) {
    for (const name of SECTION_SHEETS[section]) sheetNames.add(name);
  }

  if (sections.includes("summary")) addSummarySheet(workbook, dataset, sections);

  const orderItemCount = new Map<string, number>();
  for (const item of dataset.orderItems) {
    orderItemCount.set(item.order_id, (orderItemCount.get(item.order_id) ?? 0) + 1);
  }

  const sheets: SheetSpec[] = [];

  if (sheetNames.has("Đơn hàng")) {
    sheets.push({
      name: "Đơn hàng",
      headers: [
        "Mã đơn", "Ngày tạo", "Người mua", "Email", "Tổng tiền", "Giá niêm yết",
        "Giảm giá", "Mã giảm giá", "Hình thức", "Trạng thái", "Số lượt", "Hồ sơ",
        "Công nợ còn lại", "Đối soát", "Hạng mục",
      ],
      widths: [38, 17, 24, 30, 14, 14, 12, 14, 11, 15, 9, 26, 14, 30, 24],
      rows: dataset.orders.map((row) => [
        row.id,
        row.created_at,
        row.user_name || row.user_email,
        row.user_email,
        row.total_amount,
        row.list_price ?? "",
        row.discount_amount,
        row.discount_code ?? "",
        label("payment_kind", row.payment_kind),
        label("order_status", row.status),
        row.credits,
        row.case_codes.join("; "),
        row.receivable_outstanding,
        row.mismatch ? "Lệch: thiếu giao dịch ví" : "OK",
        orderItemCount.get(row.id) ? `${orderItemCount.get(row.id)} hạng mục` : "Không có hạng mục",
      ]),
      formats: { 2: "datetime", 5: "money", 6: "money", 7: "money", 11: "int", 13: "money" },
    });
  }

  if (sheetNames.has("Chi tiết đơn")) {
    sheets.push({
      name: "Chi tiết đơn",
      headers: ["Mã đơn", "Dịch vụ", "Gói", "Số lượng", "Đơn giá", "Thành tiền"],
      widths: [38, 18, 28, 10, 14, 14],
      rows: dataset.orderItems.map((row) => [
        row.order_id,
        row.service_type,
        row.package_name ?? "",
        row.quantity,
        row.unit_price,
        row.amount,
      ]),
      formats: { 4: "int", 5: "money", 6: "money" },
    });
  }

  if (sheetNames.has("Nạp tiền")) {
    sheets.push({
      name: "Nạp tiền",
      headers: [
        "Mã", "Ngày tạo", "Người nạp", "Email", "Số tiền", "Nội dung", "Trạng thái",
        "Đối soát ngân hàng", "Người duyệt", "Nguồn duyệt", "Lý do từ chối",
        "Trong kỳ", "Chờ (ngày)",
      ],
      widths: [38, 17, 24, 30, 14, 30, 14, 22, 22, 16, 30, 10, 10],
      rows: dataset.deposits.map((row) => [
        row.id,
        row.created_at,
        row.user_name,
        row.user_email,
        row.amount,
        row.transfer_content,
        label("deposit_status", row.status),
        row.bank_transaction_id ?? "",
        row.verified_by_name ?? "",
        label("verification_source", row.verification_source),
        row.rejection_reason ?? "",
        row.in_range ? "Có" : "Không",
        row.pending_days ?? "",
      ]),
      formats: { 2: "datetime", 5: "money", 13: "int" },
    });
  }

  if (sheetNames.has("Giao dịch ví")) {
    sheets.push({
      name: "Giao dịch ví",
      headers: [
        "Mã", "Ngày tạo", "Email", "Loại", "Số tiền", "Số dư trước", "Số dư sau",
        "Nguồn", "Tham chiếu", "Ghi chú",
      ],
      widths: [38, 17, 30, 16, 14, 14, 14, 16, 38, 30],
      rows: dataset.transactions.map((row) => [
        row.id,
        row.created_at,
        row.user_email,
        label("wallet_tx_type", row.type),
        row.amount,
        row.balance_before,
        row.balance_after,
        label("source_type", row.source_type),
        row.reference_id ?? "",
        row.reference_type ?? "",
      ]),
      formats: { 2: "datetime", 5: "money", 6: "money", 7: "money" },
    });
  }

  if (sheetNames.has("Công nợ")) {
    sheets.push({
      name: "Công nợ",
      headers: [
        "Mã khoản", "Ngày tạo", "Khách", "Điện thoại", "Email", "Hồ sơ", "Phải thu",
        "Đã thu", "Còn lại", "Hạn", "Quá hạn", "Ghi chú",
      ],
      widths: [24, 17, 24, 16, 30, 18, 14, 14, 14, 13, 9, 40],
      rows: dataset.receivables.map((row) => [
        row.code,
        row.created_at,
        row.customer_name,
        row.customer_phone ?? "",
        row.customer_email ?? "",
        row.case_code ?? "",
        row.amount_due,
        row.paid,
        row.outstanding,
        row.due_at,
        row.overdue ? "Có" : "Không",
        row.review_reason ?? "",
      ]),
      formats: { 2: "datetime", 7: "money", 8: "money", 9: "money", 10: "date" },
    });
  }

  if (sheetNames.has("Hồ sơ")) {
    sheets.push({
      name: "Hồ sơ",
      headers: [
        "Mã hồ sơ", "Nhóm", "Tên nhóm", "Trường", "Đại diện", "Email", "Gói", "Giá",
        "Giai đoạn", "Trạng thái nội bộ", "Thanh toán", "Supporter", "Số lượt",
        "Số đơn", "Ngày tạo", "Hạn duyệt báo cáo",
      ],
      widths: [18, 8, 28, 24, 24, 30, 24, 13, 18, 24, 16, 24, 9, 9, 17, 17],
      rows: dataset.cases.map((row) => [
        row.case_code,
        row.group_no ?? "",
        row.team_name ?? "",
        row.school ?? "",
        row.owner_name,
        row.owner_email,
        row.package_name ?? "",
        row.price,
        label("user_facing_stage", row.user_facing_stage),
        label("internal_status", row.internal_status),
        label("payment_status", row.payment_status),
        row.supporter_name ?? "",
        row.credits,
        row.order_count,
        row.created_at,
        row.sla_deadline_at,
      ]),
      formats: { 8: "money", 15: "datetime", 16: "datetime" },
    });
  }

  for (const spec of sheets) addTableSheet(workbook, spec);



  if (sections.includes("summary")) {
    const dictionary: SheetSpec = {
      name: "Từ điển cột",
      headers: ["Sheet", "Cột", "Field", "Kiểu", "Mô tả"],
      widths: [18, 36, 34, 10, 70],
      rows: COLUMN_DICTIONARY.map((row) => [row.sheet, row.column, row.field, row.type, row.description]),
      formats: {},
    };
    addTableSheet(workbook, dictionary);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

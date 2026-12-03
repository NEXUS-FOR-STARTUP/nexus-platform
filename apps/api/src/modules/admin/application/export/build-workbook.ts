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

  if (sheetNames.has("Tài khoản")) {
    sheets.push({
      name: "Tài khoản",
      headers: [
        "Mã user", "Tên", "Email", "Username", "Vai trò", "Ngày đăng ký", "Xác thực email",
        "Bị ban", "Dev", "Đăng ký trong kỳ", "Tổng hồ sơ", "Hồ sơ đang mở",
        "Hồ sơ tạo trong kỳ", "Hồ sơ free", "Hồ sơ trả phí", "Tổng đơn", "Đơn trong kỳ",
        "Đơn đã TT", "Đơn đã trả đủ", "Đơn còn nợ", "Doanh thu lifetime", "Doanh thu trong kỳ",
        "Đã trả lifetime", "Còn nợ", "Hoàn tiền trong kỳ", "Lần trả đầu", "Lần trả cuối",
        "Số dư ví", "Đã mua", "Đã trả tiền", "Free", "Phân loại", "Mua trong kỳ", "Trả tiền trong kỳ",
      ],
      widths: [38, 24, 30, 20, 10, 17, 12, 8, 8, 12, 10, 12, 14, 10, 12, 10, 10, 10, 12, 10, 16, 16, 16, 12, 16, 17, 17, 14, 9, 11, 8, 12, 12, 14],
      rows: dataset.accounts.map((row) => [
        row.user_id, row.name, row.email, row.display_username ?? "", row.role,
        row.created_at, row.email_verified, row.banned, row.is_dev, row.signup_in_range,
        row.case_count, row.active_case_count, row.case_created_in_range, row.free_case_count,
        row.paid_case_count, row.order_count, row.order_in_range, row.paid_order_count,
        row.settled_order_count, row.outstanding_order_count, row.paid_amount_lifetime,
        row.paid_amount_in_range, row.settled_amount_lifetime, row.outstanding_amount_lifetime,
        row.refund_amount_in_range, row.first_paid_at, row.last_paid_at, row.wallet_balance,
        row.has_purchased, row.has_settled, row.is_free, label("account_segment", row.segment),
        row.paid_in_range, row.settled_in_range,
      ]),
      formats: {
        6: "datetime", 21: "money", 22: "money", 23: "money", 24: "money", 25: "money",
        26: "datetime", 27: "datetime", 28: "money",
      },
    });
  }

  if (sheetNames.has("Đơn hàng")) {
    sheets.push({
      name: "Đơn hàng",
      headers: [
        "Mã đơn", "Ngày tạo", "Mã user", "Người mua", "Email", "Username", "Tổng tiền",
        "Giá niêm yết", "Giảm giá", "Mã giảm giá", "Hình thức", "Trạng thái", "Số lượt",
        "Mã hồ sơ", "Hồ sơ", "Mã giao dịch ví", "Mã công nợ", "Công nợ còn lại", "Đối soát",
        "Hạng mục",
      ],
      widths: [38, 17, 38, 24, 30, 20, 14, 14, 12, 14, 11, 15, 9, 38, 26, 38, 24, 14, 30, 24],
      rows: dataset.orders.map((row) => [
        row.id, row.created_at, row.user_id, row.user_name || row.user_email, row.user_email,
        row.user_display ?? "", row.total_amount, row.list_price ?? "", row.discount_amount,
        row.discount_code ?? "", label("payment_kind", row.payment_kind), label("order_status", row.status),
        row.credits, row.case_ids.join("; "), row.case_codes.join("; "),
        row.wallet_transaction_id ?? "", row.receivable_code ?? "", row.receivable_outstanding,
        row.mismatch ? "Lệch: thiếu giao dịch ví" : "OK",
        orderItemCount.get(row.id) ? `${orderItemCount.get(row.id)} hạng mục` : "Không có hạng mục",
      ]),
      formats: { 2: "datetime", 7: "money", 8: "money", 9: "money", 13: "int", 18: "money" },
    });
  }

  if (sheetNames.has("Chi tiết đơn")) {
    sheets.push({
      name: "Chi tiết đơn",
      headers: ["Mã item", "Mã đơn", "Dịch vụ", "Mã gói", "Gói", "Số lượng", "Đơn giá", "Thành tiền"],
      widths: [38, 38, 18, 38, 28, 10, 14, 14],
      rows: dataset.orderItems.map((row) => [
        row.id, row.order_id, row.service_type, row.package_id ?? "", row.package_name ?? "",
        row.quantity, row.unit_price, row.amount,
      ]),
      formats: { 6: "int", 7: "money", 8: "money" },
    });
  }

  if (sheetNames.has("Mã giảm giá")) {
    sheets.push({
      name: "Mã giảm giá",
      headers: [
        "Mã redemption", "Ngày dùng", "Mã giảm giá", "% giảm", "Dịch vụ", "Mã user",
        "Email", "Mã đơn", "Trạng thái đơn", "Tổng đơn", "Giá niêm yết", "Giảm giá",
      ],
      widths: [38, 17, 16, 9, 18, 38, 30, 38, 15, 14, 14, 14],
      rows: dataset.discounts.map((row) => [
        row.id, row.created_at, row.code, row.percent_off / 100, row.service_type_name ?? "",
        row.user_id, row.user_email, row.order_id, label("order_status", row.order_status),
        row.order_total, row.list_price ?? "", row.discount_amount,
      ]),
      formats: { 2: "datetime", 4: "percent", 10: "money", 11: "money", 12: "money" },
    });
  }

  if (sheetNames.has("Nạp tiền")) {
    sheets.push({
      name: "Nạp tiền",
      headers: [
        "Mã", "Ngày tạo", "Mã user", "Người nạp", "Email", "Số tiền", "Tiền tệ", "Nội dung",
        "Trạng thái", "Đối soát ngân hàng", "Ngân hàng ghi có", "Người duyệt", "Nguồn duyệt",
        "Lý do từ chối", "Trong kỳ", "Chờ (ngày)",
      ],
      widths: [38, 17, 38, 24, 30, 14, 8, 30, 14, 22, 17, 22, 16, 30, 10, 10],
      rows: dataset.deposits.map((row) => [
        row.id, row.created_at, row.user_id, row.user_name, row.user_email, row.amount,
        row.currency, row.transfer_content, label("deposit_status", row.status),
        row.bank_transaction_id ?? "", row.bank_credited_at, row.verified_by_name ?? "",
        label("verification_source", row.verification_source), row.rejection_reason ?? "",
        row.in_range ? "Có" : "Không", row.pending_days ?? "",
      ]),
      formats: { 2: "datetime", 6: "money", 11: "datetime", 16: "int" },
    });
  }

  if (sheetNames.has("Giao dịch ví")) {
    sheets.push({
      name: "Giao dịch ví",
      headers: [
        "Mã", "Ngày tạo", "Mã ví", "Mã user", "Email", "Loại", "Số tiền", "Tiền tệ",
        "Số dư trước", "Số dư sau", "Nguồn", "Mã nguồn", "Loại tham chiếu", "Mã tham chiếu",
      ],
      widths: [38, 17, 38, 38, 30, 16, 14, 8, 14, 14, 16, 38, 18, 38],
      rows: dataset.transactions.map((row) => [
        row.id, row.created_at, row.wallet_id, row.user_id, row.user_email,
        label("wallet_tx_type", row.type), row.amount, row.currency, row.balance_before,
        row.balance_after, label("source_type", row.source_type), row.source_id ?? "",
        row.reference_type ?? "", row.reference_id ?? "",
      ]),
      formats: { 2: "datetime", 7: "money", 9: "money", 10: "money" },
    });
  }

  if (sheetNames.has("Số dư ví")) {
    sheets.push({
      name: "Số dư ví",
      headers: ["Mã ví", "Mã user", "Tên", "Email", "Số dư đầu kỳ", "Số dư cuối kỳ", "Số giao dịch"],
      widths: [38, 38, 24, 30, 16, 16, 12],
      rows: dataset.walletBalances.map((row) => [
        row.wallet_id, row.user_id, row.user_name, row.user_email, row.opening_balance,
        row.closing_balance, row.transaction_count,
      ]),
      formats: { 5: "money", 6: "money", 7: "int" },
    });
  }

  if (sheetNames.has("Công nợ")) {
    sheets.push({
      name: "Công nợ",
      headers: [
        "Mã khoản", "Ngày tạo", "Mã user", "Khách", "Điện thoại", "Email", "Hồ sơ", "Phải thu",
        "Đã thu", "Còn lại", "Hạn", "Quá hạn", "Tuổi nợ", "Số lần TT", "Lần TT cuối",
        "Điều chỉnh", "Ghi chú",
      ],
      widths: [24, 17, 38, 24, 16, 30, 18, 14, 14, 14, 13, 9, 10, 10, 17, 14, 40],
      rows: dataset.receivables.map((row) => [
        row.code, row.created_at, row.user_id ?? "", row.customer_name, row.customer_phone ?? "",
        row.customer_email ?? "", row.case_code ?? "", row.amount_due, row.paid, row.outstanding,
        row.due_at, row.overdue ? "Có" : "Không", row.aging_bucket, row.payment_count,
        row.last_payment_at, row.adjustment_total, row.review_reason ?? "",
      ]),
      formats: { 2: "datetime", 8: "money", 9: "money", 10: "money", 11: "date", 15: "datetime", 16: "money" },
    });
  }

  if (sheetNames.has("Hoàn tiền")) {
    sheets.push({
      name: "Hoàn tiền",
      headers: ["Mã", "Ngày tạo", "Mã user", "Email", "Số tiền", "Nguồn", "Mã nguồn", "Tham chiếu", "Mã tham chiếu"],
      widths: [38, 17, 38, 30, 14, 16, 38, 16, 38],
      rows: dataset.refunds.map((row) => [
        row.id, row.created_at, row.user_id, row.user_email, row.amount,
        label("source_type", row.source_type), row.source_id ?? "", row.reference_type ?? "",
        row.reference_id ?? "",
      ]),
      formats: { 2: "datetime", 5: "money" },
    });
  }

  if (sheetNames.has("Hồ sơ")) {
    sheets.push({
      name: "Hồ sơ",
      headers: [
        "Mã hồ sơ", "Nhóm", "Tên nhóm", "Trường", "Mã user", "Đại diện", "Email", "Mã gói",
        "Gói", "Giá", "Giai đoạn", "Trạng thái nội bộ", "Thanh toán", "Mã supporter",
        "Supporter", "Số lượt", "Số đơn", "Ngày tạo", "Hạn duyệt báo cáo", "Tạo trong kỳ",
        "Còn hoạt động",
      ],
      widths: [18, 8, 28, 24, 38, 24, 30, 38, 24, 13, 18, 24, 16, 38, 24, 9, 9, 17, 17, 10, 12],
      rows: dataset.cases.map((row) => [
        row.case_code, row.group_no ?? "", row.team_name ?? "", row.school ?? "", row.owner_id,
        row.owner_name, row.owner_email, row.package_id ?? "", row.package_name ?? "", row.price,
        label("user_facing_stage", row.user_facing_stage), label("internal_status", row.internal_status),
        label("payment_status", row.payment_status), row.supporter_id ?? "", row.supporter_name ?? "",
        row.credits, row.order_count, row.created_at, row.sla_deadline_at, row.created_in_range,
        row.active_at_end,
      ]),
      formats: { 10: "money", 18: "datetime", 19: "datetime" },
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

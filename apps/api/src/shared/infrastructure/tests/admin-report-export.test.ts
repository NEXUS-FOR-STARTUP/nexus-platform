import { test } from "node:test";
import assert from "node:assert";
import ExcelJS from "exceljs";
import type { ExportDataset, ExportOrderRow } from "../../../modules/admin/application/export/export-dataset.js";

process.env.NODE_ENV = "test";

function baseOrder(overrides: Partial<ExportOrderRow> = {}): ExportOrderRow {
  return {
    id: "order-1",
    created_at: new Date("2026-11-10T03:00:00Z"),
    user_id: "u1",
    user_name: "An",
    user_email: "an@example.com",
    user_display: "an",
    total_amount: 100,
    list_price: 120,
    discount_amount: 20,
    discount_code: "SALE20",
    payment_kind: "wallet",
    status: "paid",
    credits: 5,
    case_ids: ["case-1"],
    case_codes: ["CASE0001"],
    wallet_transaction_id: "t1",
    receivable_code: "CN0001",
    receivable_outstanding: 0,
    mismatch: false,
    mismatch_reason: null,
    ...overrides,
  };
}

function baseAccount(overrides: Partial<ExportDataset["accounts"][number]> = {}): ExportDataset["accounts"][number] {
  return {
    user_id: "u1",
    name: "An",
    email: "an@example.com",
    display_username: "an",
    role: "student",
    created_at: new Date("2026-11-01T03:00:00Z"),
    email_verified: true,
    banned: false,
    is_dev: false,
    signup_in_range: true,
    case_count: 1,
    active_case_count: 1,
    case_created_in_range: 1,
    free_case_count: 0,
    paid_case_count: 1,
    order_count: 2,
    order_in_range: 2,
    paid_order_count: 2,
    settled_order_count: 2,
    outstanding_order_count: 0,
    paid_in_range: true,
    settled_in_range: true,
    paid_amount_lifetime: 150,
    paid_amount_in_range: 150,
    settled_amount_lifetime: 150,
    outstanding_amount_lifetime: 0,
    refund_amount_in_range: 0,
    first_paid_at: new Date("2026-11-10T03:00:00Z"),
    last_paid_at: new Date("2026-11-10T03:00:00Z"),
    wallet_balance: 300,
    has_purchased: true,
    has_settled: true,
    is_free: false,
    segment: "settled",
    ...overrides,
  };
}

function fixture(overrides: Partial<ExportDataset> = {}): ExportDataset {
  const dataset: ExportDataset = {
    range: {
      preset: "custom",
      from: new Date("2026-11-01T00:00:00+07:00"),
      toExclusive: new Date("2026-12-01T00:00:00+07:00"),
      asOf: new Date("2026-12-01T00:00:00+07:00"),
      fromDay: "2026-11-01",
      toDay: "2026-11-30",
      month: "2026-11",
      label: "2026-11-01 → 2026-11-30",
    },
    cases: [],
    orders: [
      baseOrder({ id: "order-1", mismatch: true, mismatch_reason: "Thiếu giao dịch ví" }),
      baseOrder({ id: "order-2", total_amount: 50, list_price: 50, discount_amount: 0, discount_code: null }),
    ],
    orderItems: [],
    deposits: [
      { id: "d1", created_at: new Date("2026-11-05T03:00:00Z"), user_id: "u1", user_name: "An", user_email: "an@example.com", amount: 400, currency: "VND", transfer_content: "=1+1", status: "verified", rejection_reason: null, verified_by_name: "SePay", verification_source: "auto", bank_transaction_id: "FT1", bank_credited_at: new Date("2026-11-05T03:00:00Z"), in_range: true, pending_days: null },
      { id: "d2", created_at: new Date("2026-11-06T03:00:00Z"), user_id: "u2", user_name: "Bình", user_email: "binh@example.com", amount: 100, currency: "VND", transfer_content: "TOPUP", status: "verified", rejection_reason: null, verified_by_name: "Admin", verification_source: "manual", bank_transaction_id: null, bank_credited_at: null, in_range: true, pending_days: null },
      { id: "d3", created_at: new Date("2026-11-07T03:00:00Z"), user_id: "u3", user_name: "Chi", user_email: "chi@example.com", amount: 50, currency: "VND", transfer_content: "TOPUP", status: "pending", rejection_reason: null, verified_by_name: null, verification_source: "manual", bank_transaction_id: null, bank_credited_at: null, in_range: true, pending_days: 3 },
      { id: "d4", created_at: new Date("2026-10-20T03:00:00Z"), user_id: "u4", user_name: "Dũng", user_email: "dung@example.com", amount: 30, currency: "VND", transfer_content: "TOPUP", status: "pending", rejection_reason: null, verified_by_name: null, verification_source: "manual", bank_transaction_id: null, bank_credited_at: null, in_range: false, pending_days: 40 },
    ],
    transactions: [
      { id: "t1", wallet_id: "w1", created_at: new Date("2026-11-08T03:00:00Z"), user_id: "u1", user_name: "An", user_email: "an@example.com", type: "withdrawal", amount: -200, currency: "VND", balance_before: 500, balance_after: 300, source_type: "order", source_id: "order-1", reference_type: "order", reference_id: "order-1" },
      { id: "t2", wallet_id: "w1", created_at: new Date("2026-11-12T03:00:00Z"), user_id: "u1", user_name: "An", user_email: "an@example.com", type: "refund", amount: -30, currency: "VND", balance_before: 300, balance_after: 270, source_type: "wallet", source_id: "w1", reference_type: "order", reference_id: "order-1" },
    ],
    walletBalances: [
      { wallet_id: "w1", user_id: "u1", user_name: "An", user_email: "an@example.com", opening_balance: 500, closing_balance: 300, transaction_count: 1 },
    ],
    walletBalance: 300,
    walletCount: 1,
    receivables: [
      { id: "r1", code: "CN0001", created_at: new Date("2026-11-02T03:00:00Z"), user_id: "u1", customer_name: "An", customer_phone: "0900", customer_email: "an@example.com", case_code: "CASE0001", amount_due: 100, paid: 50, outstanding: 50, due_at: new Date("2026-11-20T03:00:00Z"), overdue: true, aging_bucket: "0-30", payment_count: 1, last_payment_at: new Date("2026-11-05T03:00:00Z"), adjustment_total: 0, review_reason: null, in_range: true },
    ],
    discounts: [
      { id: "dr1", created_at: new Date("2026-11-10T03:00:00Z"), code: "SALE20", percent_off: 20, service_type_name: "CP1", user_id: "u1", user_email: "an@example.com", order_id: "order-1", order_status: "paid", order_total: 100, list_price: 120, discount_amount: 20 },
    ],
    refunds: [
      { id: "rf1", created_at: new Date("2026-11-12T03:00:00Z"), user_id: "u1", user_email: "an@example.com", amount: 30, source_type: "wallet", source_id: "w1", reference_type: "order", reference_id: "order-1" },
    ],
    accounts: [
      baseAccount(),
      baseAccount({ user_id: "u2", email: "binh@example.com", order_count: 0, order_in_range: 0, paid_order_count: 0, settled_order_count: 0, paid_amount_lifetime: 0, paid_amount_in_range: 0, settled_amount_lifetime: 0, wallet_balance: 0, has_purchased: false, has_settled: false, is_free: true, segment: "free", signup_in_range: false, paid_in_range: false, settled_in_range: false }),
    ],
    devUserCount: 2,
    counts: { orders: 2, cases: 0, deposits: 4, transactions: 2, receivables: 1, discounts: 1, accounts: 2, orderItems: 0, refunds: 1, walletBalances: 1 },
    ...overrides,
  };
  return dataset;
}

test("parseExportRange", async (t) => {
  const { parseExportRange } = await import("../../../modules/admin/application/export/export-range.js");
  const { AppError } = await import("../../domain/app-error.js");

  await t.test("custom days are VN midnight boundaries", () => {
    const range = parseExportRange({ from: "2026-11-01", to: "2026-11-30" });
    assert.strictEqual(range.from.toISOString(), "2026-10-31T17:00:00.000Z");
    assert.strictEqual(range.toExclusive.toISOString(), "2026-11-30T17:00:00.000Z");
    assert.strictEqual(range.month, "2026-11");
    assert.strictEqual(range.preset, "custom");
  });

  await t.test("rejects inverted and impossible days", () => {
    assert.throws(() => parseExportRange({ from: "2026-12-02", to: "2026-12-01" }), (error: unknown) => error instanceof AppError && error.status === 400);
    assert.throws(() => parseExportRange({ from: "2026-02-30" }), (error: unknown) => error instanceof AppError && error.status === 400);
  });
});

test("summary separates cash from revenue", async () => {
  const { computeExportSummary } = await import("../../../modules/admin/application/export/export-summary.js");
  const summary = computeExportSummary(fixture());
  const value = (label: string) => summary.kpi.find((row) => row.label === label)?.value;
  assert.strictEqual(value("Tổng đơn"), 2);
  assert.strictEqual(value("Doanh thu (đơn đã thanh toán)"), 150);
  assert.strictEqual(value("Tổng giảm giá"), 20);
  assert.strictEqual(value("Hoàn tiền trong kỳ"), 30);
  assert.strictEqual(value("Doanh thu thuần"), 120);
  assert.strictEqual(value("User free"), 1);
  assert.strictEqual(value("User đã trả tiền"), 1);
  const mismatch = summary.accountingInRange.find((row) => row.label === "Số đơn lệch")?.value;
  assert.strictEqual(mismatch, 1);
  const verified = summary.accountingInRange.find((row) => row.label === "Tiền đã thu (nạp đã duyệt)")?.value;
  assert.strictEqual(verified, 500);
  const auto = summary.accountingInRange.find((row) => row.label === "Thu tự động SePay")?.value;
  assert.strictEqual(auto, 400);
  const balance = summary.balances.find((row) => row.label === "Số dư ví còn lại (nợ với khách)")?.value;
  assert.strictEqual(balance, 300);
  const pendingCarry = summary.balances.find((row) => row.label === "Nạp chờ duyệt trước kỳ")?.value;
  assert.strictEqual(pendingCarry, 1);
  assert.strictEqual(summary.reconciliation[0].value, "—");
});

test("reconciliation applies only to all-time range", async () => {
  const { computeExportSummary } = await import("../../../modules/admin/application/export/export-summary.js");
  const dataset = fixture({
    range: { ...fixture().range, preset: "all" },
  });
  const summary = computeExportSummary(dataset);
  assert.strictEqual(summary.reconciliation[0].value, 0);
});

test("CSV quotes formulas and stays UTF-8 with BOM", async () => {
  const { buildCsv } = await import("../../../modules/admin/application/export/build-csv.js");
  const deposits = buildCsv(fixture(), "deposits");
  assert.ok(deposits.startsWith("\uFEFF"));
  assert.match(deposits, /'=1\+1/);
  const orders = buildCsv(fixture(), "orders");
  assert.match(orders, /^\uFEFFid,created_at,user_id,user_name,user_email/);
  assert.match(orders, /\r\norder-1,2026-11-10T03:00:00\.000Z,u1,An,an@example\.com/);
});

test("zip bundle keeps manifest hashes", async () => {
  const { buildZip } = await import("../../../modules/admin/application/export/build-zip.js");
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(await buildZip(fixture(), ["sales", "accounting"]));
  const names = Object.keys(zip.files);
  assert.ok(names.includes("don-hang.csv"));
  assert.ok(names.includes("nap-tien.csv"));
  assert.ok(names.includes("tu-dien-cot.csv"));
  const manifest = JSON.parse(await zip.file("manifest.json")!.async("string"));
  assert.strictEqual(manifest.schema_version, 2);
  assert.strictEqual(manifest.range.timezone, "Asia/Ho_Chi_Minh");
  assert.strictEqual(manifest.dev_users_excluded, 2);
  assert.strictEqual(typeof manifest.files[0].rows, "number");
  assert.ok(manifest.files.length >= 4);
  assert.match(manifest.files[0].sha256, /^[a-f0-9]{64}$/);
});

test("zip manifest reports zero excluded when dev is included", async () => {
  const { buildZip } = await import("../../../modules/admin/application/export/build-zip.js");
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(await buildZip(fixture(), ["sales"], true));
  const manifest = JSON.parse(await zip.file("manifest.json")!.async("string"));
  assert.strictEqual(manifest.dev_users_excluded, 0);
});

test("workbook has human-readable sheets and money formats", async () => {
  const { buildWorkbook } = await import("../../../modules/admin/application/export/build-workbook.js");
  const buffer = await buildWorkbook(fixture(), ["summary", "sales", "accounting", "cases"]);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const names = workbook.worksheets.map((sheet) => sheet.name);
  assert.deepStrictEqual(names, ["Tổng hợp", "Đơn hàng", "Chi tiết đơn", "Mã giảm giá", "Nạp tiền", "Giao dịch ví", "Số dư ví", "Công nợ", "Hoàn tiền", "Hồ sơ", "Từ điển cột"]);
  const orders = workbook.getWorksheet("Đơn hàng")!;
  assert.strictEqual(orders.getCell("G2").numFmt, '#,##0" đ"');
  assert.strictEqual(orders.getCell("G2").value, 100);
  assert.match(String(orders.getCell("T2").value), /hạng mục/);
  const discounts = workbook.getWorksheet("Mã giảm giá")!;
  assert.strictEqual(discounts.getCell("D2").value, 0.2);
  assert.strictEqual(discounts.getCell("D2").numFmt, "0.0%");
  const wallets = workbook.getWorksheet("Số dư ví")!;
  assert.strictEqual(wallets.getCell("E2").value, 500);
  assert.strictEqual(wallets.getCell("F2").value, 300);
  const summary = workbook.getWorksheet("Tổng hợp")!;
  const values = summary.getColumn(2).values.map(String);
  assert.ok(values.includes("Doanh thu (đơn đã thanh toán)"));
});

test("receivables already settled do not look overdue", async () => {
  const { buildCsv } = await import("../../../modules/admin/application/export/build-csv.js");
  const row = fixture().receivables[0];
  const csv = buildCsv(
    fixture({ receivables: [{ ...row, outstanding: 0, paid: 100, overdue: false, aging_bucket: "settled" }] }),
    "receivables",
  );
  assert.match(csv, /settled/);
  assert.doesNotMatch(csv, /0-30/);
});

test("accounts CSV exposes period flags", async () => {
  const { buildCsv } = await import("../../../modules/admin/application/export/build-csv.js");
  const csv = buildCsv(fixture(), "accounts");
  assert.match(csv, /paid_in_range,settled_in_range/);
  assert.match(csv, /true,true/);
});

test("parseSections rejects unknown section", async () => {
  const { parseSections } = await import("../../../modules/admin/application/export/export-sections.js");
  const { AppError } = await import("../../domain/app-error.js");
  assert.deepStrictEqual(parseSections(undefined), ["summary", "accounts", "sales", "accounting", "cases"]);
  assert.throws(() => parseSections("sales,users"), (error: unknown) => error instanceof AppError && error.status === 400);
});

const USER_FACING_STAGE: Record<string, string> = {
  intake: "Tiếp nhận",
  intake_pending: "Chờ thông tin",
  intake_ready: "Chờ duyệt",
  submitted: "Đã gửi",
  need_more_information: "Cần bổ sung",
  under_review: "Đang phản biện",
  report_ready: "Báo cáo sẵn sàng",
  waiting_for_revision: "Chờ sửa đổi",
  revision_submitted: "Đã sửa đổi",
  completed: "Hoàn thành",
  rejected: "Từ chối",
  closed: "Đã đóng",
};

const INTERNAL_STATUS: Record<string, string> = {
  draft: "Nháp",
  triage_pending: "Chờ phân loại",
  accepted_unassigned: "Đã nhận (chưa gán)",
  assigned: "Đã gán supporter",
  waiting_user: "Chờ người dùng",
  supporter_working: "Supporter đang xử lý",
  report_ready_to_publish: "Chờ công bố báo cáo",
  done: "Hoàn tất",
  cancelled: "Đã huỷ",
};

const PAYMENT_STATUS: Record<string, string> = {
  paid: "Đã thanh toán",
  unpaid: "Chưa thanh toán",
  pending_verification: "Chờ xác minh",
  not_required: "Không cần thanh toán",
};

const DEPOSIT_STATUS: Record<string, string> = {
  pending: "Chờ duyệt",
  verified: "Đã duyệt",
  rejected: "Từ chối",
};

const VERIFICATION_SOURCE: Record<string, string> = {
  manual: "Ảnh chuyển khoản",
  auto: "Tự động (SePay)",
};

const WALLET_TX_TYPE: Record<string, string> = {
  deposit: "Nạp tiền",
  withdrawal: "Mua đơn",
  adjustment: "Điều chỉnh",
  refund: "Hoàn tiền",
  migration: "Di trú",
};

const SOURCE_TYPE: Record<string, string> = {
  deposit: "Nạp tiền",
  order: "Đơn hàng",
  platform_bonus: "Trả sau",
  case_refund: "Hoàn case",
  migration: "Di trú",
};

const PAYMENT_KIND: Record<string, string> = {
  wallet: "Ví",
  paylater: "Trả sau",
  free: "Miễn phí",
};

const ORDER_STATUS: Record<string, string> = {
  pending: "Chờ thanh toán",
  paid: "Đã thanh toán",
  refunded: "Đã hoàn",
  cancelled: "Đã huỷ",
};

const ACCOUNT_SEGMENT: Record<string, string> = {
  free: "Free",
  purchased: "Đã mua",
  settled: "Đã trả tiền",
};

const MAPS: Record<string, Record<string, string>> = {
  user_facing_stage: USER_FACING_STAGE,
  internal_status: INTERNAL_STATUS,
  payment_status: PAYMENT_STATUS,
  deposit_status: DEPOSIT_STATUS,
  verification_source: VERIFICATION_SOURCE,
  wallet_tx_type: WALLET_TX_TYPE,
  source_type: SOURCE_TYPE,
  payment_kind: PAYMENT_KIND,
  order_status: ORDER_STATUS,
  account_segment: ACCOUNT_SEGMENT,
};

export function label(map: keyof typeof MAPS, value: unknown): string {
  if (value === null || value === undefined) return "";
  const key = String(value);
  return MAPS[map]?.[key] ?? key;
}

export interface DictionaryRow {
  sheet: string;
  column: string;
  field: string;
  type: string;
  description: string;
}

export const COLUMN_DICTIONARY: DictionaryRow[] = [
  { sheet: "Tổng hợp", column: "Doanh thu (đơn đã thanh toán)", field: "orders.total_amount", type: "money", description: "Tiền các đơn đã thanh toán trong kỳ; không phải tiền mặt đã thu." },
  { sheet: "Tổng hợp", column: "Tiền đã thu (nạp đã duyệt)", field: "deposits.amount", type: "money", description: "Nạp ví đã duyệt trong kỳ." },
  { sheet: "Tổng hợp", column: "Số dư ví còn lại (nợ với khách)", field: "wallet_transactions.balance_after", type: "money", description: "Snapshot số dư mới nhất mỗi ví đến hết kỳ; không phải doanh thu." },
  { sheet: "Tổng hợp", column: "Nạp chờ duyệt", field: "deposits.amount", type: "money", description: "Khoản nạp status=pending, chưa phải tiền đã thu." },
  { sheet: "Đơn hàng", column: "Mã đơn", field: "orders.id", type: "text", description: "Khóa đơn hàng." },
  { sheet: "Đơn hàng", column: "Tổng tiền", field: "orders.total_amount", type: "money", description: "Số tiền khách trả cho đơn." },
  { sheet: "Đơn hàng", column: "Giá niêm yết", field: "orders.metadata_json.list_price", type: "money", description: "Giá trước giảm giá." },
  { sheet: "Đơn hàng", column: "Giảm giá", field: "list_price - total_amount", type: "money", description: "Chênh lệch giá niêm yết và tiền thu." },
  { sheet: "Đơn hàng", column: "Hình thức", field: "payment_kind", type: "enum", description: "Ví / Trả sau / Miễn phí." },
  { sheet: "Đơn hàng", column: "Số lượt", field: "sum(credit_ledgers.amount)", type: "number", description: "Tổng credit cấp cho đơn." },
  { sheet: "Đơn hàng", column: "Đối soát", field: "derived", type: "text", description: "OK hoặc Lệch: lý do." },
  { sheet: "Chi tiết đơn", column: "Thành tiền", field: "order_items.amount", type: "money", description: "Đơn giá × số lượng." },
  { sheet: "Nạp tiền", column: "Kỳ", field: "derived", type: "text", description: "Trong kỳ hoặc Tồn trước kỳ (pending tạo trước kỳ)." },
  { sheet: "Nạp tiền", column: "Số ngày chờ", field: "derived", type: "number", description: "Số ngày từ tạo đến hết kỳ với khoản pending." },
  { sheet: "Giao dịch ví", column: "Số dư sau", field: "wallet_transactions.balance_after", type: "money", description: "Số dư ví sau giao dịch." },
  { sheet: "Công nợ", column: "Còn lại", field: "receivable.amount_due - applied - adjustments", type: "money", description: "Công nợ còn lại đến hết kỳ." },
  { sheet: "Hồ sơ", column: "Số lượt đã cấp", field: "sum(credit_ledgers.amount)", type: "number", description: "Tổng credit đã cấp cho hồ sơ." },
  { sheet: "Hồ sơ", column: "Số đơn", field: "count(distinct credit_ledgers.reference_id)", type: "number", description: "Số đơn gắn với hồ sơ." },
  { sheet: "Từ điển", column: "Số dư ví", field: "wallet_transactions.balance_after", type: "note", description: "Snapshot, không phải doanh thu." },
  { sheet: "Tài khoản", column: "Mã user", field: "users.id", type: "text", description: "Khóa user ổn định; dùng để join thay vì email." },
  { sheet: "Tài khoản", column: "Ngày đăng ký", field: "users.created_at", type: "datetime", description: "Thời điểm tạo tài khoản." },
  { sheet: "Tài khoản", column: "Đã mua", field: "orders.status='paid'", type: "boolean", description: "Có ít nhất 1 đơn đã thanh toán, kể cả còn công nợ." },
  { sheet: "Tài khoản", column: "Đã trả tiền", field: "orders.status='paid' AND outstanding=0", type: "boolean", description: "Có ít nhất 1 đơn đã thanh toán và không còn công nợ." },
  { sheet: "Tài khoản", column: "Free", field: "derived", type: "boolean", description: "Chưa có đơn paid nào." },
  { sheet: "Đơn hàng", column: "Mã user", field: "orders.user_id", type: "text", description: "Khóa user mua đơn." },
  { sheet: "Đơn hàng", column: "Mã hồ sơ", field: "credit_ledgers.case_id", type: "text", description: "Các hồ sơ được cấp credit bởi đơn." },
  { sheet: "Đơn hàng", column: "Mã giao dịch ví", field: "orders.wallet_transaction_id", type: "text", description: "Liên kết đơn với giao dịch ví." },
  { sheet: "Đơn hàng", column: "Mã công nợ", field: "receivables.code", type: "text", description: "Mã công nợ của đơn trả sau." },
  { sheet: "Mã giảm giá", column: "Giảm giá", field: "list_price - orders.total_amount", type: "money", description: "Số tiền giảm thực tế của đơn dùng mã." },
  { sheet: "Mã giảm giá", column: "% giảm", field: "discount_codes.percent_off", type: "percent", description: "Phần trăm giảm cấu hình của mã." },
  { sheet: "Hoàn tiền", column: "Số tiền", field: "wallet_transactions.amount", type: "money", description: "Giá trị giao dịch hoàn tiền trong kỳ." },
  { sheet: "Số dư ví", column: "Số dư đầu kỳ", field: "wallet_transactions.balance_after", type: "money", description: "Số dư mới nhất trước ngày bắt đầu kỳ." },
  { sheet: "Số dư ví", column: "Số dư cuối kỳ", field: "wallet_transactions.balance_after", type: "money", description: "Số dư mới nhất trước ngày kết thúc kỳ." },
  { sheet: "Công nợ", column: "Tuổi nợ", field: "derived", type: "text", description: "settled khi đã tất toán; còn nợ thì 0-30, 31-60, 61-90 hoặc 90+ ngày quá hạn." },
  { sheet: "Công nợ", column: "Số lần TT", field: "count(receivable_payments)", type: "number", description: "Số lần thanh toán đã áp vào khoản nợ." },
  { sheet: "Hồ sơ", column: "Mã user", field: "cases.owner_auth_user_id", type: "text", description: "Khóa user sở hữu hồ sơ." },
  { sheet: "Hồ sơ", column: "Tạo trong kỳ", field: "derived", type: "boolean", description: "Hồ sơ tạo trong kỳ; false là hồ sơ còn active từ trước." },
  { sheet: "Hồ sơ", column: "Còn hoạt động", field: "derived", type: "boolean", description: "Hồ sơ chưa done/cancelled tại cuối kỳ." },
];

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
];

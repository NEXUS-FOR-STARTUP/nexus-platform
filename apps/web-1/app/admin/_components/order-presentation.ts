import type { AdminOrderListItem } from "@/types/admin-order";

export const PAYMENT_KIND_LABEL: Record<AdminOrderListItem["payment_kind"], string> = {
  wallet: "Ví",
  paylater: "Trả sau",
  free: "Miễn phí",
};

type OrderAxes = Pick<AdminOrderListItem, "status" | "payment_kind">;

export function paymentStatusLabel(order: OrderAxes): string {
  if (order.status === "paid") {
    if (order.payment_kind === "paylater") return "Đã ghi nợ";
    if (order.payment_kind === "free") return "Miễn phí";
    return "Đã cộng lượt";
  }
  if (order.status === "pending") return "Chờ thanh toán";
  if (order.status === "refunded") return "Đã hoàn tiền";
  if (order.status === "cancelled") return "Đã hủy";
  return order.status;
}

export function paymentStatusColor(order: OrderAxes): string {
  if (order.status === "paid") {
    if (order.payment_kind === "paylater") return "blue";
    if (order.payment_kind === "free") return "gray";
    return "green";
  }
  if (order.status === "refunded") return "orange";
  return "gray";
}

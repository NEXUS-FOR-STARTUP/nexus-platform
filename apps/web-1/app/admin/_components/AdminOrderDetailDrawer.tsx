"use client";

import { Badge, Drawer, Text } from "@mantine/core";
import { formatPrice } from "@/lib/pricing";
import { useAdminOrderDetail } from "../hooks/useAdminOrderDetail";
import AdminOrderDetailSections from "./AdminOrderDetailSections";

const STATUS_LABEL: Record<string, string> = {
  paid: "Đã thanh toán",
  pending: "Chờ thanh toán",
  refunded: "Đã hoàn tiền",
  cancelled: "Đã hủy",
};

const formatDate = (value: string) =>
  new Date(value).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function AdminOrderDetailDrawer({
  orderId,
  onClose,
}: {
  orderId: string | null;
  onClose: () => void;
}) {
  const { detail, isLoading, error } = useAdminOrderDetail(orderId);

  return (
    <Drawer
      opened={!!orderId}
      onClose={onClose}
      position="right"
      size="xl"
      title={<span className="font-heading font-semibold">Chi tiết đơn hàng</span>}
    >
      {isLoading ? (
        <Text size="sm">Đang tải chi tiết đơn hàng...</Text>
      ) : error || !detail ? (
        <Text size="sm" c="red">
          Không thể tải chi tiết đơn hàng.
        </Text>
      ) : (
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge color={detail.status === "paid" ? "green" : "gray"} variant="light">
                {STATUS_LABEL[detail.status] ?? detail.status}
              </Badge>
              <Badge color={detail.reconciled ? "green" : "gray"} variant="light">
                {detail.reconciled ? "Đã đối soát" : "Chưa đối soát"}
              </Badge>
              {detail.allocation_mismatch && (
                <Badge color="red" variant="light">
                  Sổ ví lệch
                </Badge>
              )}
              <Badge color="brand" variant="light">
                {detail.payment_kind === "wallet" ? "Ví" : detail.payment_kind === "paylater" ? "Trả sau" : "Miễn phí"}
              </Badge>
            </div>
            <p className="font-heading text-base font-semibold">{detail.user?.name ?? "Không rõ khách"}</p>
            <p className="text-xs text-text-muted">
              {detail.user?.email ?? "—"} · {formatDate(detail.created_at)}
            </p>
            <p className="text-sm">
              Tổng tiền: <strong>{formatPrice(detail.total_amount)}</strong>
              {detail.list_price ? <span className="text-text-muted"> · giá gốc {formatPrice(detail.list_price)}</span> : null}
              {detail.discount_code ? <span className="text-text-muted"> · mã {detail.discount_code}</span> : null}
            </p>
            {detail.receivable && (
              <p className="text-xs">
                Khoản trả sau: <strong>{detail.receivable.code}</strong> · còn{" "}
                {formatPrice(detail.receivable.amount_due)}
              </p>
            )}
          </div>

          <AdminOrderDetailSections detail={detail} />
        </div>
      )}
    </Drawer>
  );
}

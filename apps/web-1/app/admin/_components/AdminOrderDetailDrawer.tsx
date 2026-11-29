"use client";

import Link from "next/link";
import { Alert, Badge, Divider, Drawer, Group, Paper, Stack, Text } from "@mantine/core";
import { formatPrice, formatVndAmount } from "@/lib/pricing";
import { formatDateTime } from "@/lib/datetime";
import { useAdminOrderDetail } from "../hooks/useAdminOrderDetail";
import { useReceivableSystemAccount } from "../hooks/useReceivableCaseOptions";
import AdminOrderDetailSections from "./AdminOrderDetailSections";
import { PAYMENT_KIND_LABEL, paymentStatusColor, paymentStatusLabel } from "./order-presentation";

export default function AdminOrderDetailDrawer({
  orderId,
  onClose,
}: {
  orderId: string | null;
  onClose: () => void;
}) {
  const { detail, isLoading, error } = useAdminOrderDetail(orderId);
  const { data: systemAccount } = useReceivableSystemAccount();
  const canViewReceivables = Boolean(systemAccount);

  return (
    <Drawer
      opened={!!orderId}
      onClose={onClose}
      position="right"
      size="min(90vw, 1120px)"
      title={<span className="font-heading font-semibold">Chi tiết đơn hàng</span>}
    >
      {isLoading ? (
        <Text size="sm">Đang tải chi tiết đơn hàng...</Text>
      ) : error || !detail ? (
        <Text size="sm" c="red">
          Không thể tải chi tiết đơn hàng.
        </Text>
      ) : (
        <Stack gap="md">
          <Stack gap="sm">
            <Group justify="space-between" align="flex-start" wrap="wrap">
              <div>
                <Text fw={600} size="lg">
                  {detail.user?.name ?? "Không rõ khách"}
                </Text>
                <Text size="xs" c="dimmed">
                  {detail.user?.email ?? "—"}
                </Text>
              </div>
              <div className="text-right">
                <Badge color={paymentStatusColor(detail)} variant="light">
                  {paymentStatusLabel(detail)}
                </Badge>
                <Text size="xs" c="dimmed" mt={4}>
                  {formatDateTime(detail.created_at)}
                </Text>
              </div>
            </Group>

            <Paper withBorder radius="md" p="sm" className="bg-surface-soft/40">
              <Group justify="space-between" align="flex-start">
                <div>
                  <Text size="xs" c="dimmed">
                    Hình thức thanh toán
                  </Text>
                  <Badge
                    color={detail.payment_kind === "wallet" ? "brand" : "gray"}
                    variant="light"
                    mt={4}
                  >
                    {PAYMENT_KIND_LABEL[detail.payment_kind]}
                  </Badge>
                </div>
                <div className="text-right">
                  <Text size="xs" c="dimmed">
                    Tổng thanh toán
                  </Text>
                  <Text size="lg" fw={700}>
                    {formatPrice(detail.total_amount)}
                  </Text>
                </div>
              </Group>

              {(detail.list_price && detail.list_price !== detail.total_amount) || detail.discount_code ? (
                <>
                  <Divider my="xs" />
                  <Group gap="xl" align="flex-start">
                    {detail.list_price && detail.list_price !== detail.total_amount ? (
                      <div>
                        <Text size="xs" c="dimmed">
                          Giá gốc
                        </Text>
                        <Text size="sm">{formatPrice(detail.list_price)}</Text>
                      </div>
                    ) : null}
                    {detail.discount_code ? (
                      <div>
                        <Text size="xs" c="dimmed">
                          Mã giảm giá
                        </Text>
                        <Text size="sm" ff="monospace" fw={600}>
                          {detail.discount_code}
                        </Text>
                      </div>
                    ) : null}
                  </Group>
                </>
              ) : null}
            </Paper>

            {detail.receivable ? (
              <Text size="sm">
                Mua trả sau{" "}
                {canViewReceivables ? (
                  <Link
                    href={`/admin/receivables?search=${encodeURIComponent(detail.receivable.code)}`}
                    className="text-brand hover:underline"
                  >
                    {detail.receivable.code}
                  </Link>
                ) : (
                  <span>{detail.receivable.code}</span>
                )}{" "}
                · còn <strong>{formatVndAmount(detail.receivable.amount_due)}</strong>{" "}
                <Text span size="xs" c="dimmed">
                  (chưa thanh toán)
                </Text>
              </Text>
            ) : null}
          </Stack>

          {detail.allocation_mismatch ? (
            <Alert color="red" variant="light" title="Sổ ví lệch">
              {detail.mismatch_reason ? `${detail.mismatch_reason}.` : "Sổ ví không khớp với số tiền của đơn."}{" "}
              Hãy đối chiếu dòng “Trừ tiền cho đơn” với các dòng trước đó trong sổ ví.
            </Alert>
          ) : null}

          <AdminOrderDetailSections key={detail.id} detail={detail} />
        </Stack>
      )}
    </Drawer>
  );
}

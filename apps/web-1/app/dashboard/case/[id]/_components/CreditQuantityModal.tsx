"use client";

import { useState } from "react";
import { Modal, Button, NumberInput, Stack, Text, Group, Paper } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { isAxiosError } from "axios";
import { apiClient } from "@/lib/api-client";
import { formatPrice, GRADING_PACKAGE_IDS } from "@/lib/pricing";
import { allowMultiPackageOrder, orderQuantity } from "@/lib/order-quantity";
import { usePackagePrice } from "@/lib/usePackagePrice";
import { useWalletBalance } from "@/app/dashboard/wallet/hooks/useWallet";
import { useShortageDepositRedirect } from "./use-shortage-deposit-redirect";
import type { DiscountCodeCheckResult } from "@repo/validation";
import DiscountCodeInput from "./DiscountCodeInput";

interface CreditQuantityModalProps {
  caseId: string;
  opened: boolean;
  onClose: () => void;
  packageId: string;
  /** true = mua credit cho đánh giá lần 2+, listener sẽ không auto-trigger */
  isManual?: boolean;
}

interface CreateOrderResponse {
  orderId: string;
  totalAmount: number;
  status: string;
  paidAt: string | null;
  totalCredits: number;
}

const MIN_TOPUP_AMOUNT = 2000;

export default function CreditQuantityModal({ caseId, opened, onClose, packageId, isManual = false }: CreditQuantityModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [quantity, setQuantity] = useState<number>(1);
  const [appliedDiscount, setAppliedDiscount] = useState<DiscountCodeCheckResult | null>(null);

  const { startShortageDeposit, isPending: isShortagePending } = useShortageDepositRedirect(caseId);
  const { data: pkg } = usePackagePrice(packageId, opened);
  const { data: walletData } = useWalletBalance();

  const walletBalance = walletData?.balance ?? 0;
  const isAiAudit = GRADING_PACKAGE_IDS.includes(packageId) || (pkg?.id !== undefined && GRADING_PACKAGE_IDS.includes(pkg.id));
  const effectiveQuantity = orderQuantity(isAiAudit ? 1 : quantity);
  const canPickQuantity = allowMultiPackageOrder && !isAiAudit;
  const listUnitPrice = pkg?.price ?? 0;
  const totalAmount = appliedDiscount
    ? appliedDiscount.discounted_price + (effectiveQuantity - 1) * listUnitPrice
    : effectiveQuantity * listUnitPrice;
  const shortage = Math.max(totalAmount - walletBalance, 0);
  const hasSufficientBalance = shortage === 0;

  const mutation = useMutation<CreateOrderResponse, unknown>({
    mutationFn: async () => {
      const res = await apiClient.post<CreateOrderResponse>("/orders", {
        idempotency_key: crypto.randomUUID(),
        items: [{ package_id: packageId, quantity: effectiveQuantity, manual_trigger: isManual, metadata_json: { case_id: caseId } }],
        ...(appliedDiscount ? { discount_code: appliedDiscount.code } : {}),
      });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["case", caseId] });
      queryClient.invalidateQueries({ queryKey: ["wallet"] });
      if (data.status === "paid" && data.totalCredits > 0) {
        notifications.show({
          title: "Thanh toán thành công!",
          message: `Đã thêm ${data.totalCredits} lượt đánh giá cho dự án. Hãy nhấn "Bắt đầu đánh giá" để tiến hành phân tích.`,
          color: "teal",
        });
      } else {
        notifications.show({
          title: "Đã tạo đơn hàng",
          message: `Đơn hàng #${data.orderId} đang chờ thanh toán.`,
          color: "blue",
        });
      }
      router.refresh();
      handleClose();
    },
    onError: (error: unknown) => {
      const errData = isAxiosError<{ code?: string; message?: string; details?: { current?: number; required?: number } }>(error)
        ? error.response?.data
        : undefined;

      if (errData?.code === "INSUFFICIENT_BALANCE") {
        const needed = errData.details ? Math.max(Number(errData.details.required) - Number(errData.details.current), 0) : totalAmount;
        const suggestedTopup = Math.max(needed, MIN_TOPUP_AMOUNT);
        void startShortageDeposit({ quantity: effectiveQuantity, suggestedTopup, packageId, discountCode: appliedDiscount?.code }).finally(handleClose);
        return;
      }
      notifications.show({
        title: "Tạo đơn hàng thất bại",
        message: errData?.message || "Vui lòng thử lại sau.",
        color: "red",
      });
    },
  });

  const handleClose = () => {
    mutation.reset();
    setAppliedDiscount(null);
    onClose();
  };

  const handleAction = () => {
    if (hasSufficientBalance) {
      mutation.mutate();
    } else {
      const suggestedTopup = Math.max(shortage, MIN_TOPUP_AMOUNT);
      void startShortageDeposit({ quantity: effectiveQuantity, suggestedTopup, packageId, discountCode: appliedDiscount?.code }).finally(handleClose);
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={handleClose}
      title={<Text fw={700} size="sm">Thanh toán</Text>}
      size="md"
      radius="md"
      centered
    >
      <Stack gap="md" className="pt-3">
        {canPickQuantity && (
          <NumberInput
            label="Số lượng gói"
            description="Từ 1 đến 50 gói"
            value={quantity}
            onChange={(val) => setQuantity(Number(val) || 1)}
            min={1}
            max={50}
            allowDecimal={false}
            allowNegative={false}
          />
        )}

        <div className="bg-surface-soft rounded-lg p-4 space-y-2 border border-border-app text-sm">
          <div className="flex justify-between">
            <span className="text-text-muted">Đơn giá</span>
            <span className="font-semibold">
              {appliedDiscount && (
                <span className="text-text-muted line-through mr-2">{formatPrice(listUnitPrice)}</span>
              )}
              {formatPrice(appliedDiscount?.discounted_price ?? listUnitPrice)}
            </span>
          </div>
          {canPickQuantity && (
            <div className="flex justify-between">
              <span className="text-text-muted">Số lượng</span>
              <span className="font-semibold">{effectiveQuantity}</span>
            </div>
          )}
          <div className="border-t border-border-app pt-2 flex justify-between">
            <span className="font-semibold">Tổng thanh toán</span>
            <span className="font-semibold text-brand text-base">{formatPrice(totalAmount)}</span>
          </div>
        </div>

        <Paper p="sm" withBorder radius="md" className="bg-surface-app border-border-app text-xs">
          <Stack gap="xs">
            <Group justify="space-between">
              <span className="text-text-muted">Số dư ví hiện tại</span>
              <strong className="text-text-app">{formatPrice(walletBalance)}</strong>
            </Group>
            <Group justify="space-between">
              <span className="text-text-muted">Số dư sau thanh toán</span>
              <strong className="text-text-app">{formatPrice(walletBalance - totalAmount)}</strong>
            </Group>
            <div className="pt-1 border-t border-border-app flex justify-between items-center">
              <span className="text-text-muted">Tình trạng ví</span>
              <span className={hasSufficientBalance ? "text-teal-600 font-semibold" : "text-red-600 font-semibold"}>
                {hasSufficientBalance ? "Đủ số dư ví" : `Số dư chưa đủ - cần nạp thêm ${formatPrice(shortage)} để thanh toán`}
              </span>
            </div>
          </Stack>
        </Paper>

        <DiscountCodeInput
          key={packageId}
          packageId={packageId}
          caseId={caseId}
          applied={appliedDiscount}
          onChange={setAppliedDiscount}
          disabled={mutation.isPending}
        />
        <Group justify="flex-end" mt="sm">

          <Button variant="default" onClick={handleClose} disabled={mutation.isPending || isShortagePending}>
            Hủy
          </Button>
          <Button
            color="brand"
            onClick={handleAction}
            loading={mutation.isPending || isShortagePending}
            disabled={mutation.isPending || isShortagePending}
          >
            {hasSufficientBalance ? `Thanh toán ${formatPrice(totalAmount)}` : "Nạp tiền & Thanh toán qua VietQR"}
          </Button>
        </Group>

        {mutation.isError && (
          <Text c="red" size="xs">
            {isAxiosError<{ message?: string }>(mutation.error)
              ? mutation.error.response?.data?.message || "Đã xảy ra lỗi khi tạo đơn hàng."
              : "Đã xảy ra lỗi khi tạo đơn hàng."}
          </Text>
        )}
      </Stack>
    </Modal>
  );
}

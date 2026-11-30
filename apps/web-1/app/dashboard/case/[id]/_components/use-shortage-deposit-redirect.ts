"use client";

import { useRouter } from "next/navigation";
import { useCreateDeposit } from "@/app/dashboard/wallet/hooks/useWallet";
import { saveBuyCreditAfterDepositIntent } from "@/app/dashboard/payment/credit-after-deposit-intent";

interface StartShortageDepositParams {
  quantity: number;
  suggestedTopup: number;
  packageId: string;
  discountCode?: string;
}

export function useShortageDepositRedirect(caseId: string) {
  const router = useRouter();
  const createDeposit = useCreateDeposit();

  const startShortageDeposit = async ({
    quantity,
    suggestedTopup,
    packageId,
    discountCode,
  }: StartShortageDepositParams) => {
    try {
      const deposit = await createDeposit.mutateAsync({
        amount: suggestedTopup,
        idempotency_key: crypto.randomUUID(),
      });

      saveBuyCreditAfterDepositIntent(deposit.depositId, {
        caseId,
        quantity,
        orderIdempotencyKey: crypto.randomUUID(),
        packageId,
        manualTrigger: true,
        discountCode,
      });

      router.push(`/dashboard/payment?pid=${deposit.depositId}`);
    } catch {
      // Error notification handled by useCreateDeposit
    }
  };

  return {
    startShortageDeposit,
    isPending: createDeposit.isPending,
  };
}

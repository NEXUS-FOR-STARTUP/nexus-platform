"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { AdminOrderDetail } from "@/types/admin-order";

export function useAdminOrderDetail(orderId: string | null) {
  const query = useQuery<AdminOrderDetail>({
    queryKey: ["admin-order-detail", orderId],
    queryFn: async () => {
      const response = await apiClient.get(`/admin/orders/${orderId}`);
      return response.data;
    },
    enabled: !!orderId,
    staleTime: 30_000,
  });

  return {
    detail: query.data,
    isLoading: query.isLoading,
    error: query.error,
  };
}

"use client";

import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { AdminOrdersResponse } from "@/types/admin-order";

export const ADMIN_ORDERS_PAGE_SIZE = 20;

export interface AdminOrderFilters {
  search?: string;
  status?: string;
  payment_kind?: string;
  deposit_method?: string;
  reconciled?: string;
  page: number;
}

export function useAdminOrders(filters: AdminOrderFilters, enabled = true) {
  const query = useQuery<AdminOrdersResponse>({
    queryKey: ["admin-orders", filters],
    queryFn: async () => {
      const response = await apiClient.get("/admin/orders", {
        params: {
          search: filters.search || undefined,
          status: filters.status && filters.status !== "all" ? filters.status : undefined,
          payment_kind: filters.payment_kind && filters.payment_kind !== "all" ? filters.payment_kind : undefined,
          deposit_method:
            filters.deposit_method && filters.deposit_method !== "all" ? filters.deposit_method : undefined,
          reconciled: filters.reconciled && filters.reconciled !== "all" ? filters.reconciled : undefined,
          limit: ADMIN_ORDERS_PAGE_SIZE,
          offset: (filters.page - 1) * ADMIN_ORDERS_PAGE_SIZE,
        },
      });
      return response.data;
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchInterval: 30_000,
    enabled,
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  };
}

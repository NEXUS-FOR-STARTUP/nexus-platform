"use client";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

export interface RevenueTrendPoint {
  label: string;
  revenue: number;
  transactions: number;
}

export interface CaseTrendPoint {
  label: string;
  free: number;
  paid: number;
}

export interface UserTrendPoint {
  label: string;
  count: number;
}

export interface ServiceRevenuePoint {
  label: string;
  serviceType: string;
  revenue: number;
}

export interface AdminStatsResponse {
  totalCases: number;
  freeCases: number;
  paidCases: number;
  conversionRate: number;
  totalRevenue: number;
  slaBreachCount: number;
  totalUsers?: number;
  newUsers?: number;
  casesByStage: Record<string, number>;
  supporterWorkload: { supporterId: string; name: string; caseCount: number }[];
  revenueByMonth: { month: string; revenue: number }[];
  revenueTrend?: RevenueTrendPoint[];
  caseTrend?: CaseTrendPoint[];
  userTrend?: UserTrendPoint[];
  serviceRevenue?: ServiceRevenuePoint[];
  period?: string;
  offset?: number;
  windowLabel?: string;
}

export function useAdminStats(period: string = "30d", offset: number = 0, enabled = true) {
  return useQuery<AdminStatsResponse>({
    queryKey: ["admin-stats", period, offset],
    queryFn: async () => {
      const response = await apiClient.get("/admin/stats", {
        params: { period, offset },
      });
      return response.data;
    },
    placeholderData: (previousData) => previousData,
    refetchInterval: 10000,
    enabled,
  });
}

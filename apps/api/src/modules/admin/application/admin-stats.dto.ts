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
  totalUsers: number;
  newUsers: number;
  casesByStage: Record<string, number>;
  supporterWorkload: { supporterId: string; name: string; caseCount: number }[];
  revenueByMonth: { month: string; revenue: number }[];
  revenueTrend: RevenueTrendPoint[];
  caseTrend: CaseTrendPoint[];
  userTrend: UserTrendPoint[];
  serviceRevenue: ServiceRevenuePoint[];
  period: string;
  offset: number;
  windowLabel: string;
}

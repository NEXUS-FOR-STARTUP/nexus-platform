"use client";

import React from "react";
import { Paper, Text, SimpleGrid } from "@mantine/core";
import type { AdminStatsResponse } from "../hooks/useAdminStats";

interface StatsKpiCardsProps {
  data: AdminStatsResponse;
  previous?: AdminStatsResponse;
}

interface KpiCard {
  label: string;
  value: string | number;
  detail: string;
  isAlert?: boolean;
  delta: number | null;
  goodWhenUp: boolean;
}

function percentChange(current: number | undefined, previous: number | undefined): number | null {
  if (current === undefined || previous === undefined || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export default function StatsKpiCards({ data, previous }: StatsKpiCardsProps) {
  // Cumulative values are all-time; deltas must compare window-scoped sums.
  const sumCases = (trend: { free: number; paid: number }[] | undefined) =>
    (trend ?? []).reduce((sum, point) => sum + point.free + point.paid, 0);
  const sumRevenue = (trend: { revenue: number }[] | undefined) =>
    (trend ?? []).reduce((sum, point) => sum + point.revenue, 0);

  const cards: KpiCard[] = [
    {
      label: "Tổng hồ sơ",
      value: data.totalCases.toLocaleString("en-US"),
      detail: `${data.freeCases} miễn phí · ${data.paidCases} trả phí`,
      delta: percentChange(sumCases(data.caseTrend), sumCases(previous?.caseTrend)),
      goodWhenUp: true,
    },
    {
      label: "Tỷ lệ chuyển đổi",
      value: `${data.conversionRate}%`,
      detail: "Hồ sơ chuyển sang trả phí",
      delta: null,
      goodWhenUp: true,
    },
    {
      label: "Doanh thu",
      value: `${data.totalRevenue.toLocaleString("en-US")} VND`,
      detail: "Tổng doanh thu tích luỹ",
      delta: percentChange(sumRevenue(data.revenueTrend), sumRevenue(previous?.revenueTrend)),
      goodWhenUp: true,
    },
    {
      label: "Người dùng",
      value: data.totalUsers === undefined ? "—" : data.totalUsers.toLocaleString("en-US"),
      detail: `+${(data.newUsers ?? 0).toLocaleString("en-US")} đăng ký trong kỳ`,
      delta: percentChange(data.newUsers, previous?.newUsers),
      goodWhenUp: true,
    },
    {
      label: "Quá hạn SLA",
      value: data.slaBreachCount,
      detail: data.slaBreachCount > 0 ? "Cần phân công lại" : "0 hồ sơ quá hạn",
      isAlert: data.slaBreachCount > 0,
      delta: null,
      goodWhenUp: false,
    },
  ];

  return (
    <SimpleGrid cols={{ base: 2, md: 3, lg: 5 }} spacing="md">
      {cards.map((card) => (
        <Paper
          key={card.label}
          p="md"
          radius="md"
          withBorder
          className="border-border-app bg-surface-app"
        >
          <Text size="xs" c="dimmed" fw={500} className="font-body">
            {card.label}
          </Text>
          <Text
            size="xl"
            fw={700}
            className={`font-heading mt-1 ${
              card.isAlert ? "text-danger" : "text-text-app"
            }`}
          >
            {card.value}
          </Text>
          <Text size="xs" c="dimmed" className="font-body mt-1">
            {card.detail}
          </Text>
          {card.delta !== null ? (
            <Text
              size="xs"
              className={`font-body mt-1 ${
                (card.goodWhenUp ? card.delta >= 0 : card.delta <= 0)
                  ? "text-success"
                  : "text-danger"
              }`}
            >
              {card.delta > 0 ? "▲" : card.delta < 0 ? "▼" : "—"} {Math.abs(card.delta)}% so với kỳ trước
            </Text>
          ) : null}
        </Paper>
      ))}
    </SimpleGrid>
  );
}

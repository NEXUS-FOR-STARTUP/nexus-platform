"use client";

import React from "react";
import { Text, Select, Group, ActionIcon, Checkbox } from "@mantine/core";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import StatsKpiCards from "./StatsKpiCards";
import StatsCharts from "./StatsCharts";
import type { AdminStatsResponse } from "../hooks/useAdminStats";

interface StatsDashboardProps {
  data: AdminStatsResponse | undefined;
  previous?: AdminStatsResponse;
  compareEnabled: boolean;
  onCompareChange: (enabled: boolean) => void;
  isLoading: boolean;
  period: string;
  offset: number;
  onPeriodChange: (period: string) => void;
  onOffsetChange: (offset: number) => void;
}

const PERIOD_OPTIONS = [
  { label: "7 ngày qua", value: "7d" },
  { label: "30 ngày qua", value: "30d" },
  { label: "12 tháng qua", value: "month" },
  { label: "Theo học kỳ", value: "semester" },
  { label: "Theo quý", value: "quarter" },
  { label: "Theo năm", value: "year" },
];

export default function StatsDashboard({
  data,
  previous,
  compareEnabled,
  onCompareChange,
  isLoading,
  period,
  offset,
  onPeriodChange,
  onOffsetChange,
}: StatsDashboardProps) {
  if (isLoading || !data) {
    return (
      <Text size="sm" c="dimmed" className="p-8 text-center font-body">
        Đang tải dữ liệu thống kê...
      </Text>
    );
  }

  return (
    <div className="space-y-6 font-body text-xs text-text-app">
      {/* Top Filter Bar */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <Text size="sm" fw={600} className="font-heading text-text-app">
          Chỉ số hoạt động
        </Text>
        <Group gap="xs">
          <ActionIcon
            variant="default"
            size="lg"
            aria-label="Kỳ trước"
            onClick={() => onOffsetChange(offset + 1)}
          >
            <CaretLeft size={16} />
          </ActionIcon>
          <Text size="xs" c="dimmed" className="min-w-[170px] text-center font-body">
            {data.windowLabel || ""}
          </Text>
          <ActionIcon
            variant="default"
            size="lg"
            aria-label="Kỳ sau"
            onClick={() => onOffsetChange(Math.max(0, offset - 1))}
            disabled={offset === 0}
          >
            <CaretRight size={16} />
          </ActionIcon>
          <Select
            size="sm"
            radius="md"
            value={period}
            onChange={(val) => val && onPeriodChange(val)}
            data={PERIOD_OPTIONS}
            allowDeselect={false}
            w={160}
            className="font-body"
          />
          <Checkbox
            size="xs"
            label="So sánh kỳ trước"
            checked={compareEnabled}
            onChange={(event) => onCompareChange(event.currentTarget.checked)}
            className="font-body"
          />
        </Group>
      </div>

      {/* KPI Cards */}
      <StatsKpiCards data={data} previous={compareEnabled ? previous : undefined} />

      {/* 4 Clean Charts */}
      <StatsCharts data={data} previous={compareEnabled ? previous : undefined} />
    </div>
  );
}

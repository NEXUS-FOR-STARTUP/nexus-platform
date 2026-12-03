"use client";

import { Paper, Text, SimpleGrid } from "@mantine/core";
import { AreaChart, DonutChart, BarChart } from "@mantine/charts";
import { STAGES } from "@app/shared/stages";
import type { AdminStatsResponse } from "../hooks/useAdminStats";

interface StatsChartsProps {
  data: AdminStatsResponse;
  previous?: AdminStatsResponse;
}

const STAGE_LABELS: Record<string, string> = {
  intake_pending: "Chờ thông tin",
  intake_ready: "Chờ duyệt",
  submitted: "Đã gửi",
  under_review: "Đang phản biện",
  report_ready: "Báo cáo sẵn sàng",
  waiting_for_revision: "Chờ sửa đổi",
  revision_submitted: "Đã sửa đổi",
  completed: "Hoàn thành",
  rejected: "Từ chối",
  closed: "Đã đóng",
};

const DONUT_PALETTE = [
  { mantine: "blue.6", hex: "#2563eb" },
  { mantine: "cyan.6", hex: "#0891b2" },
  { mantine: "teal.6", hex: "#0d9488" },
  { mantine: "indigo.6", hex: "#4f46e5" },
  { mantine: "violet.6", hex: "#7c3aed" },
  { mantine: "orange.6", hex: "#ea580c" },
  { mantine: "yellow.6", hex: "#ca8a04" },
  { mantine: "red.6", hex: "#dc2626" },
  { mantine: "gray.6", hex: "#64748b" },
];

const SERVICE_LABELS: Record<string, string> = Object.fromEntries(
  STAGES.filter((stage) => stage.serviceType).map((stage) => [stage.serviceType, stage.name])
);

export default function StatsCharts({ data, previous }: StatsChartsProps) {
  // Revenue AreaChart Data
  const revenueTrendData = (data.revenueTrend || []).map((r) => ({
    label: r.label,
    "Doanh thu": r.revenue,
  }));

  const areaChartData =
    revenueTrendData.length > 0
      ? revenueTrendData
      : (data.revenueByMonth || []).map((r) => ({
          label: r.month,
          "Doanh thu": r.revenue,
        }));

  // Same-window comparison: bucket counts match, so index alignment is safe.
  const previousRevenue = previous?.revenueTrend || [];
  const withPrevious = areaChartData.length > 0 && previousRevenue.length === areaChartData.length;
  const areaChartWithPrevious = withPrevious
    ? areaChartData.map((row, idx) => ({ ...row, "Kỳ trước": previousRevenue[idx].revenue }))
    : areaChartData;

  // User Registration Trend BarChart Data
  const userTrendData = (data.userTrend || []).map((u) => ({
    label: u.label,
    "Người đăng ký": u.count,
  }));

  // Revenue by service type, pivoted to one row per bucket
  const serviceRows = data.serviceRevenue || [];
  const serviceLabels = Array.from(new Set(serviceRows.map((r) => r.label)));
  const serviceTypes = Array.from(new Set(serviceRows.map((r) => r.serviceType)));
  const serviceByLabel = new Map<string, Record<string, number>>();
  for (const row of serviceRows) {
    const bucket = serviceByLabel.get(row.label) ?? {};
    bucket[SERVICE_LABELS[row.serviceType] ?? row.serviceType] = row.revenue;
    serviceByLabel.set(row.label, bucket);
  }
  const serviceChartData = serviceLabels.map((label) => ({
    label,
    ...serviceByLabel.get(label),
  }));
  const serviceSeries = serviceTypes.map((code, idx) => ({
    name: SERVICE_LABELS[code] ?? code,
    color: DONUT_PALETTE[idx % DONUT_PALETTE.length].mantine,
  }));

  // Donut Chart Data
  const donutData = Object.entries(data.casesByStage || {})
    .filter(([, count]) => count > 0)
    .map(([stage, count], idx) => {
      const palette = DONUT_PALETTE[idx % DONUT_PALETTE.length];
      return {
        name: STAGE_LABELS[stage] || stage,
        value: count,
        color: palette.mantine,
        hex: palette.hex,
      };
    });

  return (
    <div className="space-y-6">
      {/* Row 1: Revenue AreaChart + Stage DonutChart */}
      <SimpleGrid cols={{ base: 1, lg: 3 }} spacing="md">
        <Paper
          p="md"
          radius="md"
          withBorder
          className="border-border-app bg-surface-app lg:col-span-2"
        >
          <div className="flex items-center justify-between mb-4">
            <Text size="sm" fw={600} className="font-heading text-text-app">
              Doanh thu
            </Text>
            <Text size="xs" c="dimmed">
              VND
            </Text>
          </div>
          {areaChartData.length > 0 ? (
            <AreaChart
              h={260}
              data={areaChartWithPrevious}
              dataKey="label"
              series={
                withPrevious
                  ? [
                      { name: "Doanh thu", color: "blue.6" },
                      { name: "Kỳ trước", color: "gray.4" },
                    ]
                  : [{ name: "Doanh thu", color: "blue.6" }]
              }
              valueFormatter={(value) =>
                `${Number(value).toLocaleString("en-US")} VND`
              }
              curveType="monotone"
              tickLine="xy"
              gridAxis="xy"
              withDots={false}
              activeDotProps={{ r: 5, strokeWidth: 2 }}
            />
          ) : (
            <Text size="xs" c="dimmed" className="py-12 text-center">
              Chưa có dữ liệu giao dịch
            </Text>
          )}
        </Paper>

        <Paper
          p="md"
          radius="md"
          withBorder
          className="border-border-app bg-surface-app flex flex-col justify-between"
        >
          <Text size="sm" fw={600} className="font-heading text-text-app mb-4">
            Trạng thái hồ sơ
          </Text>
          {donutData.length > 0 ? (
            <div className="flex flex-col items-center justify-center flex-grow py-2">
              <DonutChart
                h={180}
                data={donutData}
                withTooltip
                chartLabel={`${data.totalCases} hồ sơ`}
                size={160}
                thickness={20}
              />
              <div className="mt-4 flex flex-wrap justify-center gap-1.5 max-h-24 overflow-y-auto">
                {donutData.map((item) => (
                  <span
                    key={item.name}
                    className="inline-flex items-center gap-1.5 text-xs text-text-muted px-2 py-0.5 rounded-full bg-surface-soft border border-border-app"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: item.hex }}
                    />
                    <span>{item.name}</span>
                    <span className="font-semibold text-text-app">({item.value})</span>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <Text size="xs" c="dimmed" className="py-12 text-center">
              Chưa có hồ sơ trong hệ thống
            </Text>
          )}
        </Paper>
      </SimpleGrid>

      {/* Row 2: User Registrations + Revenue by Service BarCharts */}
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        <Paper
          p="md"
          radius="md"
          withBorder
          className="border-border-app bg-surface-app"
        >
          <Text size="sm" fw={600} className="font-heading text-text-app mb-4">
            Người dùng đăng ký
          </Text>
          {userTrendData.length > 0 ? (
            <BarChart
              h={240}
              data={userTrendData}
              dataKey="label"
              series={[{ name: "Người đăng ký", color: "violet.6" }]}
              tickLine="xy"
              gridAxis="xy"
            />
          ) : (
            <Text size="xs" c="dimmed" className="py-12 text-center">
              Chưa có người đăng ký mới
            </Text>
          )}
        </Paper>

        <Paper
          p="md"
          radius="md"
          withBorder
          className="border-border-app bg-surface-app"
        >
          <Text size="sm" fw={600} className="font-heading text-text-app mb-4">
            Doanh thu theo dịch vụ
          </Text>
          {serviceChartData.length > 0 ? (
            <BarChart
              h={240}
              data={serviceChartData}
              dataKey="label"
              type="stacked"
              series={serviceSeries}
              tickLine="xy"
              gridAxis="xy"
            />
          ) : (
            <Text size="xs" c="dimmed" className="py-12 text-center">
              Chưa có doanh thu theo dịch vụ
            </Text>
          )}
        </Paper>
      </SimpleGrid>
    </div>
  );
}

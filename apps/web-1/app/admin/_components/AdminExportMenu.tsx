"use client";

import { useState } from "react";
import { Button, Checkbox, Popover, ScrollArea, Select, Stack, Text } from "@mantine/core";
import { DownloadSimple as Download } from "@phosphor-icons/react";
import type { AdminExportPreset, AdminExportResource } from "@repo/validation";
import { useAdminExport } from "../hooks/useAdminExport";

const PRESETS: Array<{ value: AdminExportPreset; label: string }> = [
  { value: "this_month", label: "Tháng này" },
  { value: "last_month", label: "Tháng trước" },
  { value: "this_quarter", label: "Quý này" },
  { value: "this_year", label: "Năm nay" },
  { value: "all", label: "Tất cả" },
];

const FILES: Array<{ value: AdminExportResource; label: string; primary?: boolean }> = [
  { value: "xlsx", label: "Excel đầy đủ (.xlsx)", primary: true },
  { value: "zip", label: "Bộ CSV cho BI (.zip)" },
  { value: "accounts", label: "CSV tài khoản" },
  { value: "kpi", label: "CSV KPI" },
  { value: "orders", label: "CSV đơn hàng" },
  { value: "order-items", label: "CSV chi tiết đơn" },
  { value: "discounts", label: "CSV mã giảm giá" },
  { value: "cases", label: "CSV hồ sơ" },
  { value: "deposits", label: "CSV nạp tiền" },
  { value: "transactions", label: "CSV giao dịch ví" },
  { value: "wallet-balances", label: "CSV số dư ví" },
  { value: "receivables", label: "CSV công nợ" },
  { value: "refunds", label: "CSV hoàn tiền" },
];

export default function AdminExportMenu() {
  const { exportReport, isExporting } = useAdminExport();
  const [opened, setOpened] = useState(false);
  const [preset, setPreset] = useState<AdminExportPreset>("this_month");
  const [includeDev, setIncludeDev] = useState(false);

  const run = (resource: AdminExportResource) => {
    setOpened(false);
    void exportReport(resource, preset, includeDev);
  };

  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-end" width={280} shadow="md">
      <Popover.Target>
        <Button
          variant="default"
          size="sm"
          loading={isExporting}
          leftSection={<Download className="w-3.5 h-3.5" />}
          className="cursor-pointer"
          onClick={() => setOpened((value) => !value)}
        >
          Xuất dữ liệu
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Text size="xs" c="dimmed" mb={4}>
          Kỳ dữ liệu
        </Text>
        <Select
          size="xs"
          mb="sm"
          data={PRESETS}
          value={preset}
          onChange={(value) => value && setPreset(value as AdminExportPreset)}
          allowDeselect={false}
        />
        <Checkbox
          size="xs"
          mb="sm"
          label="Bao gồm tài khoản dev"
          checked={includeDev}
          onChange={(event) => setIncludeDev(event.currentTarget.checked)}
        />
        <ScrollArea.Autosize mah={360} type="auto">
          <Stack gap={4}>
            {FILES.map((file) => (
              <Button
                key={file.value}
                size="xs"
                variant={file.primary ? "filled" : "subtle"}
                justify="start"
                onClick={() => run(file.value)}
              >
                {file.label}
              </Button>
            ))}
          </Stack>
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  );
}

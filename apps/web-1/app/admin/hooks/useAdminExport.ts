import { useState } from "react";
import { notifications } from "@mantine/notifications";
import { apiClient } from "@/lib/api-client";
import type { AdminExportPreset, AdminExportResource } from "@repo/validation";

const LABELS: Record<AdminExportResource, string> = {
  accounts: "tài khoản",
  cases: "hồ sơ",
  orders: "đơn hàng",
  "order-items": "chi tiết đơn",
  discounts: "mã giảm giá",
  deposits: "nạp tiền",
  transactions: "giao dịch ví",
  "wallet-balances": "số dư ví",
  receivables: "công nợ",
  refunds: "hoàn tiền",
  kpi: "KPI",
  xlsx: "báo cáo Excel",
  zip: "bộ CSV",
};

function filenameFromHeader(header: string | undefined, fallback: string): string {
  const match = header?.match(/filename="?([^"]+)"?/i);
  return match?.[1] ?? fallback;
}

export function useAdminExport() {
  const [isExporting, setIsExporting] = useState(false);

  const exportReport = async (
    resource: AdminExportResource,
    preset: AdminExportPreset,
    includeDev = false,
  ) => {
    setIsExporting(true);
    try {
      const response = await apiClient.get("/admin/exports", {
        params: { resource, preset, include_dev: includeDev ? "true" : "false" },
        responseType: "blob",
      });
      const headerValue = (name: string): string | undefined => {
        const value = response.headers[name];
        return typeof value === "string" ? value : undefined;
      };
      const contentType = headerValue("content-type") ?? "application/octet-stream";
      const blob = new Blob([response.data], { type: contentType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filenameFromHeader(headerValue("content-disposition"), `nexus-${resource}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      let message = `Không tải được ${LABELS[resource]}.`;
      const data = (error as { response?: { data?: unknown } })?.response?.data;
      if (data instanceof Blob) {
        try {
          const parsed = JSON.parse(await data.text()) as { message?: string };
          if (parsed.message) message = parsed.message;
        } catch {
          /* keep default */
        }
      }
      notifications.show({
        color: "red",
        title: "Xuất dữ liệu thất bại",
        message,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return { exportReport, isExporting };
}

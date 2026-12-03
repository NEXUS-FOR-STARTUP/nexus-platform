import { AppError } from "../../../../shared/domain/app-error.js";
import { ADMIN_EXPORT_SECTIONS, type AdminExportSection } from "@repo/validation";

export type ExportSection = AdminExportSection;

export const SECTION_SHEETS: Record<ExportSection, string[]> = {
  summary: ["Tổng hợp"],
  accounts: ["Tài khoản"],
  sales: ["Đơn hàng", "Chi tiết đơn", "Mã giảm giá"],
  accounting: ["Nạp tiền", "Giao dịch ví", "Số dư ví", "Công nợ", "Hoàn tiền"],
  cases: ["Hồ sơ"],
};

export function parseSections(raw: string | undefined): ExportSection[] {
  if (!raw || raw === "all") return [...ADMIN_EXPORT_SECTIONS];
  const values = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (values.length === 0) throw new AppError(400, "VALIDATION_ERROR", "sections không hợp lệ");
  const allowed = new Set<string>(ADMIN_EXPORT_SECTIONS);
  for (const value of values) {
    if (!allowed.has(value)) {
      throw new AppError(400, "VALIDATION_ERROR", `sections không hợp lệ: ${value}`);
    }
  }
  return values as ExportSection[];
}

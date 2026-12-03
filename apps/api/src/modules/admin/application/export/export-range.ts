import { ADMIN_EXPORT_PRESETS, type AdminExportPreset } from "@repo/validation";
import { AppError } from "../../../../shared/domain/app-error.js";

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ExportPreset = AdminExportPreset;

export interface ExportRange {
  preset: ExportPreset | "custom";
  from: Date;
  toExclusive: Date;
  asOf: Date;
  fromDay: string;
  toDay: string;
  month: string;
  label: string;
}

export interface ExportRangeInput {
  preset?: string;
  from?: string;
  to?: string;
}

function vnParts(ms: number) {
  const t = new Date(ms + VN_OFFSET_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
}

function vnMidnight(y: number, m: number, d: number): number {
  return Date.UTC(y, m, d) - VN_OFFSET_MS;
}

function dayString(ms: number): string {
  const t = new Date(ms + VN_OFFSET_MS);
  const y = t.getUTCFullYear();
  const m = String(t.getUTCMonth() + 1).padStart(2, "0");
  const d = String(t.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function monthString(ms: number): string {
  const t = new Date(ms + VN_OFFSET_MS);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function formatVnDay(value: Date | null | undefined): string {
  return value ? dayString(value.getTime()) : "";
}

export function formatVnTime(value: Date | null | undefined): string {
  if (!value) return "";
  const t = new Date(value.getTime() + VN_OFFSET_MS);
  return `${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`;
}

export function formatVnDateTime(value: Date | null | undefined): string {
  if (!value) return "";
  return `${formatVnDay(value)} ${formatVnTime(value)}`;
}

function parseDay(raw: string | undefined, field: string): { y: number; m: number; d: number } | null {
  if (!raw) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) throw new AppError(400, "VALIDATION_ERROR", `${field} không hợp lệ`);
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const ms = vnMidnight(y, m, d);
  if (dayString(ms) !== raw) throw new AppError(400, "VALIDATION_ERROR", `${field} không hợp lệ`);
  return { y, m, d };
}

export function parseExportRange(input: ExportRangeInput = {}): ExportRange {
  const now = vnParts(Date.now());
  const preset = (input.preset || "this_month") as ExportPreset;
  if (!ADMIN_EXPORT_PRESETS.includes(preset as AdminExportPreset)) throw new AppError(400, "VALIDATION_ERROR", "preset không hợp lệ");

  let fromMs: number;
  let toMs: number;
  let label: string;

  if (input.from || input.to) {
    const from = parseDay(input.from, "from") ?? { y: now.y, m: now.m, d: 1 };
    const to = parseDay(input.to, "to") ?? { y: now.y, m: now.m, d: now.d };
    fromMs = vnMidnight(from.y, from.m, from.d);
    toMs = vnMidnight(to.y, to.m, to.d) + DAY_MS;
    if (fromMs >= toMs) throw new AppError(400, "VALIDATION_ERROR", "Khoảng ngày không hợp lệ");
    label = `${dayString(fromMs)} → ${dayString(toMs - 1)}`;
  } else if (preset === "this_month") {
    fromMs = vnMidnight(now.y, now.m, 1);
    toMs = vnMidnight(now.y, now.m + 1, 1);
    label = `Tháng ${now.m + 1}/${now.y}`;
  } else if (preset === "last_month") {
    fromMs = vnMidnight(now.y, now.m - 1, 1);
    toMs = vnMidnight(now.y, now.m, 1);
    const last = vnParts(fromMs);
    label = `Tháng ${last.m + 1}/${last.y}`;
  } else if (preset === "this_quarter") {
    const q = Math.floor(now.m / 3) * 3;
    fromMs = vnMidnight(now.y, q, 1);
    toMs = vnMidnight(now.y, q + 3, 1);
    label = `Quý ${q / 3 + 1}/${now.y}`;
  } else if (preset === "this_year") {
    fromMs = vnMidnight(now.y, 0, 1);
    toMs = vnMidnight(now.y + 1, 0, 1);
    label = `Năm ${now.y}`;
  } else {
    fromMs = vnMidnight(2000, 0, 1);
    toMs = vnMidnight(now.y, now.m, now.d) + DAY_MS;
    label = "Tất cả";
  }

  return {
    preset: input.from || input.to ? "custom" : preset,
    from: new Date(fromMs),
    toExclusive: new Date(toMs),
    asOf: new Date(toMs),
    fromDay: dayString(fromMs),
    toDay: dayString(toMs - 1),
    month: monthString(toMs - 1),
    label,
  };
}

import type { AdminExportQuery } from "@repo/validation";
import { parseExportRange } from "./export-range.js";
import { buildExportDataset } from "./export-dataset.js";
import { buildCsv } from "./build-csv.js";
import { buildWorkbook } from "./build-workbook.js";
import { buildZip } from "./build-zip.js";
import { parseSections } from "./export-sections.js";

export interface ExportFileResult {
  body: Buffer;
  filename: string;
  contentType: string;
}

export async function exportReportUseCase(query: AdminExportQuery): Promise<ExportFileResult> {
  const range = parseExportRange({ preset: query.preset, from: query.from, to: query.to });
  const sections = parseSections(query.sections);
  const dataset = await buildExportDataset(range, query.include_dev === "true");
  const base = `nexus-${query.resource}-${range.fromDay}_${range.toDay}`;

  if (query.resource === "xlsx") {
    return {
      body: await buildWorkbook(dataset, sections),
      filename: `${base}.xlsx`,
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }
  if (query.resource === "zip") {
    return {
      body: await buildZip(dataset, sections, query.include_dev === "true"),
      filename: `${base}.zip`,
      contentType: "application/zip",
    };
  }
  return {
    body: Buffer.from(buildCsv(dataset, query.resource), "utf8"),
    filename: `${base}.csv`,
    contentType: "text/csv; charset=utf-8",
  };
}

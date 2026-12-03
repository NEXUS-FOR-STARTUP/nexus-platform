import JSZip from "jszip";
import { createHash } from "node:crypto";
import { buildCsv, countCsvRows, type CsvResource } from "./build-csv.js";
import type { ExportDataset } from "./export-dataset.js";
import type { ExportSection } from "./export-sections.js";

const FILE_BY_SECTION: Record<ExportSection, CsvResource[]> = {
  summary: ["dictionary", "kpi"],
  accounts: ["accounts"],
  sales: ["orders", "order-items", "discounts"],
  accounting: ["deposits", "transactions", "wallet-balances", "receivables", "refunds"],
  cases: ["cases"],
};

const FILE_NAME: Record<CsvResource, string> = {
  cases: "ho-so.csv",
  accounts: "tai-khoan.csv",
  deposits: "nap-tien.csv",
  transactions: "giao-dich-vi.csv",
  "wallet-balances": "so-du-vi.csv",
  orders: "don-hang.csv",
  "order-items": "chi-tiet-don.csv",
  discounts: "ma-giam-gia.csv",
  refunds: "hoan-tien.csv",
  receivables: "cong-no.csv",
  kpi: "kpi.csv",
  dictionary: "tu-dien-cot.csv",
};

export async function buildZip(
  dataset: ExportDataset,
  sections: ExportSection[],
  includeDev = false,
): Promise<Buffer> {
  const zip = new JSZip();
  const resources = new Set<CsvResource>(["dictionary"]);
  for (const section of sections) {
    for (const resource of FILE_BY_SECTION[section]) resources.add(resource);
  }

  const manifestFiles: Array<{ name: string; rows: number; sha256: string; bytes: number }> = [];
  for (const resource of resources) {
    const csv = buildCsv(dataset, resource);
    zip.file(FILE_NAME[resource], csv);
    manifestFiles.push({
      name: FILE_NAME[resource],
      rows: countCsvRows(dataset, resource),
      sha256: createHash("sha256").update(csv).digest("hex"),
      bytes: Buffer.byteLength(csv),
    });
  }

  zip.file(
    "manifest.json",
    JSON.stringify(
      {
        schema_version: 2,
        app_version: process.env.APP_VERSION ?? "unknown",
        generated_at: new Date().toISOString(),
        error: null,
        range: {
          preset: dataset.range.preset,
          from: dataset.range.fromDay,
          to: dataset.range.toDay,
          timezone: "Asia/Ho_Chi_Minh",
        },
        filters: { sections, include_dev: includeDev },
        counts: dataset.counts,
        dev_users_excluded: includeDev ? 0 : dataset.devUserCount,
        files: manifestFiles,
      },
      null,
      2,
    ),
  );

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

// GET /imports/export?entities=…: several registers in one download. One
// entity is its own file exactly as GET /imports/:entity/export gives it;
// several come as ONE .zip with every entity's file — or files, when an
// entity has more rows than the import takes in one (the same "-del-N"
// parts). Pure.
import type { ImportEntity, ImportExportFormat } from "@navet/shared";
import { tableCsv } from "@navet/shared";
import { tableXlsx } from "../../system/service/table-export.js";
import { buildStoredZip } from "../../system/service/xlsx-writer.js";
import {
  ZIP_CONTENT_TYPE,
  importExportBasename,
  importExportTable,
  renderImportExport,
  splitImportExportBlocks,
  type ImportExportBlock,
  type ImportExportFile,
} from "./import-export.js";

export function renderImportExportBundle(
  items: { entity: ImportEntity; blocks: ImportExportBlock[] }[],
  format: ImportExportFormat,
  date: string,
  maxRows: number
): ImportExportFile {
  if (items.length === 1) return renderImportExport(items[0]!.entity, items[0]!.blocks, format, date, maxRows);
  const entries: { name: string; data: Buffer }[] = [];
  let rowCount = 0;
  for (const { entity, blocks } of items) {
    const parts = splitImportExportBlocks(blocks, maxRows);
    const basename = importExportBasename(entity, date);
    parts.forEach((rows, index) => {
      rowCount += rows.length;
      const { table, textColumns } = importExportTable(entity, rows);
      const content = format === "xlsx" ? tableXlsx(table, "Import", textColumns) : Buffer.from(tableCsv(table), "utf8");
      const suffix = parts.length > 1 ? `-del-${index + 1}` : "";
      entries.push({ name: `${basename}${suffix}.${format}`, data: content });
    });
  }
  return {
    filename: `export-${date}.zip`,
    content: buildStoredZip(entries),
    contentType: ZIP_CONTENT_TYPE,
    rowCount,
    partCount: entries.length,
  };
}

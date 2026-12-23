// GET /imports/export?entities=…: several registers in one download. One
// entity is its own file exactly as GET /imports/:entity/export gives it.
// Several are, in Excel, ONE workbook with a sheet per entity — named after
// the type, which is how the import knows it again — and in CSV a .zip of
// one file per entity. An entity with more rows than the import takes in one
// file comes as several sheets ("Artiklar (2)") or files ("-del-N"). A
// workbook the import could not take back (its size limits) comes as a .zip
// of one workbook per entity instead. Pure.
import type { ImportEntity, ImportExportFormat } from "@navet/shared";
import { tableCsv } from "@navet/shared";
import { XLSX_CONTENT_TYPE, tableSheet } from "../../system/service/table-export.js";
import { buildZip, writeXlsx, type ZipEntry } from "../../system/service/xlsx-writer.js";
import { MAX_IMPORT_FILE_BYTES, MAX_XLSX_UNPACKED_BYTES } from "./csv.js";
import {
  ZIP_CONTENT_TYPE,
  importExportBasename,
  importExportTable,
  importExportXlsx,
  renderImportExport,
  splitImportExportBlocks,
  type ImportExportBlock,
  type ImportExportCells,
  type ImportExportFile,
} from "./import-export.js";
import { importSheetName } from "./import-template.js";
import { zipUnpackedBytes } from "./zip-entries.js";

export interface ImportBookLimits {
  bytes: number;
  unpackedBytes: number;
}

export function renderImportExportBundle(
  items: { entity: ImportEntity; blocks: ImportExportBlock[] }[],
  format: ImportExportFormat,
  date: string,
  maxRows: number,
  limits: ImportBookLimits = { bytes: MAX_IMPORT_FILE_BYTES, unpackedBytes: MAX_XLSX_UNPACKED_BYTES }
): ImportExportFile {
  if (items.length === 1) return renderImportExport(items[0]!.entity, items[0]!.blocks, format, date, maxRows);
  const split = items.map(({ entity, blocks }) => ({ entity, parts: splitImportExportBlocks(blocks, maxRows) }));
  const counts = {
    rowCount: split.reduce((sum, { parts }) => sum + parts.reduce((n, rows) => n + rows.length, 0), 0),
    partCount: split.reduce((sum, { parts }) => sum + parts.length, 0),
  };

  if (format === "xlsx") {
    const content = writeXlsx(
      {
        sheets: split.flatMap(({ entity, parts }) =>
          parts.map((rows, index) => {
            const { table, textColumns } = importExportTable(entity, rows);
            return tableSheet(table, importSheetName(entity, index + 1), textColumns);
          })
        ),
      },
      { deflate: true }
    );
    if (content.length <= limits.bytes && (zipUnpackedBytes(content) ?? 0) <= limits.unpackedBytes) {
      return { filename: `export-${date}.xlsx`, content, contentType: XLSX_CONTENT_TYPE, ...counts };
    }
  }

  const render = (entity: ImportEntity, rows: ImportExportCells[]): Buffer =>
    format === "xlsx" ? importExportXlsx(entity, rows) : Buffer.from(tableCsv(importExportTable(entity, rows).table), "utf8");
  const entries = split.flatMap(({ entity, parts }): ZipEntry[] =>
    parts.map((rows, index) => ({
      name: `${importExportBasename(entity, date)}${parts.length > 1 ? `-del-${index + 1}` : ""}.${format}`,
      data: render(entity, rows),
    }))
  );
  return { filename: `export-${date}.zip`, content: buildZip(entries, { deflate: true }), contentType: ZIP_CONTENT_TYPE, ...counts };
}

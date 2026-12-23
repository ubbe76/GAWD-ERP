// Ladda ned filen med felen (POST /imports/error-file): the file's own
// columns and rows with ONE column in front, IMPORT_ERROR_COLUMN, that says
// what is wrong with each row. Every row is there, in the file's order — the
// user corrects the marked ones and drops the same file back, and the column
// is removed again when the file is read (stripImportErrorColumn, called by
// parse and detect). Pure.
import { IMPORT_ERROR_COLUMN, exportTable, type CsvColumn, type ImportErrorFileInput } from "@navet/shared";
import { tableSheet } from "../../system/service/table-export.js";
import { writeXlsx } from "../../system/service/xlsx-writer.js";
import { normalizeHeader } from "./import.service.js";

// Compared as headings are everywhere in the import (normalizeHeader), so a
// re-typed "fel i gawd" is the column too. Normalized per call:
// import.service.ts imports this file, so nothing of it may run at load.
export function isImportErrorColumn(header: string): boolean {
  return normalizeHeader(header) === normalizeHeader(IMPORT_ERROR_COLUMN);
}

// Drops the error column — wherever it stands, and every one of them — from
// the headers and from every row. A file without it is returned as it is.
export function stripImportErrorColumn<T extends { headers: string[]; rows: string[][] }>(parsed: T): T {
  const drop = new Set(parsed.headers.flatMap((header, index) => (isImportErrorColumn(header) ? [index] : [])));
  if (drop.size === 0) return parsed;
  const keep = <C>(cells: C[]): C[] => cells.filter((_, index) => !drop.has(index));
  return { ...parsed, headers: keep(parsed.headers), rows: parsed.rows.map(keep) };
}

// "artiklar.csv" -> "artiklar-fel.xlsx"; without a name "importfel.xlsx".
export function importErrorFileName(fileName: string | undefined): string {
  const base = (fileName ?? "").replace(/\.[^./\\]*$/, "").replace(/[/\\]/g, "-").trim();
  return base === "" ? "importfel.xlsx" : `${base}-fel.xlsx`;
}

export function buildImportErrorFile(input: ImportErrorFileInput): { filename: string; content: Buffer } {
  // The row numbers are the preview's: the heading row is 1.
  const messages = new Map<number, string[]>();
  for (const error of input.errors) {
    const list = messages.get(error.rowNumber) ?? [];
    list.push(...error.messages.map((message) => message.trim()).filter((message) => message !== ""));
    messages.set(error.rowNumber, list);
  }
  // A file that already carries the column (downloaded twice) gets one, not two.
  const file = stripImportErrorColumn({ headers: input.headers, rows: input.rows });
  type Row = { error: string; cells: string[] };
  const columns: CsvColumn<Row>[] = [
    { label: IMPORT_ERROR_COLUMN, format: "text", value: (row) => row.error },
    ...file.headers.map((label, index): CsvColumn<Row> => ({ label, format: "text", value: (row) => row.cells[index] ?? "" })),
  ];
  const rows = file.rows.map((cells, index): Row => ({ error: (messages.get(index + 2) ?? []).join("; "), cells }));
  // Every column is Text: an article number 00123 or a date must come back
  // exactly as the file had it.
  // Packed: a big file's would otherwise be larger than what can be read back.
  const sheet = tableSheet(exportTable(columns, rows), "Import", columns.map((_, index) => index));
  const content = writeXlsx({ sheets: [sheet] }, { deflate: true });
  return { filename: importErrorFileName(input.fileName), content };
}

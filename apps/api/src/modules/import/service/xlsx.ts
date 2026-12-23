// Excel (.xlsx) reading for the Monitor G5 import — the sibling of csv.ts.
// Unlike the CSV parser this one leans on a dependency (read-excel-file):
// an .xlsx is a zip container of OOXML parts, and hand-rolling that has a
// far worse effort/risk ratio than the CSV grammar did.
import readXlsxFile from "read-excel-file/node";
import {
  CsvRowLimitError,
  EmptyCsvError,
  MAX_IMPORT_ROWS,
  MAX_XLSX_UNPACKED_BYTES,
  UnreadableImportFileError,
  XlsxTooLargeError,
  stripControlCharacters,
} from "./csv.js";
import { zipUnpackedBytes } from "./zip-entries.js";

export type ParsedXlsx = {
  sheetName: string;
  sheetCount: number;
  headers: string[];
  rows: string[][];
};

// OOXML writes characters XML cannot hold as "_xHHHH_" (ST_Xstring), and
// Monitor's multi-line cells arrive as "Rad 1_x000d_\nRad 2" — read-excel-file
// leaves the escape in place. "_x005F_" escapes a literal underscore, so
// "_x005F_x000d_" is the text "_x000d_". Line breaks then collapse to "\n"
// (CR, CRLF and the escaped CR before a real LF are all ONE break), which is
// what the card's text areas store.
export function decodeOoxmlText(value: string): string {
  const decoded = value.includes("_x")
    ? value.replace(/_x([0-9a-fA-F]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    : value;
  return decoded.includes("\r") ? decoded.replace(/\r+\n|\r/g, "\n") : decoded;
}

// read-excel-file hands back typed cells; every planner downstream consumes
// string[][] and parses numbers with normalizeDecimal, so everything is
// stringified here — losslessly and locale-free.
function cellToString(value: unknown): string {
  if (value === null || value === undefined) return "";
  // decodeOoxmlText turns "_x0000_" into NUL — stripped with the other
  // control characters Postgres text cannot hold or the user cannot see.
  if (typeof value === "string") return stripControlCharacters(decodeOoxmlText(value)).trim();
  // String(2.5) is "2.5" — a dot decimal, which normalizeDecimal handles.
  if (typeof value === "number") return String(value);
  // Matches the Ja/Nej/1/0/true/false vocabulary the boolean fields accept.
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

export interface XlsxSheetRecords {
  sheetName: string;
  /** Heading row first; the empty rows are dropped, so [] is an empty sheet. */
  records: string[][];
}

// Every sheet of the workbook, in its own order.
export async function readXlsxSheets(buf: Buffer): Promise<XlsxSheetRecords[]> {
  // Bounded before anything is unpacked: a 20 MB upload can unpack to
  // gigabytes, and the reader unpacks and parses every sheet before the
  // 10 000-row limit is even looked at.
  const unpacked = zipUnpackedBytes(buf);
  if (unpacked !== null && unpacked > MAX_XLSX_UNPACKED_BYTES) throw new XlsxTooLargeError();

  let sheets: { sheet: string; data: unknown[][] }[];
  try {
    sheets = (await readXlsxFile(buf)) as unknown as { sheet: string; data: unknown[][] }[];
  } catch {
    // The library's own errors are English and unhelpful to the user.
    throw new UnreadableImportFileError();
  }

  // Fully empty rows are dropped, matching parseRecords' blank-line handling
  // in csv.ts. Note that this shifts rowNumber away from Excel's own row
  // numbering when a file has blank rows in the middle — the same quirk the
  // CSV path already has, and the lesser evil compared with a blank spacer
  // row failing as "Artikelnummer saknas" and blocking the whole import.
  return sheets.map(({ sheet, data }) => ({
    sheetName: sheet,
    records: data.map((row) => row.map(cellToString)).filter((row) => row.some((cell) => cell !== "")),
  }));
}

export function sheetTable({ sheetName, records }: XlsxSheetRecords, sheetCount: number): ParsedXlsx {
  const [headers, ...rows] = records;
  if (!headers) throw new EmptyCsvError();
  if (rows.length > MAX_IMPORT_ROWS) throw new CsvRowLimitError();
  // cellToString already trims; this mirrors parseCsvBuffer's explicit trim.
  return { sheetName, sheetCount, headers: headers.map((header) => header.trim()), rows };
}

// The first sheet alone (POST /imports/:entity/parse).
export async function parseXlsxBuffer(buf: Buffer): Promise<ParsedXlsx> {
  const sheets = await readXlsxSheets(buf);
  if (!sheets[0]) throw new EmptyCsvError();
  return sheetTable(sheets[0], sheets.length);
}

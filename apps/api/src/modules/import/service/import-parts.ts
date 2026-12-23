// What an upload holds: a .csv is one table, a workbook one per sheet, a
// .zip every file in it. POST /imports/detect answers with each of them as a
// file of its own. What is left out — a member that is no import file, a
// sheet nobody can read — is named with the reason, never dropped in
// silence. Pure apart from the reader's own unpacking.
import { MAX_IMPORT_BATCH_FILES } from "@navet/shared";
import {
  EmptyCsvError,
  ImportFileError,
  UnreadableImportFileError,
  MAX_XLSX_UNPACKED_BYTES,
  XlsxTooLargeError,
  ZipImportFileError,
} from "./csv.js";
import { INSTRUCTIONS_SHEET } from "./import-template.js";
import { parseImportFile, workbookTable, type ParsedImportFile } from "./parse-file.js";
import { readXlsxSheets, sheetTable } from "./xlsx.js";
import { isOoxmlArchive, readZipDirectory, readZipEntry, unpackedBytesOf, type ZipDirectoryEntry } from "./zip-entries.js";

export interface ImportPart {
  /** Shown to the user: the file's name, "bok – Kunder.xlsx" for a sheet, the member's name in a .zip. */
  name: string;
  parsed: ParsedImportFile;
  /** The file's first table is always kept; the others only when they are recognised. */
  first: boolean;
}
export interface IgnoredImportPart {
  name: string;
  reason: string;
}
export interface ImportParts {
  parts: ImportPart[];
  ignored: IgnoredImportPart[];
}

const NAME_MAX = 255;
// What the page sends back for the review (batch-preview's body limit is
// 64 MB): the text of all the tables of one upload together.
export const MAX_IMPORT_TEXT_BYTES = 48 * 1024 * 1024;
export const NOT_RECOGNISED = "Bladet känns inte igen som en importfil";

function extensionOf(name: string): string {
  return /\.[A-Za-z0-9]{1,5}$/.exec(name)?.[0] ?? "";
}
// Cut before the extension, so the type of file still shows.
export function limitedName(name: string): string {
  if (name.length <= NAME_MAX) return name;
  const extension = extensionOf(name);
  return `${name.slice(0, NAME_MAX - extension.length)}${extension}`;
}
export function sheetPartName(fileName: string, sheetName: string): string {
  const extension = extensionOf(fileName);
  const suffix = ` – ${sheetName}${extension}`;
  return `${fileName.slice(0, fileName.length - extension.length).slice(0, NAME_MAX - suffix.length)}${suffix}`;
}

export async function readImportParts(buf: Buffer, fileName: string): Promise<ImportParts> {
  const entries = isZip(buf) ? readZipDirectory(buf) : null;
  if (entries && !isOoxmlArchive(entries)) {
    // An OpenDocument sheet (.ods) is a zip too.
    if (entries.some((entry) => entry.name === "mimetype")) throw new UnreadableImportFileError();
    return readZipParts(buf, entries);
  }
  return readFileParts(buf, fileName, entries !== null);
}

// Asked of the tables that are kept. A workbook's sheets have no way to be
// taken in turns on the page, so the text says what to do with the file.
export function assertImportPartsFit(tables: { headers: string[]; rows: string[][] }[], maxBytes = MAX_IMPORT_TEXT_BYTES): void {
  if (tables.length > MAX_IMPORT_BATCH_FILES) {
    throw new ZipImportFileError(
      `Filen har ${tables.length} blad eller filer att läsa — högst ${MAX_IMPORT_BATCH_FILES} läses in på en gång. Dela upp den`
    );
  }
  let bytes = 0;
  for (const table of tables) {
    for (const row of [table.headers, ...table.rows]) for (const cell of row) bytes += Buffer.byteLength(cell) + 3;
    if (bytes > maxBytes) throw new ZipImportFileError("Filen innehåller för mycket för att läsas in på en gång — dela upp den och läs in delarna var för sig");
  }
}

const isZip = (buf: Buffer) => buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50;

async function readFileParts(buf: Buffer, fileName: string, workbook: boolean): Promise<ImportParts> {
  if (!workbook) return { parts: [{ name: limitedName(fileName), parsed: await parseImportFile(buf), first: true }], ignored: [] };

  const sheets = await readXlsxSheets(buf);
  // The template's own explanations. A sheet with nothing but headings is an
  // unused sheet of the template workbook.
  const readable = sheets.filter((sheet) => sheet.sheetName !== INSTRUCTIONS_SHEET);
  const filled = readable.filter((sheet) => sheet.records.length > 1);
  // Nothing filled in: the file is shown as the empty file it is.
  const chosen = filled.length > 0 ? filled : (readable.length > 0 ? readable : sheets).slice(0, 1);
  if (chosen.length === 0) throw new EmptyCsvError();
  if (chosen.length === 1) {
    return { parts: [{ name: limitedName(fileName), parsed: workbookTable(sheetTable(chosen[0]!, sheets.length)), first: true }], ignored: [] };
  }

  const parts: ImportPart[] = [];
  const ignored: IgnoredImportPart[] = [];
  chosen.forEach((sheet, index) => {
    const name = sheetPartName(fileName, sheet.sheetName);
    try {
      parts.push({ name, parsed: workbookTable(sheetTable(sheet, sheets.length)), first: index === 0 });
    } catch (err) {
      if (!(err instanceof ImportFileError)) throw err;
      ignored.push({ name, reason: err.message });
    }
  });
  return { parts, ignored };
}

const READABLE = /\.(xlsx|csv|txt)$/i;
// What operating systems put in a zip by themselves.
const SYSTEM_FILE = /(^|[\\/])(__MACOSX[\\/].*|\._[^\\/]*|\.DS_Store|Thumbs\.db|desktop\.ini)$/i;

async function readZipParts(buf: Buffer, entries: ZipDirectoryEntry[]): Promise<ImportParts> {
  const files = entries.filter((entry) => !entry.directory && !SYSTEM_FILE.test(entry.name));
  const ignored: IgnoredImportPart[] = [];
  const readable: ZipDirectoryEntry[] = [];
  for (const entry of files) {
    if (READABLE.test(entry.name)) readable.push(entry);
    else {
      const reason = /\.zip$/i.test(entry.name) ? "En zip-fil i zip-filen läses inte — packa upp den först" : "Bara .xlsx, .csv och .txt läses";
      ignored.push({ name: limitedName(entry.name), reason });
    }
  }
  if (readable.length === 0) throw new ZipImportFileError("Zip-filen innehåller ingen importfil (.xlsx, .csv eller .txt)");
  if (readable.length > MAX_IMPORT_BATCH_FILES) {
    throw new ZipImportFileError(`Zip-filen innehåller ${readable.length} filer — högst ${MAX_IMPORT_BATCH_FILES} läses in på en gång`);
  }
  if (unpackedBytesOf(readable) > MAX_XLSX_UNPACKED_BYTES) {
    throw new ZipImportFileError("Zip-filen är för stor uppackad — packa upp den och släpp filerna i omgångar");
  }

  // The file's own name; its folder too when two folders have the same.
  const own = (name: string) => name.split(/[\\/]/).pop()!;
  const twice = (name: string) => readable.filter((entry) => own(entry.name) === own(name)).length > 1;
  const parts: ImportPart[] = [];
  let unpacked = 0;
  for (const entry of readable) {
    const name = limitedName(twice(entry.name) ? entry.name : own(entry.name));
    const data = readZipEntry(buf, entry);
    if (data === null) {
      ignored.push({ name, reason: entry.encrypted ? "Filen är skyddad med lösenord" : "Filen gick inte att packa upp" });
      continue;
    }
    // Each workbook is a zip of its own: what they unpack to TOGETHER is
    // bounded, as for one workbook.
    unpacked += isZip(data) ? unpackedBytesOf(readZipDirectory(data) ?? []) : data.length;
    if (unpacked > MAX_XLSX_UNPACKED_BYTES) throw new XlsxTooLargeError();
    try {
      const directory = isZip(data) ? readZipDirectory(data) : null;
      const file = await readFileParts(data, name, directory !== null);
      parts.push(...file.parts);
      ignored.push(...file.ignored);
    } catch (err) {
      if (!(err instanceof ImportFileError)) throw err;
      ignored.push({ name, reason: err.message });
    }
  }
  if (parts.length === 0) throw new ZipImportFileError(`Ingen fil i zip-filen gick att läsa — ${ignored[0]!.name}: ${ignored[0]!.reason}`);
  // A file with nothing but headings (an export of an empty register) is
  // passed over like an empty sheet — unless there is nothing else.
  const filled = parts.filter((part) => part.parsed.rows.length > 0);
  return { parts: filled.length > 0 ? filled : parts.slice(0, 1), ignored };
}

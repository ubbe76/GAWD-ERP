// The Kontrollera step's rules, free of React: which files can be reviewed,
// what the review shows and in which order.
import type { ImportFieldConfig } from "./importFields";

export type ChangeKind = "created" | "changed" | "removed";

export interface FieldChange {
  field: string;
  label: string;
  /** As the export writes it; null = an empty cell. */
  before: string | null;
  after: string | null;
}

export interface RecordChange {
  kind: ChangeKind;
  /** What the record is identified by, in the export's columns: ["1001", "Huvudlager"]. */
  key: string[];
  fields: FieldChange[];
}

export interface ChangeSummary {
  created: number;
  changed: number;
  removed: number;
  unchanged: number;
}

export interface ReviewRow {
  rowNumber: number;
  action: "create" | "update" | "skip";
  errors: string[];
  warnings: string[];
  values: Record<string, unknown>;
  skipReason?: string;
  // Betaluppgifter: the row is saved only when its fingerprint is sent back.
  approval?: { fingerprint: string; replaces: boolean; fields: FieldChange[] };
}

export interface ApprovalRow {
  rowNumber: number;
  fingerprint: string;
  supplierNumber: string;
  name: string;
  fields: FieldChange[];
  warnings: string[];
}

// The rows that wait for a tick: suppliers without details today, and those
// whose details the file changes.
export function approvalGroups(rows: ReviewRow[]): { added: ApprovalRow[]; replaced: ApprovalRow[] } {
  const added: ApprovalRow[] = [];
  const replaced: ApprovalRow[] = [];
  for (const row of rows) {
    if (!row.approval) continue;
    (row.approval.replaces ? replaced : added).push({
      rowNumber: row.rowNumber,
      fingerprint: row.approval.fingerprint,
      supplierNumber: String(row.values["supplierNumber"] ?? ""),
      name: String(row.values["name"] ?? ""),
      fields: row.approval.fields,
      warnings: row.warnings,
    });
  }
  return { added, replaced };
}

// The ticks that still answer a row of the review: a new review of a changed
// file keeps the ones that show the same thing.
export function validApprovals(rows: ReviewRow[], approved: ReadonlySet<string>): Set<string> {
  return new Set(rows.flatMap((row) => (row.approval && approved.has(row.approval.fingerprint) ? [row.approval.fingerprint] : [])));
}

// Betaluppgifter: "2 av 12 godkända · 3 oförändrade". The review runs with
// every row approved, so its own counts would promise changes that are not
// saved without a tick.
export function approvalHeadline(rows: ReviewRow[], approved: ReadonlySet<string>, summary: ChangeSummary | null): string {
  const waiting = rows.filter((row) => row.approval);
  const ticked = waiting.filter((row) => approved.has(row.approval!.fingerprint)).length;
  const skipped = rows.filter((row) => row.action === "skip").length;
  return [
    `${n(ticked)} av ${n(waiting.length)} godkända`,
    (summary?.unchanged ?? 0) > 0 && plural(summary!.unchanged, "oförändrad", "oförändrade"),
    skipped > 0 && `${n(skipped)} hoppas över`,
  ]
    .filter((part): part is string => part !== false)
    .join(" · ");
}

// Nothing in the file is new, changed, removed, wrong or worth a warning.
export function changesNothing(rows: ReviewRow[], summary: ChangeSummary | null): boolean {
  if (summary === null || summary.created + summary.changed + summary.removed > 0) return false;
  return rows.every((row) => row.errors.length === 0 && row.warnings.length === 0 && !row.approval);
}
// So many of them are shown as one line.
export const QUIET_FILES_FROM = 3;

// The most files one review takes (importBatchPreviewSchema).
export const IMPORT_MAX_FILES = 60;

// …and the most text: all files go to the server together (the API's
// MAX_IMPORT_TEXT_BYTES, counted the same way).
export const IMPORT_MAX_TEXT_BYTES = 48 * 1024 * 1024;

export function textBytes(tables: { headers: string[]; rows: string[][] }[]): number {
  let bytes = 0;
  const count = (cell: string) => {
    bytes += cell.length + 3;
    // As UTF-8: å is two bytes, € three, an emoji four (two for each half).
    for (let i = 0; i < cell.length; i++) {
      const code = cell.charCodeAt(i);
      const half = code >= 0xd800 && code <= 0xdfff;
      if (code > 0x7f) bytes += code > 0x7ff && !half ? 2 : 1;
    }
  };
  for (const table of tables) {
    table.headers.forEach(count);
    for (const row of table.rows) row.forEach(count);
  }
  return bytes;
}

export interface DroppedFile {
  name: string;
  /** The upload it came from (a workbook's sheets and a .zip's files share one), and how many came from it. */
  source: string;
  parts: number;
  /** What the file was recognised as from its headings; null = not at all. */
  detected: string | null;
  /** The name its "Ladda ned filen med felen" was saved under. */
  errorFileName: string | null;
}

// A corrected file dropped on the page again takes the place of the one
// before it: the same name (and the same kind of file — the customers' and
// the suppliers' Övrigt.xlsx are two files), or the name the error file was
// saved under, also with the " (1)" a browser or a system adds to a second
// download.
export function correctsFile(added: Pick<DroppedFile, "name" | "detected">, before: DroppedFile): boolean {
  if (added.name === before.name) return added.detected === before.detected;
  return before.errorFileName !== null && added.name.replace(/ ?\(\d+\)(?=\.[^.]+$)/, "") === before.errorFileName;
}

// The same workbook or .zip dropped again stands for all of it: a sheet that
// is no longer there goes too.
export function replacesFile(added: Pick<DroppedFile, "name" | "source" | "parts" | "detected">, before: DroppedFile): boolean {
  return correctsFile(added, before) || (added.source === before.source && (added.parts > 1 || before.parts > 1));
}

export function changeKeyText(change: RecordChange): string {
  return change.key.filter((part) => part !== "").join(" · ");
}

// A header the file's mapping leaves out — named on the page, so a column
// that was expected to be read is noticed.
export function unreadColumns(headers: string[], mapping: Record<string, string | null>): string[] {
  return headers.filter((header) => (mapping[header] ?? null) === null);
}

// Why the file cannot be reviewed yet; null = it can. The mapping table is
// opened only then.
export function mappingProblem(mapping: Record<string, string | null>, fields: ImportFieldConfig[]): string | null {
  const mapped = Object.values(mapping).filter((field): field is string => field !== null);
  for (const field of fields) {
    if (field.required && !mapped.includes(field.field)) return `Välj vilken kolumn som är ${field.label}.`;
  }
  const seen = new Set<string>();
  for (const field of mapped) {
    if (seen.has(field)) {
      return `Två kolumner läses som ${fields.find((f) => f.field === field)?.label ?? field}. Välj en av dem.`;
    }
    seen.add(field);
  }
  return null;
}

export type ReviewFilter = "error" | "changed" | "created" | "removed" | "warning" | "skipped";

export const REVIEW_FILTER_LABELS: Record<ReviewFilter, string> = {
  error: "Fel",
  changed: "Ändras",
  created: "Nya",
  removed: "Tas bort",
  warning: "Varningar",
  skipped: "Hoppas över",
};

export const DONE_FILTER_LABELS: Record<ReviewFilter, string> = {
  ...REVIEW_FILTER_LABELS,
  changed: "Ändrade",
  removed: "Borttagna",
};

const FILTER_ORDER: ReviewFilter[] = ["error", "changed", "created", "removed", "warning", "skipped"];

// How many rows there are of each in the whole file: a big file's review
// lists only the first of them.
export interface ReviewRowCounts {
  error: number;
  warning: number;
  skipped: number;
}

export function reviewCounts(rows: ReviewRow[], summary: ChangeSummary | null, inFile?: ReviewRowCounts): Record<ReviewFilter, number> {
  const records = { changed: summary?.changed ?? 0, created: summary?.created ?? 0, removed: summary?.removed ?? 0 };
  if (inFile) return { ...records, ...inFile };
  return {
    error: rows.filter((row) => row.errors.length > 0).length,
    ...records,
    warning: rows.filter((row) => row.errors.length === 0 && row.warnings.length > 0).length,
    skipped: rows.filter((row) => row.action === "skip").length,
  };
}

// Only the filters with something in them, the errors first.
export function reviewFilters(counts: Record<ReviewFilter, number>): ReviewFilter[] {
  return FILTER_ORDER.filter((filter) => counts[filter] > 0);
}

const n = (value: number) => value.toLocaleString("sv-SE");
const plural = (value: number, one: string, many: string) => `${n(value)} ${value === 1 ? one : many}`;

export function rowCountText(rows: number): string {
  return plural(rows, "rad", "rader");
}

// "3 nya · 12 ändras · 480 oförändrade · 2 fel" — nothing that is zero, and
// "Inget ändras" when that is the whole answer.
export function reviewHeadline(counts: Record<ReviewFilter, number>, summary: ChangeSummary | null): string {
  const parts = [
    counts.created > 0 && plural(counts.created, "ny", "nya"),
    counts.changed > 0 && `${n(counts.changed)} ändras`,
    counts.removed > 0 && `${n(counts.removed)} tas bort`,
    (summary?.unchanged ?? 0) > 0 && plural(summary!.unchanged, "oförändrad", "oförändrade"),
    counts.skipped > 0 && `${n(counts.skipped)} hoppas över`,
    counts.error > 0 && `${n(counts.error)} fel`,
    counts.warning > 0 && plural(counts.warning, "varning", "varningar"),
  ].filter((part): part is string => part !== false);
  const changes = counts.created + counts.changed + counts.removed + counts.error;
  if (summary && changes === 0) parts.unshift("Inget ändras");
  return parts.join(" · ");
}

// The same once it is done: Resultat and the log.
export function resultHeadline(summary: ChangeSummary, skipped: number): string {
  const parts = [
    summary.created > 0 && plural(summary.created, "ny", "nya"),
    summary.changed > 0 && plural(summary.changed, "ändrad", "ändrade"),
    summary.removed > 0 && plural(summary.removed, "borttagen", "borttagna"),
    summary.unchanged > 0 && plural(summary.unchanged, "oförändrad", "oförändrade"),
    skipped > 0 && plural(skipped, "överhoppad", "överhoppade"),
  ].filter((part): part is string => part !== false);
  if (summary.created + summary.changed + summary.removed === 0) parts.unshift("Inget ändrades");
  return parts.join(" · ");
}

export const EMPTY_VALUE = "tomt";

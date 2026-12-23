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

export function reviewCounts(rows: ReviewRow[], summary: ChangeSummary | null): Record<ReviewFilter, number> {
  return {
    error: rows.filter((row) => row.errors.length > 0).length,
    changed: summary?.changed ?? 0,
    created: summary?.created ?? 0,
    removed: summary?.removed ?? 0,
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

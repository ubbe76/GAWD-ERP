// A file of more rows than one round takes is run in several: the same
// planner and the same writes, a part of the rows at a time. Which rows must
// stay together follows from what the file is about (IMPORT_CHANGE_KEYS'
// scope): the planners read an article's structure, a pair's price steps or
// an employee's stations as a WHOLE set, so rows about the same record are
// always in one part. Pure.
import { IMPORT_CHANGES_MAX, type ImportChange, type ImportChangeSummary, type ImportEntity } from "@navet/shared";
import { IMPORT_CHANGE_KEYS, type ImportRecordDiff } from "./import-changes.js";
import type { ImportPlanInput } from "./plan-input.js";

// What the importers are built and measured for: one transaction, one plan.
export const IMPORT_ROUND_ROWS = 10_000;

// Rows the importers could take for the same record (case, spaces) belong
// together too — a row too many beside another does no harm.
const loose = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");

export function splitImportInput(entity: ImportEntity, input: ImportPlanInput, maxRows: number = IMPORT_ROUND_ROWS): ImportPlanInput[] {
  if (input.rows.length <= maxRows) return [input];
  const columns = Object.values(input.mapping);
  // A scope field the file does not map is refused by the planner — in the
  // first part.
  const indexes = IMPORT_CHANGE_KEYS[entity].scope.map((field) => columns.indexOf(field)).filter((index) => index >= 0);

  const groups = new Map<string, number[]>();
  input.rows.forEach((row, index) => {
    const parts = indexes.map((column) => loose(row[column] ?? ""));
    // A row that says nothing about what it is about belongs to no other.
    const key = parts.every((part) => part === "") ? `\u0001${index}` : parts.join("\u0000");
    const group = groups.get(key);
    if (group) group.push(index);
    else groups.set(key, [index]);
  });

  const parts: number[][] = [];
  let current: number[] = [];
  for (const group of groups.values()) {
    if (current.length > 0 && current.length + group.length > maxRows) {
      parts.push(current);
      current = [];
    }
    for (const index of group) current.push(index);
  }
  if (current.length > 0) parts.push(current);

  return parts.map((indexesOfPart) => {
    // The file's own order: a structure's rows are in the order they stand.
    indexesOfPart.sort((a, b) => a - b);
    return {
      ...input,
      rows: indexesOfPart.map((index) => input.rows[index]!),
      rowNumbers: indexesOfPart.map((index) => index + 2),
    };
  });
}

export function mergeCodes(lists: readonly Record<string, string[]>[]): Record<string, string[]> {
  if (lists.length === 1) return lists[0]!;
  const merged = new Map<string, Set<string>>();
  for (const list of lists) {
    for (const [register, codes] of Object.entries(list)) {
      const set = merged.get(register) ?? new Set<string>();
      for (const code of codes) set.add(code);
      merged.set(register, set);
    }
  }
  return Object.fromEntries([...merged].map(([register, codes]) => [register, [...codes]]));
}

export function mergeSummaries<T extends object>(summaries: readonly T[]): T {
  const total: Record<string, number> = {};
  for (const summary of summaries) {
    for (const [key, value] of Object.entries(summary) as [string, number][]) total[key] = (total[key] ?? 0) + value;
  }
  return total as T;
}

const KIND_ORDER: Record<ImportChange["kind"], number> = { changed: 0, removed: 1, created: 2 };

// As one run's (diffImportRecords): the changed ones first, at most `max`.
export function mergeDiffs(diffs: readonly ImportRecordDiff[], max: number = IMPORT_CHANGES_MAX): ImportRecordDiff {
  if (diffs.length === 1) return diffs[0]!;
  return {
    changes: diffs
      .flatMap((diff) => diff.changes)
      .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind])
      .slice(0, max),
    changeSummary: mergeSummaries<ImportChangeSummary>(diffs.map((diff) => diff.changeSummary)),
  };
}

// What a planner gets: the commit input, and — for a part of a file that is
// run in rounds (import-rounds.ts) — which of the file's rows it holds. A
// leaf: every planner reads it.
import type { ImportCommitInput } from "@navet/shared";

export type ImportPlanInput = ImportCommitInput & {
  /** The row numbers in the whole file, one per row; without it the rows are the whole file. */
  rowNumbers?: readonly number[];
};

// The heading row is row 1, the first data row 2.
export function rowNumberOf(input: Pick<ImportPlanInput, "rowNumbers">, index: number): number {
  return input.rowNumbers?.[index] ?? index + 2;
}

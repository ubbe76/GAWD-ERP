import { roundWeight } from "./weight";

// Räkna ut ur strukturen (Allmänt, Vikt & mått): the parts GET
// /articles/:id/structure-weight returned, laid out as the dialog's lines,
// and the sum of the ones the user keeps. The API decides what each part
// weighs and why; the choice of parts and the sum live here only.

export type StructureWeightSource = "quantity" | "own" | "form" | "structure";

export interface StructureWeightRow {
  bomRowId: string;
  articleId: string;
  articleNumber: string;
  name: string;
  quantity: number;
  unitCode: string;
  baseQuantity: number;
  source: StructureWeightSource | null;
  weight: number | null;
  children: StructureWeightRow[];
}

export interface StructureWeightView {
  unitCode: string;
  rows: StructureWeightRow[];
}

export interface StructureWeightLine {
  // The row's place in the structure: the same subassembly on two rows
  // brings its parts twice, and each is ticked on its own.
  id: string;
  depth: number;
  row: StructureWeightRow;
  // The part it belongs to (null on the article's own rows) — the phone's
  // cards show no indent.
  parentNumber: string | null;
  // Quantity and weight for ONE of the article, all levels multiplied in, so
  // the lines add up to the sum. null weight = none (yet).
  quantity: number;
  weight: number | null;
  included: boolean;
  // Follows an unticked part above it — the box cannot be ticked alone.
  locked: boolean;
  // Ticked, but nothing says what it weighs: no weight at all, or every part
  // of its own structure is unticked (the plate left out of a part that has
  // no Vikt (kg) of its own).
  missing: boolean;
}

export interface StructureWeightResult {
  lines: StructureWeightLine[];
  // kg as Vikt (kg) stores it; null when no ticked part has a weight.
  weight: number | null;
  // The missing lines' articles, each once, in the list's order.
  missing: StructureWeightRow[];
}

export function structureWeightResult(rows: readonly StructureWeightRow[], excluded: ReadonlySet<string>): StructureWeightResult {
  const lines: StructureWeightLine[] = [];
  const missing = new Map<string, StructureWeightRow>();

  // null = nothing in there weighed; unrounded so light parts add up.
  function walk(
    parts: readonly StructureWeightRow[],
    parent: { id: string; number: string } | null,
    depth: number,
    times: number,
    parentIncluded: boolean
  ): number | null {
    let sum: number | null = null;
    for (const row of parts) {
      const id = parent ? `${parent.id}/${row.bomRowId}` : row.bomRowId;
      const included = parentIncluded && !excluded.has(id);
      const line: StructureWeightLine = {
        id,
        depth,
        row,
        parentNumber: parent?.number ?? null,
        quantity: row.quantity * times,
        weight: row.weight === null ? null : row.weight * times,
        included,
        locked: !parentIncluded,
        missing: included && (row.source === null || (row.source === "structure" && row.children.every((c) => excluded.has(`${id}/${c.bomRowId}`)))),
      };
      lines.push(line);
      if (line.missing && !missing.has(row.articleId)) missing.set(row.articleId, row);
      if (row.source === "structure") {
        line.weight = walk(row.children, { id, number: row.articleNumber }, depth + 1, times * row.baseQuantity, included);
      }
      if (included && line.weight !== null) sum = (sum ?? 0) + line.weight;
    }
    return sum;
  }

  const sum = walk(rows, null, 0, 1, true);
  return { lines, weight: sum === null ? null : roundWeight(sum), missing: [...missing.values()] };
}

// Where a computed weight comes from, under the figure. Nothing for the
// part's own Vikt (kg) and for a quantity that already is a weight.
export const STRUCTURE_WEIGHT_SOURCE_TEXT: Partial<Record<StructureWeightSource, string>> = {
  form: "ur material och form",
  structure: "ur sin struktur",
};

export function missingWeightText(count: number): string {
  return count === 1 ? "1 del saknar vikt och är inte med i summan:" : `${count} delar saknar vikt och är inte med i summan:`;
}

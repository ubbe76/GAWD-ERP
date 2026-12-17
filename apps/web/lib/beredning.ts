import { roundToDecimals } from "./format";
import type { OperationTimeUnit } from "./runTime";
import { ARTICLE_TYPE_LABELS, type ArticleDrawing, type ArticleType, type BomTreeNode, type CostCalculation, type StockBalance } from "./types";

// Beredning i två tabeller (2026-12-17, användarens val): the pure parts of
// the tab — the Operationer table's Summa row and the facts over the tables.

export interface OperationTimeSource {
  setupTime: string;
  runTimePerUnit: string;
  timeUnit: OperationTimeUnit;
  costingOnly: boolean;
  workCenterType: string;
}

export interface OperationTimeSum {
  label: string;
  setupMinutes: number;
  runMinutes: number;
  // Seconds when every summed operation is shown in seconds, otherwise
  // minutes — st/h are rates and do not add up.
  runUnit: OperationTimeUnit;
}

// The time one order of the article is planned with. A lego operation is
// bought (its times are stored as 0 and its row shows prices) and a Kalkyl
// operation never reaches a manufacturing order, so neither is added; the
// label says when a Kalkyl operation was left out. null = nothing to add.
export function operationTimeSum(ops: readonly OperationTimeSource[]): OperationTimeSum | null {
  const summed = ops.filter((op) => op.workCenterType !== "subcontract" && !op.costingOnly);
  if (summed.length === 0) return null;
  return {
    label: ops.some((op) => op.costingOnly) ? "Summa utan Kalkyl" : "Summa",
    setupMinutes: roundToDecimals(
      summed.reduce((sum, op) => sum + Number(op.setupTime), 0),
      2
    ),
    runMinutes: roundToDecimals(
      summed.reduce((sum, op) => sum + Number(op.runTimePerUnit), 0),
      8
    ),
    runUnit: summed.every((op) => op.timeUnit === "seconds_per_unit") ? "seconds_per_unit" : "minutes_per_unit",
  };
}

// Saldo in the facts: the usable stock — spärrade lagerplatser left out, as
// every reader that means usable stock (onHandByArticle). unitCode null =
// the article has no balance rows at all.
export function usableOnHand(balances: readonly StockBalance[]): { quantity: number; unitCode: string | null } {
  const usable = balances.filter((b) => !b.locationBlocked);
  return {
    quantity: roundToDecimals(
      usable.reduce((sum, b) => sum + Number(b.quantityOnHand), 0),
      4
    ),
    unitCode: balances[0]?.unitCode ?? null,
  };
}

// Ritning in the facts: each drawing with its active revision.
export function activeDrawingsText(drawings: readonly ArticleDrawing[]): string | null {
  if (drawings.length === 0) return null;
  return drawings
    .map((d) => {
      const active = d.revisions.find((r) => r.isActive);
      return active ? `${d.drawingNumber} rev ${active.revision}` : `${d.drawingNumber} (ingen aktiv revision)`;
    })
    .join(", ");
}

// Förkalkyl in the facts: the latest saved pre-calculation — the list
// arrives newest first, like the Kalkyl tab's Marginal reads it.
export function latestPreCalculation(calculations: readonly CostCalculation[]): CostCalculation | null {
  return calculations.find((c) => c.type === "pre" && Number(c.quantity) > 0) ?? null;
}

// Artikelträdet (2026-12-17, användarens val A — "urskilja köpta kontra
// tillverkade"): the types the line under the tree explains, only those in
// the tree, in the order Tillverkad, Köpt, Tjänst.
export function articleTypesInTree(tree: BomTreeNode): ArticleType[] {
  const present = new Set<ArticleType>();
  const walk = (node: BomTreeNode) => {
    present.add(node.type);
    node.children.forEach(walk);
  };
  walk(tree);
  return (Object.keys(ARTICLE_TYPE_LABELS) as ArticleType[]).filter((type) => present.has(type));
}

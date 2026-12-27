// Strukturorder: the list POST /manufacturing-orders/:id/structure-orders/
// preview answers with, the user's choices in it and what is sent back. The
// server works out every row; this file words them and builds the payload
// from what was SHOWN. Mirrors the API's planning/service/structure-orders.ts.
import { formatQuantity } from "./format";
import { MANUFACTURING_ORDER_STATUS_PILL, type ManufacturingOrderStatus } from "./types";

export interface StructureOrderRow {
  key: string;
  parentKey: string | null;
  level: number;
  articleId: string;
  articleNumber: string;
  articleName: string;
  unitCode: string | null;
  quantity: number;
  dueDate: string | null;
  late: boolean;
  needDate: string | null;
  onHand: number;
  // TOs that already cover the need without belonging to the order.
  coveredBy: string[];
  // A TO made for this order already: nothing to choose.
  existing: { id: string; orderNumber: string; status: ManufacturingOrderStatus } | null;
  skipped: boolean;
  underSkipped: boolean;
}

export interface StructureOrdersAnswer {
  manufacturingOrderId: string;
  orderNumber: string;
  count: number;
  rows: StructureOrderRow[];
  notes: string[];
}

export interface CreateStructureOrdersResult {
  manufacturingOrders: { id: string; orderNumber: string; articleNumber: string; quantity: number; level: number }[];
  warnings: string[];
}

// What the user changed, per row: left out, and the quantity as typed.
export interface StructureEdit {
  skip?: boolean;
  quantity?: string;
}
export type StructureEdits = Readonly<Record<string, StructureEdit>>;

// The typed quantity: null while the field says nothing that can be made.
export function typedQuantity(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0.0001 && n <= 9999999999 ? n : null;
}

// The choices sent. A quantity that cannot be read is left out — the button
// waits for it (structureProblem), the rest of the list still answers.
export function structureChoices(edits: StructureEdits): { key: string; skip?: boolean; quantity?: number }[] {
  return Object.entries(edits).flatMap(([key, e]) => {
    const quantity = e.quantity === undefined ? null : typedQuantity(e.quantity);
    if (!e.skip && quantity === null) return [];
    return [{ key, ...(e.skip ? { skip: true } : {}), ...(quantity !== null ? { quantity } : {}) }];
  });
}

// Shown at once, before the server has answered: a row left out, or under one.
export function rowLeftOut(row: Pick<StructureOrderRow, "key" | "parentKey">, rows: readonly Pick<StructureOrderRow, "key" | "parentKey">[], edits: StructureEdits): "own" | "above" | null {
  const parents = new Map(rows.map((r) => [r.key, r.parentKey]));
  for (let at = row.parentKey; at !== null; at = parents.get(at) ?? null) {
    if (edits[at]?.skip) return "above";
  }
  return edits[row.key]?.skip ? "own" : null;
}

// A quantity that cannot be made, on a row that would be: the create waits.
export function hasUnreadableQuantity(rows: readonly StructureOrderRow[], edits: StructureEdits): boolean {
  return rows.some((r) => {
    const text = edits[r.key]?.quantity;
    return r.existing === null && text !== undefined && typedQuantity(text) === null && rowLeftOut(r, rows, edits) === null;
  });
}

export function structureOrdersPayload(answer: Pick<StructureOrdersAnswer, "rows">, edits: StructureEdits) {
  return {
    choices: structureChoices(edits),
    expected: answer.rows.filter((r) => r.existing === null && !r.skipped && !r.underSkipped).map((r) => ({ key: r.key, quantity: r.quantity })),
  };
}

export const structureButtonLabel = (count: number) =>
  count === 1 ? "Skapa 1 tillverkningsorder" : `Skapa ${count} tillverkningsordrar`;

const withUnit = (quantity: number, unitCode: string | null) => (unitCode ? `${formatQuantity(quantity)} ${unitCode}` : formatQuantity(quantity));

export const structureQuantityText = (row: Pick<StructureOrderRow, "quantity" | "unitCode">) => withUnit(row.quantity, row.unitCode);

export const structureStockText = (row: Pick<StructureOrderRow, "onHand" | "unitCode">) =>
  row.onHand > 0 ? `${withUnit(row.onHand, row.unitCode)} i lager` : "Inget i lager";

export const structureExistingText = (status: ManufacturingOrderStatus) => MANUFACTURING_ORDER_STATUS_PILL[status].label;

// Avrundning on the article: the typed quantity is not the one made.
export function roundedText(row: StructureOrderRow, edits: StructureEdits): string | null {
  const text = edits[row.key]?.quantity;
  const typed = text === undefined ? null : typedQuantity(text);
  return typed !== null && typed !== row.quantity ? `Avrundas till ${withUnit(row.quantity, row.unitCode)}` : null;
}

// Nothing to make: why.
export function structureEmptyText(answer: Pick<StructureOrdersAnswer, "rows">): string | null {
  if (answer.rows.length === 0) return "Strukturen har inga tillverkade artiklar att skapa ordrar för.";
  if (answer.rows.every((r) => r.existing !== null)) return "Alla tillverkade artiklar i strukturen har redan en tillverkningsorder.";
  return null;
}

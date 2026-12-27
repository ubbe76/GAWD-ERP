// Strukturorder: a TO for every manufactured article in a TO's structure,
// all levels down — also the lagerstyrda ones, and whatever is in stock or
// on order (the user's choice 2026-12-27). Order på det som saknas
// (missing-components.ts) is the other choice: only what is short.
//
// Pure: the planning service loads the TO (and the TOs already made for it)
// with what their material still needs, the reachable articles, the BOM
// edges, the lead-time rules and the holidays.
//
// - A row's quantity is the exact need, rounded with the article's
//   Avrundning and nothing else: Orderkvantitet is a batch size for stock,
//   and this order is made for its parent. Stock is shown, never taken.
// - Made already: a TO that belongs to the parent (parent_order_id) is a row
//   of its own, its quantity is off the need, and the walk goes on through
//   its own material. So the list can be opened again and only offers what
//   is still without an order.
// - One TO per parent: an article under two parents is two TOs, each
//   belonging to its own.
// - Dates as in planMissingComponents: the working day before the parent
//   starts, never before today + lead time (`late`).
// - The user may leave a row out — what is under it goes with it — or change
//   its quantity; the rows under it follow, unless they were changed too.
import { round4, roundUpToMultiple } from "@navet/shared";
import { subtractWorkingDays } from "../../system/service/delivery-days.js";
import { suggestDueDate } from "./due-date-suggestion.js";
import { cannotMake, MISSING_MAX_DEPTH, type MissingArticle } from "./missing-components.js";
import { explodeFromIndex, type BomEdge } from "./requirements-calc.js";

export type StructureArticle = MissingArticle & { onHand: number };

// What an existing TO's material still needs of one article.
export interface StructureNeed {
  articleId: string;
  needDate: string | null;
  quantity: number;
  // TOs that already cover it without belonging to the parent (the pegging).
  coveredBy: string[];
}

// The TO itself, or one already made for it.
export interface StructureOrder {
  id: string;
  orderNumber: string;
  status: string;
  articleId: string;
  quantity: number;
  dueDate: string | null;
  // Its open material; empty for one that is done.
  needs: StructureNeed[];
  children: StructureOrder[];
}

export interface StructureChoice {
  key: string;
  skip?: boolean;
  quantity?: number;
}

export interface StructureOrderRow {
  // The way down to the row: article ids, or `mo:<id>` for a TO that exists.
  key: string;
  parentKey: string | null; // null = material of the TO itself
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
  coveredBy: string[];
  // Set on a TO that already exists: nothing to choose.
  existing: { id: string; orderNumber: string; status: string } | null;
  // The user's choice, and whether a row above was left out.
  skipped: boolean;
  underSkipped: boolean;
}

export interface StructureOrdersPlan {
  rows: StructureOrderRow[];
  notes: string[];
}

export interface StructureOrdersInput {
  order: StructureOrder;
  today: string;
  offDays: ReadonlySet<string>;
  articles: ReadonlyMap<string, StructureArticle>;
  bomIndex: Map<string, BomEdge[]>;
  phantomIds: Set<string>;
  leadDaysFor: (articleId: string, quantity: number) => number;
  choices?: readonly StructureChoice[];
  maxDepth?: number;
}

export const structureRowIncluded = (row: StructureOrderRow) => row.existing === null && !row.skipped && !row.underSkipped;

export function planStructureOrders(input: StructureOrdersInput): StructureOrdersPlan {
  const maxDepth = input.maxDepth ?? MISSING_MAX_DEPTH;
  const choices = new Map((input.choices ?? []).map((c) => [c.key, c]));
  const rows: StructureOrderRow[] = [];
  const notes: string[] = [];
  const note = (text: string) => {
    if (!notes.includes(text)) notes.push(text);
  };
  const numberOf = (id: string) => input.articles.get(id)?.articleNumber ?? id;
  const byNumber = (a: StructureArticle, b: StructureArticle) => a.articleNumber.localeCompare(b.articleNumber, "sv", { numeric: true });

  interface Parent {
    key: string | null;
    level: number; // of the rows under it
    path: string[]; // the articles from the top down to the parent
    skipped: boolean;
  }

  // One new TO for `quantity` of the article, and everything under it.
  function add(article: StructureArticle, quantity: number, needDate: string | null, coveredBy: string[], parent: Parent) {
    const refused = cannotMake(article, input.bomIndex);
    if (refused) {
      if (!parent.skipped) note(refused);
      return;
    }
    if (parent.path.includes(article.articleId)) {
      note(`${article.articleNumber} ingår i sin egen struktur (${parent.path.map(numberOf).join(" → ")}) — hoppas över`);
      return;
    }
    if (parent.level > maxDepth) {
      note(`Strukturen är djupare än ${maxDepth} nivåer — nivåerna under ${numberOf(parent.path[parent.path.length - 1]!)} visas inte`);
      return;
    }
    const key = parent.key === null ? article.articleId : `${parent.key}/${article.articleId}`;
    const choice = choices.get(key);
    const own = round4(roundUpToMultiple(choice?.quantity ?? quantity, article.rounding));
    const leadDays = Math.max(0, input.leadDaysFor(article.articleId, own));
    let dueDate: string | null = null;
    let late = false;
    if (needDate !== null) {
      ({ dueDate, late } = suggestDueDate(
        { date: needDate, source: "shortage", documentType: null, documentId: null, documentNumber: null },
        { today: input.today, offDays: input.offDays, leadDays }
      ));
    }
    const skipped = choice?.skip === true;
    rows.push({
      key,
      parentKey: parent.key,
      level: parent.level,
      articleId: article.articleId,
      articleNumber: article.articleNumber,
      articleName: article.name,
      unitCode: article.unitCode,
      quantity: own,
      dueDate,
      late,
      needDate,
      onHand: article.onHand,
      coveredBy,
      existing: null,
      skipped,
      underSkipped: parent.skipped,
    });
    const start = dueDate === null ? null : subtractWorkingDays(dueDate, leadDays, input.offDays);
    const next: Parent = { key, level: parent.level + 1, path: [...parent.path, article.articleId], skipped: skipped || parent.skipped };
    const parts = [...explodeFromIndex(input.bomIndex, input.phantomIds, article.articleId, own)]
      .flatMap(([id, d]) => (d > 0 && input.articles.has(id) ? [{ article: input.articles.get(id)!, quantity: round4(d) }] : []))
      .filter((p) => p.article.type === "manufactured")
      .sort((a, b) => byNumber(a.article, b.article));
    for (const part of parts) add(part.article, part.quantity, start, [], next);
  }

  // The material of a TO that exists: the TOs already made for it, then what
  // is left without one.
  function walk(order: StructureOrder, parent: Parent) {
    const needs = new Map(order.needs.map((n) => [n.articleId, n]));
    const articles = [...new Set([...needs.keys(), ...order.children.map((c) => c.articleId)])]
      .flatMap((id) => (input.articles.has(id) ? [input.articles.get(id)!] : []))
      .filter((a) => a.type === "manufactured")
      .sort(byNumber);
    for (const article of articles) {
      const need = needs.get(article.articleId);
      for (const child of order.children.filter((c) => c.articleId === article.articleId)) {
        const key = `mo:${child.id}`;
        rows.push({
          key,
          parentKey: parent.key,
          level: parent.level,
          articleId: article.articleId,
          articleNumber: article.articleNumber,
          articleName: article.name,
          unitCode: article.unitCode,
          quantity: child.quantity,
          dueDate: child.dueDate,
          late: false,
          needDate: need?.needDate ?? null,
          onHand: article.onHand,
          coveredBy: [],
          existing: { id: child.id, orderNumber: child.orderNumber, status: child.status },
          skipped: false,
          underSkipped: false,
        });
        if (parent.level < maxDepth) walk(child, { key, level: parent.level + 1, path: [...parent.path, article.articleId], skipped: false });
      }
      if (need && need.quantity > 0) add(article, need.quantity, need.needDate, need.coveredBy, parent);
    }
  }

  walk(input.order, { key: null, level: 1, path: [input.order.articleId], skipped: false });
  if (rows.some((r) => structureRowIncluded(r) && r.needDate === null)) {
    note("Behovet saknar datum — de nya tillverkningsordrarna får inget färdigdatum");
  }
  return { rows, notes };
}

// What an order still needs a TO for: at most the material not yet used, and
// at most what no TO has been made for. A TO that is finished has put its
// quantity in stock, so it still counts — otherwise it would be offered again
// the day it is reported.
export function needWithoutOrder(material: { planned: number; consumed: number }, made: readonly { quantity: number }[]): number {
  const rest = Math.max(material.planned - material.consumed, 0);
  const withoutOrder = Math.max(material.planned - made.reduce((sum, m) => sum + m.quantity, 0), 0);
  return round4(Math.min(rest, withoutOrder));
}

// The rows the client confirmed against the ones computed under the lock.
export function sameStructureOrders(rows: readonly StructureOrderRow[], expected: readonly { key: string; quantity: number }[]): boolean {
  const included = rows.filter(structureRowIncluded);
  const quantities = new Map(expected.map((e) => [e.key, round4(e.quantity)]));
  return included.length === expected.length && included.every((r) => quantities.get(r.key) === r.quantity);
}

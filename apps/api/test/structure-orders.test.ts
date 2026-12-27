import { describe, expect, it } from "vitest";
import { buildBomIndex } from "../src/modules/planning/service/requirements-calc.js";
import {
  needWithoutOrder,
  planStructureOrders,
  sameStructureOrders,
  structureRowIncluded,
  type StructureArticle,
  type StructureOrder,
  type StructureOrdersInput,
} from "../src/modules/planning/service/structure-orders.js";

// Strukturorder — the pure rules: every manufactured article gets its TO,
// lagerstyrd and in stock or not; what is made already; the user's choices.
// "Today" is Monday 2030-03-04, no holidays, one working day per TO.
const TODAY = "2030-03-04";

function article(id: string, over: Partial<StructureArticle> = {}): StructureArticle {
  return {
    articleId: id,
    articleNumber: id.toUpperCase(),
    name: `Artikel ${id}`,
    type: "manufactured",
    unitCode: "st",
    orderQuantity: null,
    rounding: null,
    closingBalance: 0,
    active: true,
    stockControlled: false,
    configuratorMode: null,
    hasRouting: true,
    onHand: 0,
    ...over,
  };
}
const edge = (parentArticleId: string, componentArticleId: string, quantity = 1) => ({ parentArticleId, componentArticleId, quantity });
const need = (articleId: string, quantity: number, over: Partial<StructureOrder["needs"][number]> = {}) => ({ articleId, needDate: "2030-03-22", quantity, coveredBy: [], ...over });
const order = (id: string, articleId: string, over: Partial<StructureOrder> = {}): StructureOrder => ({
  id, orderNumber: id.toUpperCase(), status: "released", articleId, quantity: 2, dueDate: "2030-03-29", needs: [], children: [], ...over,
});

// p is made of 2 h and 1 r (bought); h of 3 s and 1 r; s of 1 r.
function input(over: Partial<StructureOrdersInput> & { list?: StructureArticle[]; edges?: ReturnType<typeof edge>[] } = {}): StructureOrdersInput {
  const { list, edges, ...rest } = over;
  return {
    order: order("to", "p", { needs: [need("h", 4), need("r", 2)] }),
    today: TODAY,
    offDays: new Set(),
    articles: new Map((list ?? [article("p"), article("h"), article("s"), article("r", { type: "purchased" })]).map((a) => [a.articleId, a])),
    bomIndex: buildBomIndex(edges ?? [edge("p", "h", 2), edge("p", "r"), edge("h", "s", 3), edge("h", "r"), edge("s", "r")]),
    phantomIds: new Set(),
    leadDaysFor: () => 1,
    ...rest,
  };
}
const slim = (r: ReturnType<typeof planStructureOrders>["rows"][number]) => [r.key, r.parentKey, r.level, r.quantity, r.dueDate, r.needDate];

describe("planStructureOrders", () => {
  it("every manufactured article on every level, with the whole need whatever is in stock", () => {
    const list = [article("p"), article("h", { stockControlled: true, onHand: 100 }), article("s", { onHand: 7, closingBalance: 7 }), article("r", { type: "purchased" })];
    const { rows, notes } = planStructureOrders(input({ list }));
    expect(rows.map(slim)).toEqual([
      ["h", null, 1, 4, "2030-03-21", "2030-03-22"],
      ["h/s", "h", 2, 12, "2030-03-19", "2030-03-20"],
    ]);
    expect(rows.map((r) => [r.onHand, r.existing, structureRowIncluded(r)])).toEqual([[100, null, true], [7, null, true]]);
    expect(notes).toEqual([]);
  });

  it("rounds with Avrundning but never up to Orderkvantitet", () => {
    const list = [article("p"), article("h", { orderQuantity: 50, rounding: 3 }), article("s", { orderQuantity: 100 }), article("r", { type: "purchased" })];
    expect(planStructureOrders(input({ list })).rows.map((r) => r.quantity)).toEqual([6, 18]);
  });

  it("the same article under two parents is two orders", () => {
    const { rows } = planStructureOrders(
      input({
        order: order("to", "p", { needs: [need("h", 1), need("k", 1)] }),
        list: [article("p"), article("h"), article("k"), article("s")],
        edges: [edge("h", "s", 3), edge("k", "s", 5)],
      })
    );
    expect(rows.map((r) => [r.key, r.quantity])).toEqual([["h", 1], ["h/s", 3], ["k", 1], ["k/s", 5]]);
  });

  it("a phantom is dissolved into its parts", () => {
    const { rows } = planStructureOrders(input({ phantomIds: new Set(["f"]), list: [article("p"), article("h"), article("f"), article("s")], edges: [edge("h", "f", 2), edge("f", "s", 2)] }));
    expect(rows.map((r) => [r.key, r.quantity])).toEqual([["h", 4], ["h/s", 16]]);
  });

  it("a row left out takes the rows under it along, and they stay in the list", () => {
    const { rows } = planStructureOrders(input({ choices: [{ key: "h", skip: true }] }));
    expect(rows.map((r) => [r.key, r.skipped, r.underSkipped, structureRowIncluded(r)])).toEqual([
      ["h", true, false, false],
      ["h/s", false, true, false],
    ]);
  });

  it("another quantity carries down; one written further down stands", () => {
    const quantities = (choices: StructureOrdersInput["choices"]) => planStructureOrders(input({ choices })).rows.map((r) => r.quantity);
    expect(quantities([{ key: "h", quantity: 10 }])).toEqual([10, 30]);
    expect(quantities([{ key: "h", quantity: 10 }, { key: "h/s", quantity: 5 }])).toEqual([10, 5]);
  });

  it("an order made already is a row of its own, and only the rest is offered — also under it", () => {
    const child = order("to-h", "h", { quantity: 3, needs: [need("s", 9, { needDate: "2030-03-18" })] });
    const { rows } = planStructureOrders(input({ order: order("to", "p", { needs: [need("h", 1, { coveredBy: ["TO-900"] })], children: [child] }) }));
    expect(rows.map((r) => [r.key, r.parentKey, r.level, r.quantity, r.existing?.orderNumber ?? null, r.coveredBy])).toEqual([
      ["mo:to-h", null, 1, 3, "TO-H", []],
      ["mo:to-h/s", "mo:to-h", 2, 9, null, []],
      ["h", null, 1, 1, null, ["TO-900"]],
      ["h/s", "h", 2, 3, null, []],
    ]);
    expect(rows.filter(structureRowIncluded).map((r) => r.key)).toEqual(["mo:to-h/s", "h", "h/s"]);
  });

  it("everything made: nothing to include, also when the material is used up", () => {
    const { rows } = planStructureOrders(input({ order: order("to", "p", { needs: [need("h", 0)], children: [order("to-h", "h", { status: "closed", quantity: 4 })] }) }));
    expect(rows.map((r) => [r.key, structureRowIncluded(r)])).toEqual([["mo:to-h", false]]);
  });

  it("notes instead of a TO the create would refuse, and nothing under it", () => {
    const { rows, notes } = planStructureOrders(
      input({
        order: order("to", "p", { needs: [need("h", 1), need("i", 1), need("t", 1), need("u", 1)] }),
        list: [article("p"), article("h", { configuratorMode: "variants" }), article("i", { active: false }), article("t", { configuratorMode: "to_order" }), article("u", { hasRouting: false }), article("s")],
        edges: [edge("h", "s"), edge("i", "s"), edge("t", "s")],
      })
    );
    expect(rows).toEqual([]);
    expect(notes).toEqual([
      "H är en variantmall — välj en variant",
      "I är inaktiv — ingen tillverkningsorder",
      "T är en beställningsvara — skapas från kundorderraden",
      "U saknar beredning — ingen tillverkningsorder utan struktur och rutt",
    ]);
  });

  it("a late start, an undated need, a ring and the depth limit", () => {
    const late = planStructureOrders(input({ order: order("to", "p", { needs: [need("h", 1, { needDate: "2030-03-05" })] }) })).rows;
    expect(late.map((r) => [r.dueDate, r.late])).toEqual([["2030-03-05", true], ["2030-03-05", true]]);

    const undated = planStructureOrders(input({ order: order("to", "p", { needs: [need("h", 1, { needDate: null })] }) }));
    expect(undated.rows.map((r) => [r.dueDate, r.late])).toEqual([[null, false], [null, false]]);
    expect(undated.notes).toEqual(["Behovet saknar datum — de nya tillverkningsordrarna får inget färdigdatum"]);

    const ring = planStructureOrders(input({ edges: [edge("h", "s"), edge("s", "h")] }));
    expect(ring.rows.map((r) => r.key)).toEqual(["h", "h/s"]);
    expect(ring.notes).toEqual(["H ingår i sin egen struktur (P → H → S) — hoppas över"]);

    const shallow = planStructureOrders(input({ maxDepth: 1 }));
    expect(shallow.rows.map((r) => r.key)).toEqual(["h"]);
    expect(shallow.notes).toEqual(["Strukturen är djupare än 1 nivåer — nivåerna under H visas inte"]);
  });
});

describe("needWithoutOrder", () => {
  it("at most what is not used, at most what no order has been made for", () => {
    expect(needWithoutOrder({ planned: 10, consumed: 0 }, [])).toBe(10);
    expect(needWithoutOrder({ planned: 10, consumed: 4 }, [])).toBe(6);
    expect(needWithoutOrder({ planned: 10, consumed: 0 }, [{ quantity: 4 }, { quantity: 1 }])).toBe(5);
    // Made, put in stock and partly used: still made.
    expect(needWithoutOrder({ planned: 10, consumed: 3 }, [{ quantity: 10 }])).toBe(0);
    expect(needWithoutOrder({ planned: 10, consumed: 5 }, [{ quantity: 5 }])).toBe(5);
    expect(needWithoutOrder({ planned: 10, consumed: 12 }, [])).toBe(0);
  });
});

describe("sameStructureOrders", () => {
  it("compares the rows to be made, by key and quantity", () => {
    const { rows } = planStructureOrders(input());
    expect(sameStructureOrders(rows, [{ key: "h/s", quantity: 12 }, { key: "h", quantity: 4 }])).toBe(true);
    expect(sameStructureOrders(rows, [{ key: "h", quantity: 4 }])).toBe(false);
    expect(sameStructureOrders(rows, [{ key: "h/s", quantity: 11 }, { key: "h", quantity: 4 }])).toBe(false);
    expect(sameStructureOrders(planStructureOrders(input({ choices: [{ key: "h/s", skip: true }] })).rows, [{ key: "h", quantity: 4 }])).toBe(true);
  });
});

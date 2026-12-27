import { describe, expect, it } from "vitest";
import { buildArticleOverview, firmClosingBalance, type ArticleOverviewInput } from "../src/modules/planning/service/article-overview.js";
import { checkDeliveryTime, parentBatchKeys } from "../src/modules/planning/service/delivery-time-check.js";
import { orderPins } from "../src/modules/planning/service/order-pins.js";
import { pegOverview, STOCK_PEG_ID } from "../src/modules/planning/service/pegging.js";
import { computeRequirements, type RequirementsInput } from "../src/modules/planning/service/requirements-calc.js";

// Hör till (0264): a TO made for another TO covers that TO's material before
// anything else is shared out. The same rule in the pegging, the
// behovsberäkning and the Leveranstidskontroll. Pure tests, no database.
const TODAY = "2030-03-04"; // Monday
const NO_HOLIDAYS = new Set<string>();

describe("orderPins", () => {
  it("gives a TO's output to its parent's rows, in order, and never more than either has", () => {
    expect(
      orderPins(
        [{ quantity: 9 }, { parentOrderId: "p", quantity: 5 }, { parentOrderId: "p", quantity: 4 }],
        [{ quantity: 3 }, { orderId: "p", quantity: 2 }, { orderId: "q", quantity: 7 }, { orderId: "p", quantity: 6 }]
      )
    ).toEqual([
      { supply: 1, demand: 1, quantity: 2 },
      { supply: 1, demand: 3, quantity: 3 },
      { supply: 2, demand: 3, quantity: 3 },
    ]);
  });

  it("pins nothing without a parent, or when the parent needs nothing any more", () => {
    expect(orderPins([{ quantity: 5 }, { parentOrderId: null, quantity: 5 }], [{ orderId: "p", quantity: 5 }, { quantity: 5 }])).toEqual([]);
    expect(orderPins([{ parentOrderId: "gone", quantity: 5 }], [{ orderId: "p", quantity: 5 }])).toEqual([]);
  });
});

function overview(partial: Partial<ArticleOverviewInput>) {
  return buildArticleOverview({
    article: {
      articleId: "a",
      articleNumber: "A",
      name: "Artikel a",
      type: "manufactured",
      isPhantom: false,
      active: true,
      unitCode: "st",
      reorderPoint: null,
      orderQuantity: null,
      rounding: null,
    },
    onHand: 0,
    salesRows: [],
    purchaseRows: [],
    manufacturingOrders: [],
    materialRows: [],
    plannedMos: [],
    bomEdges: [],
    phantomIds: [],
    primarySupplier: null,
    ...partial,
  });
}
const material = (moId: string, needDate: string, quantity: number) => ({
  rowId: `row-${moId}`,
  moId,
  orderNumber: moId.toUpperCase(),
  orderStatus: "released" as const,
  dueDate: needDate,
  needDate,
  parentArticleId: `art-${moId}`,
  parentArticleNumber: "P",
  parentArticleName: "Produkt",
  quantityPlanned: quantity,
  quantityConsumed: 0,
});
const mo = (moId: string, dueDate: string, quantity: number, parentOrderId: string | null = null) => ({
  moId,
  orderNumber: moId.toUpperCase(),
  status: "released" as const,
  dueDate,
  quantity,
  parentOrderId,
});
const peg = (o: ReturnType<typeof overview>) =>
  pegOverview(o, { today: TODAY, readyDates: new Map(o.rows.filter((r) => r.kind === "manufacturing_order").map((r) => [r.id, r.date])), offDays: NO_HOLIDAYS });

describe("pegOverview with TOs made for a TO", () => {
  it("the parent is covered by its own order, and the stock is left for the others", () => {
    const o = overview({
      onHand: 10,
      materialRows: [material("p", "2030-03-15", 4), material("q", "2030-03-20", 10)],
      manufacturingOrders: [mo("child", "2030-03-14", 4, "p")],
    });
    const pegging = peg(o);
    expect(pegging.demands.map((d) => [d.id, d.allocations.map((a) => [a.supplyId, a.quantity]), d.uncovered])).toEqual([
      ["mat:row-p", [["mo:child", 4]], 0],
      ["mat:row-q", [[STOCK_PEG_ID, 10]], 0],
    ]);
    // Without the link the stock went first and the order to the next one.
    const loose = peg(overview({ onHand: 10, materialRows: [material("p", "2030-03-15", 4), material("q", "2030-03-20", 10)], manufacturingOrders: [mo("child", "2030-03-14", 4)] }));
    expect(loose.demands.map((d) => d.allocations.map((a) => [a.supplyId, a.quantity]))).toEqual([
      [[STOCK_PEG_ID, 4]],
      [[STOCK_PEG_ID, 6], ["mo:child", 4]],
    ]);
  });

  it("what the parent does not need goes on as usual, and the lists keep their order", () => {
    const pegging = peg(
      overview({
        onHand: 1,
        materialRows: [material("p", "2030-03-15", 5), material("q", "2030-03-20", 3)],
        manufacturingOrders: [mo("child", "2030-03-18", 4, "p"), mo("spare", "2030-03-10", 2, "closed-parent")],
      })
    );
    // p: its own order gives 4, the stock (first in the list) the last one.
    expect(pegging.demands[0]!.allocations.map((a) => [a.supplyId, a.quantity])).toEqual([
      [STOCK_PEG_ID, 1],
      ["mo:child", 4],
    ]);
    // An order whose parent has no need is ordinary supply.
    expect(pegging.demands[1]!.allocations.map((a) => [a.supplyId, a.quantity])).toEqual([["mo:spare", 2]]);
    expect(pegging.demands[1]!.uncovered).toBe(1);
    // Late is still late.
    expect(pegging.demands[0]!.allocations[1]).toMatchObject({ late: true, daysLate: 1 });
  });

  it("the total left uncovered is the same with and without the links", () => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let i = 0; i < 300; i++) {
      const parents = ["p", "q", "r"];
      const materialRows = parents.map((id) => material(id, `2030-03-${10 + next(18)}`, 1 + next(9)));
      const orders = Array.from({ length: next(5) }, (_, n) => ({ n, date: `2030-03-${10 + next(18)}`, quantity: 1 + next(9), parent: [null, ...parents, "gone"][next(5)]! }));
      const onHand = next(12);
      const build = (linked: boolean) => overview({ onHand, materialRows, manufacturingOrders: orders.map((o) => mo(`c${o.n}`, o.date, o.quantity, linked ? o.parent : null)) });
      const sum = (p: ReturnType<typeof peg>) => [p.demands.reduce((t, d) => t + d.uncovered, 0), p.supplies.reduce((t, s) => t + s.surplus, 0)];
      const linked = build(true);
      expect(sum(peg(linked))).toEqual(sum(peg(build(false))));
      expect(sum(peg(linked))[0]).toBe(Math.max(0, -firmClosingBalance(linked)));
      for (const d of peg(linked).demands) expect(d.allocations.reduce((t, a) => t + a.quantity, 0) + d.uncovered).toBe(d.quantity);
    }
  });
});

describe("the behovsberäkning with TOs made for a TO", () => {
  const input = (parentOrderId: string | null): RequirementsInput => ({
    articles: [
      {
        articleId: "a", articleNumber: "A", name: "Artikel a", type: "manufactured", isPhantom: false, active: true, unitCode: "st", groupId: null,
        stockControlled: false, reorderPoint: null, orderQuantity: null, rounding: null, configuratorMode: null,
      },
    ],
    salesRows: [{ articleId: "a", orderStatus: "confirmed", quantityOrdered: 6, quantityDelivered: 0, expectedDeliveryDate: "2030-03-06" }],
    purchaseRows: [],
    manufacturingOrders: [{ manufacturingOrderId: "child", articleId: "a", status: "released", configured: false, quantity: 6, parentOrderId }],
    moMaterialRows: [{ manufacturingOrderId: "p", componentArticleId: "a", orderStatus: "released", quantityPlanned: 6, quantityConsumed: 0, needDate: "2030-03-21" }],
    stock: [],
    bomEdges: [],
    primarySuppliers: [],
    legoOperationRows: [],
    configuredRows: [],
    configuredCascade: new Map(),
    today: TODAY,
    offDays: NO_HOLIDAYS,
  });

  it("proposes for the need nobody has an order for, on its date — the quantities are the same", () => {
    const [loose] = computeRequirements(input(null));
    const [linked] = computeRequirements(input("p"));
    expect(loose!.proposals.map((p) => [p.quantity, p.needDate])).toEqual([[6, "2030-03-21"]]);
    expect(linked!.proposals.map((p) => [p.quantity, p.needDate])).toEqual([[6, "2030-03-06"]]);
    const totals = ({ demandSales, demandMo, supplyMo, projected, proposalQuantity }: typeof linked & object) => ({ demandSales, demandMo, supplyMo, projected, proposalQuantity });
    expect(totals(linked!)).toEqual(totals(loose!));
  });
});

describe("the Leveranstidskontroll with TOs made for a TO", () => {
  const check = (parentOrderId: string | null, onHand: number, childDue: string) =>
    checkDeliveryTime({
      today: TODAY,
      offDays: new Set(),
      articles: new Map([
        [
          "a",
          {
            articleId: "a", articleNumber: "A", name: "a", type: "purchased", unitCode: "st", isPhantom: false, configuratorMode: null,
            leadTimeDays: null, orderQuantity: null, rounding: null,
          },
        ],
      ]),
      overviews: new Map([["a", overview({ onHand, materialRows: [material("p", "2030-03-28", 5)], manufacturingOrders: [mo("child", childDue, 5, parentOrderId)] })]]),
      excludeSalesOrderId: null,
      bomEdges: [],
      phantomIds: new Set(),
      routings: new Map(),
      workCenters: new Map(),
      schedule: { weekScheduleDays: [], daySchedules: [], holidays: [] },
      existingOperations: [],
      suppliers: new Map([["a", { supplierName: "S", leadTimeDays: 30, settings: { weekdays: [], mode: "arrival", transitDays: 0 } }]]),
      customer: null,
      rows: [{ key: "k", articleId: "a", quantity: 5 }],
    }).rows[0]!.readyDate;

  it("the stock is free when the TO has its own order, also a late one", () => {
    expect(check("p", 5, "2030-04-05")).toBe(TODAY);
    // Without the link the stock was the TO's until the late order came.
    expect(check(null, 5, "2030-04-05")).toBe("2030-04-05");
  });

  it("what is being made for the TO is never promised to somebody else", () => {
    const bought = check("p", 0, "2030-03-08");
    expect(bought).toBe(check(null, 0, "2030-03-08"));
    expect(bought! > "2030-04-01").toBe(true);
  });
});

describe("parentBatchKeys", () => {
  it("each batch belongs to the next one a level up on the same row", () => {
    const batch = (key: string, rowKey: string, level: number) => ({ key, rowKey, level });
    const batches = [
      batch("a3", "r1", 3), batch("a2", "r1", 2), batch("b3", "r1", 3), batch("c3", "r1", 3), batch("b2", "r1", 2), batch("a1", "r1", 1),
      batch("d2", "r2", 2), batch("d1", "r2", 1),
    ];
    expect([...parentBatchKeys(batches)]).toEqual([
      ["a3", "a2"], ["a2", "a1"], ["b3", "b2"], ["c3", "b2"], ["b2", "a1"], ["a1", null], ["d2", "d1"], ["d1", null],
    ]);
  });
});

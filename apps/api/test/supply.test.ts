import { describe, expect, it } from "vitest";
import type { SupplyExpected } from "@navet/shared";
import { buildManufacturingSupplyPreview, buildSupplyPreview, freshRefillProposals, refillHorizonWeek, sameSupplyExpected, withinRefillHorizon } from "../src/modules/planning/service/supply.js";
import type { LeadTimeResource } from "../src/modules/planning/service/manufacturing-lead-time.js";
import type { DeliveryTimeAnswer } from "../src/modules/planning/service/delivery-time-check.js";

// Order på det som saknas — the pure preview rules (supply.ts): the compare of
// the dialog's `expected`, and when a bought line is late. The whole flow is
// supply.integration.test.ts.

const expected = (over: Partial<SupplyExpected> = {}): SupplyExpected => ({
  deliveryDate: "2030-03-07",
  orders: [{ articleId: "a", quantity: 5, level: 1 }],
  purchases: [{ articleId: "p", supplierId: "s", quantity: 10 }],
  lego: [{ articleId: "a", sequenceNo: 20, supplierId: "l", quantity: 5 }],
  targets: [{ supplierId: "s", kind: "purchase", purchaseOrderId: null }],
  ...over,
});

describe("sameSupplyExpected", () => {
  it("compares as multisets at four decimals, the date and every target", () => {
    expect(sameSupplyExpected(expected(), expected())).toBe(true);
    expect(sameSupplyExpected(expected({ purchases: [{ articleId: "p", supplierId: "s", quantity: 10.00001 }] }), expected())).toBe(true);
    expect(sameSupplyExpected(expected({ deliveryDate: "2030-03-08" }), expected())).toBe(false);
    expect(sameSupplyExpected(expected({ orders: [] }), expected())).toBe(false);
    expect(sameSupplyExpected(expected({ targets: [{ supplierId: "s", kind: "purchase", purchaseOrderId: "io" }] }), expected())).toBe(false);
    expect(sameSupplyExpected(expected({ lego: [{ articleId: "a", sequenceNo: 30, supplierId: "l", quantity: 5 }] }), expected())).toBe(false);
  });
});

describe("buildSupplyPreview — a bought line's date", () => {
  const answer = (needDate: string | null): DeliveryTimeAnswer =>
    ({
      shipDate: "2030-03-12",
      deliveryDate: "2030-03-12",
      rows: [],
      notes: [],
      batches: [],
      purchases: [
        { key: "r:p:0", rowKey: "r", level: 2, articleId: "p", articleNumber: "P", quantity: 10, arrivalDate: "2030-03-07", needDate, supplierId: "s", parentBatchKey: "b" },
      ],
      stockShortages: [],
      usesAlternatives: false,
      ordinaryShipDate: null,
      ordinaryDeliveryDate: null,
    }) as DeliveryTimeAnswer;
  const build = (needDate: string | null) =>
    buildSupplyPreview({
      order: { id: "o", orderNumber: "KO-1", status: "confirmed", expectedDeliveryDate: null },
      answer: answer(needDate),
      today: "2030-03-04",
      articles: new Map([["p", { articleNumber: "P", name: "Plåt" }]]),
      suppliers: new Map([["p", { supplierId: "s", supplierName: "Stål AB", leadTimeDays: 3 }]]),
      delivery: { defaults: { supplier: { mode: "arrival", transitDays: 0 }, customer: { mode: "dispatch", transitDays: 0 } }, offDays: new Set() },
      routingLego: new Map(),
      supplierNames: new Map(),
      configuredRowKeys: new Set(),
      drafts: new Map(),
      refills: null,
    }).groups[0]!.lines[0]!;

  it("a need on the arrival day (the check started the batch then) is not late", () => {
    const line = build("2030-03-07");
    expect([line.deliveryDate, line.late]).toEqual(["2030-03-07", false]);
  });

  it("a later need asks for the working day before it", () => {
    expect(build("2030-03-14")).toMatchObject({ deliveryDate: "2030-03-13", late: false });
  });
});

// The TO card (etapp 2): the walk's TOs and purchases, the TO's own and the
// new TOs' lego operations, grouped per supplier on the drafts. Monday
// 2030-03-04, weekends only.
describe("buildManufacturingSupplyPreview", () => {
  const resources = new Map<string, LeadTimeResource>([
    ["wc-m", { type: "machine", hoursPerDay: 8, leadTimeDays: null, queueTimeDays: null }],
    ["wc-l", { type: "subcontract", hoursPerDay: null, leadTimeDays: 2, queueTimeDays: 0 }],
  ]);
  const draft = { purchaseOrderId: "io-1", orderNumber: "IO-1", currency: "SEK", exchangeRate: 1, expectedDeliveryDate: "2030-03-10" };
  const build = () =>
    buildManufacturingSupplyPreview({
      order: { id: "to-p", orderNumber: "TO-1", status: "released", articleId: "p", articleNumber: "P", articleName: "Diskbänk" },
      plan: {
        orders: [{ key: "mc:1", parentKey: null, level: 1, articleId: "h", articleNumber: "H", articleName: "Underrede", quantity: 2, dueDate: "2030-03-21", late: false, needDate: "2030-03-22" }],
        purchases: [
          { key: "mp:2", parentKey: null, level: 1, articleId: "pl", articleNumber: "PL", articleName: "Plåt", quantity: 10, needDate: "2030-03-22" },
          { key: "mp:3", parentKey: "mc:1", level: 2, articleId: "sk", articleNumber: "SK", articleName: "Skruv", quantity: 4, needDate: "2030-03-06" },
          { key: "mp:4", parentKey: null, level: 1, articleId: "x", articleNumber: "X", articleName: "Utan leverantör", quantity: 1, needDate: null },
        ],
        stockShortages: [{ articleId: "ls", articleNumber: "LS", type: "purchased", quantity: 3, needDate: "2030-03-22" }],
        notes: ["N är inaktiv — inget inköp"],
      },
      today: "2030-03-04",
      articles: new Map([["ls", { articleNumber: "LS", name: "Lagerskruv" }]]),
      suppliers: new Map([
        ["pl", { supplierId: "s1", supplierName: "Stål AB", leadTimeDays: 3 }],
        ["sk", { supplierId: "s1", supplierName: "Stål AB", leadTimeDays: 5 }],
      ]),
      delivery: { defaults: { supplier: { mode: "arrival", transitDays: 0 }, customer: { mode: "dispatch", transitDays: 0 } }, offDays: new Set() },
      routings: [
        { articleId: "h", sequenceNo: 10, workCenterId: "wc-m", setupTime: 60, runTimePerUnit: 0, subcontractSupplierId: null },
        { articleId: "h", sequenceNo: 20, workCenterId: "wc-l", setupTime: 0, runTimePerUnit: 0, subcontractSupplierId: "s2" },
        { articleId: "h", sequenceNo: 30, workCenterId: "wc-m", setupTime: 60, runTimePerUnit: 0, subcontractSupplierId: null },
        { articleId: "h", sequenceNo: 40, workCenterId: "wc-l", setupTime: 0, runTimePerUnit: 0, subcontractSupplierId: null },
      ],
      lead: { resourceOf: (id) => resources.get(id) ?? null, orderLeadTimeDaysOf: () => 0, queueDays: 0 },
      parentLego: [
        { sequenceNo: 50, supplierId: "s2", quantity: 3, returnDate: "2030-03-25", late: false },
        { sequenceNo: 60, supplierId: "s2", quantity: 0, returnDate: null, late: false },
      ],
      supplierNames: new Map([["s2", "Lackeriet AB"]]),
      drafts: new Map([["s1", { purchase: draft, subcontract: null }]]),
      refills: new Map([["ls", [{ key: "purchase:ls:w", kind: "purchase", quantity: 20, needDate: "2030-03-04", needWeek: "2030-03-04", latestDate: "2030-03-04", late: false, reason: "safety_stock" }]]]),
    });

  it("buys per supplier on its draft: the working day before the need, late when the supplier cannot make it", () => {
    const preview = build();
    const bought = preview.groups.find((g) => g.kind === "purchase")!;
    expect(bought).toMatchObject({ supplierId: "s1", supplierName: "Stål AB", target: { orderNumber: "IO-1" } });
    expect(bought.lines.map((l) => [l.articleId, l.quantity, l.needDate, l.deliveryDate, l.late, l.batchKey])).toEqual([
      // Lead 5 from Monday ⇒ Monday 03-11 at the earliest, the TO starts 03-06: late.
      ["sk", 4, "2030-03-06", "2030-03-11", true, "mc:1"],
      ["pl", 10, "2030-03-22", "2030-03-21", false, null],
    ]);
    expect(preview.withoutSupplier).toEqual([
      { articleId: "x", articleNumber: "X", articleName: "Utan leverantör", quantity: 1, kind: "purchase", sequenceNo: null },
      { articleId: "h", articleNumber: "H", articleName: "Underrede", quantity: 2, kind: "subcontract", sequenceNo: 40 },
    ]);
  });

  it("lego: the TO's own operation not yet bought and the new TO's routing operation, dated backward from its färdigdatum", () => {
    const lego = build().groups.find((g) => g.kind === "subcontract")!;
    expect(lego).toMatchObject({ supplierId: "s2", supplierName: "Lackeriet AB", target: null });
    // H due Thu 03-21; after op 20 come op 30 (one day) and the lego op 40
    // (the sending day + 2) ⇒ back four working days earlier, Fri 03-15.
    expect(lego.lines.map((l) => [l.articleId, l.sequenceNo, l.quantity, l.deliveryDate, l.batchKey])).toEqual([
      ["h", 20, 2, "2030-03-15", "mc:1"],
      ["p", 50, 3, "2030-03-25", null],
    ]);
    expect(lego.orderDate).toBe("2030-03-15");
  });

  it("expected has no delivery date, the TOs, the bought and lego lines and the targets; the stock with its refills; the counts", () => {
    const preview = build();
    expect(preview.expected).toEqual({
      deliveryDate: null,
      orders: [{ articleId: "h", quantity: 2, level: 1 }],
      purchases: [
        { articleId: "sk", supplierId: "s1", quantity: 4 },
        { articleId: "pl", supplierId: "s1", quantity: 10 },
      ],
      lego: [
        { articleId: "h", sequenceNo: 20, supplierId: "s2", quantity: 2 },
        { articleId: "p", sequenceNo: 50, supplierId: "s2", quantity: 3 },
      ],
      targets: [
        { supplierId: "s1", kind: "purchase", purchaseOrderId: "io-1" },
        { supplierId: "s2", kind: "subcontract", purchaseOrderId: null },
      ],
    });
    expect(preview.stock).toEqual([
      {
        articleId: "ls",
        articleNumber: "LS",
        articleName: "Lagerskruv",
        type: "purchased",
        shortQuantity: 3,
        // The Monday of the week the TO needs it (Friday 2030-03-22).
        horizonWeek: "2030-03-18",
        undatedNeed: false,
        refills: [{ key: "purchase:ls:w", kind: "purchase", quantity: 20, needDate: "2030-03-04", needWeek: "2030-03-04", latestDate: "2030-03-04", late: false, reason: "safety_stock" }],
      },
    ]);
    expect(preview.notes).toEqual(["N är inaktiv — inget inköp"]);
    expect(preview.counts).toEqual({ manufacturingOrders: 1, purchaseOrders: 2, lines: 4 });
  });
});

// Påfyllnaden efter skapandet (2026-12-13): the dialog names the articles,
// the proposals are the fresh run's — up to the week this supply's own
// orders need the article ("fram till orderns behov"), plus the safety stock
// and the reorder point.
describe("freshRefillProposals", () => {
  type Reason = "demand" | "safety_stock" | "reorder_point" | "forecast" | "undated";
  const proposal = (key: string, quantity: number, needDate: string | null, needWeek: string | null, reason: Reason = "demand") => ({ key, quantity, needDate, needWeek, reason });
  // Wednesday 2030-03-06: the current week is the Monday 03-04.
  const today = "2030-03-06";
  const rows = [
    {
      articleId: "c",
      proposalKind: "purchase",
      proposals: [
        proposal("purchase:c:2030-03-04", 6, "2030-03-05", "2030-03-04"),
        proposal("purchase:c:2030-03-11", 4, "2030-03-13", "2030-03-11"),
        proposal("purchase:c:2030-03-18", 9, "2030-03-20", "2030-03-18"),
        proposal("purchase:c:2030-03-25", 3, "2030-03-25", "2030-03-25", "forecast"),
        proposal("purchase:c:undated", 2, null, null, "undated"),
      ],
    },
    // The same article as a lego row: another kind, never the refill.
    { articleId: "m", proposalKind: "subcontract", proposals: [proposal("subcontract:op-1", 5, "2030-03-06", "2030-03-04")] },
    {
      articleId: "m",
      proposalKind: "manufacture",
      proposals: [
        proposal("manufacture:m:2030-03-04", 10, today, "2030-03-04", "safety_stock"),
        proposal("manufacture:m:rop", 7, today, "2030-03-04", "reorder_point"),
        proposal("manufacture:m:2030-04-01", 8, "2030-04-03", "2030-04-01"),
      ],
    },
    // Only another order's later need.
    { articleId: "later", proposalKind: "purchase", proposals: [proposal("purchase:later:2030-03-25", 5, "2030-03-26", "2030-03-25")] },
    // Shown with Visa alla: a row without proposals.
    { articleId: "covered", proposalKind: null, proposals: [] },
  ];
  const keys = (refills: { articleId: string; kind: "purchase" | "manufacture" }[], needs: { articleId: string; needDate: string | null }[]) =>
    freshRefillProposals(rows, refills, { today, needs }).proposals.map((p) => p.key);

  it("makes the proposals up to the week of the supply's latest need of the article, with the fresh key, quantity, reason and need date", () => {
    expect(
      freshRefillProposals(rows, [{ articleId: "c", kind: "purchase" }], {
        today,
        needs: [
          { articleId: "c", needDate: "2030-03-07" },
          // Thursday of the week 03-11: that whole week is within the horizon.
          { articleId: "c", needDate: "2030-03-14" },
          { articleId: "other", needDate: "2030-12-01" },
        ],
      })
    ).toEqual({
      proposals: [
        { articleId: "c", kind: "purchase", quantity: 6, key: "purchase:c:2030-03-04", reason: "demand", needDate: "2030-03-05" },
        { articleId: "c", kind: "purchase", quantity: 4, key: "purchase:c:2030-03-11", reason: "demand", needDate: "2030-03-13" },
      ],
      notNeeded: [],
    });
    // A forecast week within the horizon is made like any week; beyond it not.
    expect(keys([{ articleId: "c", kind: "purchase" }], [{ articleId: "c", needDate: "2030-03-29" }])).toEqual([
      "purchase:c:2030-03-04",
      "purchase:c:2030-03-11",
      "purchase:c:2030-03-18",
      "purchase:c:2030-03-25",
    ]);
  });

  it("the safety stock and the reorder point are always made, whatever the horizon", () => {
    expect(keys([{ articleId: "m", kind: "manufacture" }], [{ articleId: "m", needDate: "2030-03-06" }])).toEqual(["manufacture:m:2030-03-04", "manufacture:m:rop"]);
    expect(keys([{ articleId: "m", kind: "manufacture" }], [])).toEqual(["manufacture:m:2030-03-04", "manufacture:m:rop"]);
  });

  it("fallback: without a dated need of the article in the supply the horizon is the current week; a passed need is the current week too", () => {
    expect(keys([{ articleId: "c", kind: "purchase" }], [])).toEqual(["purchase:c:2030-03-04"]);
    expect(keys([{ articleId: "c", kind: "purchase" }], [{ articleId: "c", needDate: "2030-02-20" }])).toEqual(["purchase:c:2030-03-04"]);
  });

  it("the undated proposal is made only when the supply's own need is undated", () => {
    expect(keys([{ articleId: "c", kind: "purchase" }], [{ articleId: "c", needDate: null }])).toEqual(["purchase:c:2030-03-04", "purchase:c:undated"]);
    expect(
      keys(
        [{ articleId: "c", kind: "purchase" }],
        [
          { articleId: "c", needDate: null },
          { articleId: "c", needDate: "2030-03-12" },
        ]
      )
    ).toEqual(["purchase:c:2030-03-04", "purchase:c:2030-03-11", "purchase:c:undated"]);
  });

  it("an article with nothing to make needs no refill: covered, gone from the list, proposed as another kind, or only later needs left", () => {
    expect(
      freshRefillProposals(
        rows,
        [
          { articleId: "covered", kind: "purchase" },
          { articleId: "gone", kind: "manufacture" },
          { articleId: "m", kind: "purchase" },
          { articleId: "later", kind: "purchase" },
        ],
        { today, needs: [{ articleId: "later", needDate: "2030-03-08" }] }
      )
    ).toEqual({ proposals: [], notNeeded: ["covered", "gone", "m", "later"] });
  });

  it("one entry per article counts — asked twice, or with both kinds, it is never both made and not needed", () => {
    const twice = freshRefillProposals(
      rows,
      [
        { articleId: "c", kind: "purchase" },
        { articleId: "c", kind: "purchase" },
        { articleId: "c", kind: "manufacture" },
        { articleId: "gone", kind: "purchase" },
        { articleId: "gone", kind: "manufacture" },
      ],
      { today, needs: [] }
    );
    expect(twice.proposals.map((p) => p.key)).toEqual(["purchase:c:2030-03-04"]);
    expect(twice.notNeeded).toEqual(["gone"]);
  });

  it("the preview's date is only a fallback: used when the fresh run has no dated need of the article, never to widen one it has", () => {
    const c = [{ articleId: "c", kind: "purchase" as const }];
    const made = (needs: { articleId: string; needDate: string | null }[], previewNeeds: { articleId: string; needDate?: string | null }[]) =>
      freshRefillProposals(rows, c, { today, needs, previewNeeds }).proposals.map((p) => p.key);
    // Only the preview carries a date (a planned TO without material rows):
    // its week is the horizon, not the current week.
    expect(made([], [{ articleId: "c", needDate: "2030-03-19" }])).toEqual(["purchase:c:2030-03-04", "purchase:c:2030-03-11", "purchase:c:2030-03-18"]);
    // Another article's preview date, an unsettled or an undated one: the current week.
    expect(made([], [{ articleId: "m", needDate: "2030-03-19" }, { articleId: "c" }, { articleId: "c", needDate: null }])).toEqual(["purchase:c:2030-03-04"]);
    // The fresh need wins over a later preview date (a row's own article is
    // dated with the whole order's ship date; an unlocked TO's forward plan):
    // the later weeks are other orders' and are not made.
    expect(made([{ articleId: "c", needDate: "2030-03-12" }], [{ articleId: "c", needDate: "2030-03-27" }])).toEqual(["purchase:c:2030-03-04", "purchase:c:2030-03-11"]);
    // …and over an earlier one.
    expect(made([{ articleId: "c", needDate: "2030-03-19" }], [{ articleId: "c", needDate: "2030-03-06" }])).toEqual([
      "purchase:c:2030-03-04",
      "purchase:c:2030-03-11",
      "purchase:c:2030-03-18",
    ]);
    // An undated fresh need has no date: the preview's dates the horizon, and the undated proposal is made too.
    expect(made([{ articleId: "c", needDate: null }], [{ articleId: "c", needDate: "2030-03-12" }])).toEqual(["purchase:c:2030-03-04", "purchase:c:2030-03-11", "purchase:c:undated"]);
  });

  it("refillHorizonWeek and withinRefillHorizon are the one rule (the dialog marks with the same)", () => {
    expect(refillHorizonWeek(today, null)).toBe("2030-03-04");
    expect(refillHorizonWeek(today, "2030-02-20")).toBe("2030-03-04");
    expect(refillHorizonWeek(today, "2030-03-17")).toBe("2030-03-11");
    expect(withinRefillHorizon({ reason: "safety_stock", needWeek: "2031-01-06" }, "2030-03-04", false)).toBe(true);
    expect(withinRefillHorizon({ reason: "demand", needWeek: "2030-03-11" }, "2030-03-04", false)).toBe(false);
    expect(withinRefillHorizon({ reason: "undated", needWeek: null }, "2030-03-04", false)).toBe(false);
    expect(withinRefillHorizon({ reason: "undated", needWeek: null }, "2030-03-04", true)).toBe(true);
  });

  it("nothing asked, nothing made", () => {
    expect(freshRefillProposals(rows, [], { today, needs: [] })).toEqual({ proposals: [], notNeeded: [] });
  });
});


import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createManufacturingSupplySchema, createSupplySchema } from "@navet/shared";
import { withinRefillHorizon } from "../src/modules/planning/service/supply.js";
// The web's own file (the web cannot import @navet/shared).
import * as web from "../../web/lib/supply.js";

// Order på det som saknas on the kundorder card (KO → TO → inköp, etapp 1): the
// web words the server's preview and sends back what it SHOWED. The rules are
// the API's (supply.integration.test.ts).

const source = (path: string) => readFileSync(fileURLToPath(new URL(`../../web/${path}`, import.meta.url)), "utf8");

const preview = (over: Partial<web.SupplyPreview> = {}): web.SupplyPreview => ({
  salesOrderId: "00000000-0000-4000-8000-000000000001",
  orderNumber: "KO-1",
  orderStatus: "confirmed",
  promisedDeliveryDate: null,
  deliveryDate: "2030-03-07",
  shipDate: "2030-03-07",
  usesAlternatives: false,
  promise: null,
  wish: null,
  rows: [],
  manufacture: [],
  groups: [],
  withoutSupplier: [],
  stock: [],
  notes: [],
  expected: { deliveryDate: "2030-03-07", orders: [], purchases: [], lego: [], targets: [] },
  counts: { manufacturingOrders: 0, purchaseOrders: 0, lines: 0 },
  ...over,
});

describe("the card's line and the button", () => {
  it("says what lacks an order, nothing when nothing does", () => {
    expect(web.supplyHintText({ manufacturingOrders: 0, purchaseOrders: 0, lines: 0 })).toBeNull();
    expect(web.supplyHintText({ manufacturingOrders: 2, purchaseOrders: 1, lines: 3 })).toBe(
      "Saknar order: 2 tillverkningsordrar och 3 inköpsrader hos 1 leverantör"
    );
    expect(web.supplyHintText({ manufacturingOrders: 1, purchaseOrders: 0, lines: 0 })).toBe("Saknar order: 1 tillverkningsorder");
    expect(web.supplyButtonLabel(preview({ counts: { manufacturingOrders: 2, purchaseOrders: 3, lines: 5 } }))).toBe("Skapa 2 TO och 3 IO");
    expect(web.supplyButtonLabel(preview({ counts: { manufacturingOrders: 0, purchaseOrders: 1, lines: 1 } }))).toBe("Skapa 1 IO");
  });

  it("sets the order's date by default only when it has none or the promise no longer holds", () => {
    expect(web.defaultSetDeliveryDate({ deliveryDate: "2030-03-07", promisedDeliveryDate: null })).toBe(true);
    expect(web.defaultSetDeliveryDate({ deliveryDate: "2030-03-07", promisedDeliveryDate: "2030-03-05" })).toBe(true);
    expect(web.defaultSetDeliveryDate({ deliveryDate: "2030-03-07", promisedDeliveryDate: "2030-03-20" })).toBe(false);
    expect(web.defaultSetDeliveryDate({ deliveryDate: null, promisedDeliveryDate: null })).toBe(false);
  });

  it("names what the user may not create — the server's rule", () => {
    const withBoth = preview({
      manufacture: [{ key: "b", rowKey: "r", level: 1, articleId: "a", articleNumber: "P", articleName: "P", quantity: 1, readyDate: "2030-03-06" }],
      groups: [{ key: "purchase:s", kind: "purchase", supplierId: "s", supplierName: "S", target: null, orderDate: null, lines: [] }],
    });
    expect(web.supplyPermissionProblem(withBoth, { makeOrders: true, buy: true })).toBeNull();
    expect(web.supplyPermissionProblem(withBoth, { makeOrders: true, buy: false })).toMatch(/Inköp eller Tillverkning/);
    expect(web.supplyPermissionProblem(withBoth, { makeOrders: false, buy: true })).toMatch(/Försäljning eller Tillverkning/);
    // The TO card: a TO needs Tillverkning.
    expect(web.supplyPermissionProblem(withBoth, { makeOrders: false, buy: true }, "Tillverkning")).toBe("Tillverkningsordrarna kräver behörighet Tillverkning.");
  });
});

describe("the payload", () => {
  it("is the shown preview's own `expected` and the ticked ARTICLES to refill (never the shown proposals), valid for the API's schema", () => {
    const shown = preview({
      expected: {
        deliveryDate: "2030-03-07",
        orders: [{ articleId: "00000000-0000-4000-8000-0000000000a1", quantity: 5, level: 1 }],
        purchases: [],
        lego: [],
        targets: [],
      },
      stock: [
        {
          articleId: "00000000-0000-4000-8000-0000000000b1",
          articleNumber: "LS",
          articleName: "Skruv",
          type: "purchased",
          shortQuantity: 20,
          horizonWeek: "2030-03-04", undatedNeed: false,
          refills: [
            { key: "purchase:x:2030-03-04", kind: "purchase", quantity: 30, needDate: "2030-03-04", needWeek: "2030-03-04", latestDate: "2030-03-04", late: false, reason: "safety_stock" },
            { key: "purchase:x:2030-03-11", kind: "purchase", quantity: 10, needDate: null, needWeek: null, latestDate: null, late: false, reason: "undated" },
          ],
        },
        // Not ticked, and one the list proposes nothing for (no kind to send).
        { articleId: "00000000-0000-4000-8000-0000000000b2", articleNumber: "LT", articleName: "Tillverkad", type: "manufactured", shortQuantity: 1, horizonWeek: "2030-03-04", undatedNeed: false, refills: [{ key: "manufacture:y:rop", kind: "manufacture", quantity: 5, needDate: null, needWeek: null, latestDate: null, late: false, reason: "reorder_point" }] },
        { articleId: "00000000-0000-4000-8000-0000000000b3", articleNumber: "LU", articleName: "Utan förslag", type: "purchased", shortQuantity: 1, horizonWeek: "2030-03-04", undatedNeed: false, refills: [] },
      ],
    });
    const ticked = new Set(["00000000-0000-4000-8000-0000000000b1", "00000000-0000-4000-8000-0000000000b3"]);
    const body = web.supplyPayload(shown, { lockPlans: false, setDeliveryDate: true, refillArticles: ticked });
    expect(body.expected).toBe(shown.expected);
    // One entry per article — both of its proposals are the server's to make.
    expect(body.refills).toEqual([{ articleId: "00000000-0000-4000-8000-0000000000b1", kind: "purchase" }]);
    expect(createSupplySchema.safeParse(body).success).toBe(true);
    expect(shown.stock.map((s) => web.refillKindOf(s))).toEqual(["purchase", "manufacture", null]);
  });

  it("the API's schema keeps only the article and the kind of a refill (an older dialog's key, quantity and date are ignored)", () => {
    const parsedBody = createSupplySchema.parse({
      expected: { deliveryDate: null, orders: [], purchases: [], lego: [], targets: [] },
      refills: [{ articleId: "00000000-0000-4000-8000-0000000000b1", kind: "purchase", quantity: 30, key: "purchase:x:2030-03-04", reason: "demand", needDate: "2030-03-04" }],
    });
    expect(parsedBody.refills).toEqual([{ articleId: "00000000-0000-4000-8000-0000000000b1", kind: "purchase" }]);
    // A lego or configured proposal is never a refill.
    expect(createSupplySchema.safeParse({ expected: parsedBody.expected, refills: [{ articleId: "00000000-0000-4000-8000-0000000000b1", kind: "subcontract" }] }).success).toBe(false);
  });
});

describe("the refill's result texts", () => {
  it("covered meanwhile is a neutral sentence, one to three articles", () => {
    expect(web.refillNotNeededText(undefined)).toBeNull();
    expect(web.refillNotNeededText([])).toBeNull();
    const a = (articleNumber: string) => ({ articleId: articleNumber, articleNumber });
    expect(web.refillNotNeededText([a("100134-1")])).toBe("100134-1 behöver inte fyllas på längre.");
    expect(web.refillNotNeededText([a("100134-1"), a("100134-2")])).toBe("100134-1 och 100134-2 behöver inte fyllas på längre.");
    expect(web.refillNotNeededText([a("100134-1"), a("100134-3"), a("100134-2")])).toBe("100134-1, 100134-3 och 100134-2 behöver inte fyllas på längre.");
  });

  it("a refused refill names the reason per article and where to make it instead", () => {
    expect(web.refillErrorText([])).toBeNull();
    expect(web.refillErrorText([{ articleId: "a", articleNumber: "100134-1", message: "Artikeln saknar huvudleverantör" }])).toBe(
      "Påfyllnaden kunde inte skapas för 100134-1 (Artikeln saknar huvudleverantör). Skapa den i Inköpsförslag eller Tillverkningsförslag."
    );
  });

  it("the result card shows both, and the dialog ticks articles (Fyll på nu), not proposals", () => {
    const sections = source("components/supply/SupplySections.tsx");
    expect(sections).toMatch(/\{notNeeded && <FormNotice>\{notNeeded\}<\/FormNotice>\}/);
    expect(sections).toMatch(/\{refillError && <FormError>\{refillError\}<\/FormError>\}/);
    expect(sections).toMatch(/checked=\{refillArticles\.has\(s\.articleId\)\}/);
    expect(sections).toMatch(/<span>Fyll på nu<\/span>/);
    expect(sections).not.toMatch(/uppdatera förslagen/);
  });

  it("an article number is never printed empty: left out of the neutral line, 'en okänd artikel' in an error", () => {
    expect(web.refillNotNeededText([{ articleId: "x", articleNumber: "" }])).toBeNull();
    expect(
      web.refillNotNeededText([
        { articleId: "x", articleNumber: "" },
        { articleId: "a", articleNumber: "100134-1" },
      ])
    ).toBe("100134-1 behöver inte fyllas på längre.");
    expect(web.refillErrorText([{ articleId: "x", articleNumber: "", message: "kunde inte räknas fram" }])).toBe(
      "Påfyllnaden kunde inte skapas för en okänd artikel (kunde inte räknas fram). Skapa den i Inköpsförslag eller Tillverkningsförslag."
    );
  });

  it("the refill's warnings are shown with the supply's own: Skapa ordrar's late rows and a refill TO's release warnings", () => {
    const refill = {
      warnings: [{ orderNumber: "IO-1026", articleNumber: "100134-1", demandDate: "2030-03-04", deliveryDate: "2030-03-08", message: "Leveransen (2030-03-08) hinner inte före behovet (2030-03-04)" }],
      manufacturingOrders: [{ id: "m", orderNumber: "TO-2105", articleNumber: "100134-2", releaseWarnings: ["Material saknas: 100200"] }],
    };
    expect(web.supplyResultWarnings({ warnings: ["TO-2104: Material saknas: 100134-1"], refill })).toEqual([
      "TO-2104: Material saknas: 100134-1",
      "IO-1026 · 100134-1: Leveransen (2030-03-08) hinner inte före behovet (2030-03-04)",
      "TO-2105: Material saknas: 100200",
    ]);
    expect(web.supplyResultWarnings({ warnings: [], refill: null })).toEqual([]);
    const sections = source("components/supply/SupplySections.tsx");
    expect(sections).toMatch(/const warnings = supplyResultWarnings\(result\);/);
    expect(sections).not.toMatch(/result\.warnings\.map/);
  });

  it("a proposal beyond the preview's horizon is marked as expected to stay in the list — the mirror of the API's rule, case by case", () => {
    const reasons = ["demand", "reorder_point", "safety_stock", "forecast", "undated"] as const;
    const weeks = ["2030-03-04", "2030-03-11", "2030-03-18", "2030-04-01", null];
    const horizons = ["2030-03-04", "2030-03-11", "2030-03-25"];
    let cases = 0;
    for (const reason of reasons) {
      for (const needWeek of weeks) {
        for (const horizonWeek of horizons) {
          for (const undatedNeed of [false, true]) {
            cases += 1;
            expect([reason, needWeek, horizonWeek, undatedNeed, web.refillStaysInList({ reason, needWeek }, horizonWeek, undatedNeed)]).toEqual([
              reason,
              needWeek,
              horizonWeek,
              undatedNeed,
              !withinRefillHorizon({ reason, needWeek }, horizonWeek, undatedNeed),
            ]);
          }
        }
      }
    }
    expect(cases).toBe(150);
    // A few of them spelled out.
    expect(web.refillStaysInList({ reason: "demand", needWeek: "2030-03-11" }, "2030-03-11", false)).toBe(false);
    expect(web.refillStaysInList({ reason: "demand", needWeek: "2030-03-18" }, "2030-03-11", false)).toBe(true);
    expect(web.refillStaysInList({ reason: "safety_stock", needWeek: "2030-04-01" }, "2030-03-11", false)).toBe(false);
    // The undated proposal stays — unless the order's own need is undated.
    expect(web.refillStaysInList({ reason: "undated", needWeek: null }, "2030-03-11", false)).toBe(true);
    expect(web.refillStaysInList({ reason: "undated", needWeek: null }, "2030-03-11", true)).toBe(false);
    const sections = source("components/supply/SupplySections.tsx");
    expect(sections).toMatch(/refillStaysInList\(r, s\.horizonWeek, s\.undatedNeed\) && ` · väntas stå kvar i \$\{r\.kind === "manufacture" \? "Tillverkningsförslag" : "Inköpsförslag"\}`/);
  });

  it("the help text says what Fyll på nu makes: up to the order's need plus the safety stock, later needs stay in the lists", () => {
    const sections = source("components/supply/SupplySections.tsx");
    expect(sections).toMatch(/det som behövs fram till att/);
    expect(sections).toMatch(/plus säkerhetslagret/);
    expect(sections).toMatch(/Senare behov står kvar i\s+Inköpsförslag och Tillverkningsförslag\./);
  });
});

describe("the dialog and the card (källkodsvakter)", () => {
  const dialog = source("components/sales/SupplyDialog.tsx");
  const card = source("components/sales/SalesOrderDetail.tsx");

  it("sends what it showed and adopts a 409's fresh preview", () => {
    expect(dialog).toMatch(/supplyPayload\(preview,/);
    expect(dialog).toMatch(/body\?\.code === "supply-changed" && body\.result/);
    expect(dialog).toMatch(/adopt\(body\.result\)/);
  });

  it("asks the user's rights before offering the write, and the card shows the line and the button on Bekräftad/Under tillverkning", () => {
    expect(dialog).toMatch(/can\(\["forsaljning", "tillverkning"\]\)/);
    expect(dialog).toMatch(/can\(\["inkop", "tillverkning"\]\)/);
    expect(dialog).toMatch(/disabled=\{pending \|\| permission !== null\}/);
    expect(card).toMatch(/useCan\(\)\(\["forsaljning", "tillverkning", "inkop"\]\) && \(SUPPLY_ORDER_STATUSES/);
    expect([...web.SUPPLY_ORDER_STATUSES]).toEqual(["confirmed", "in_production"]);
    expect(card).toMatch(/<SupplyHint salesOrderId=\{order\.id\}/);
  });
});

describe("the TO card (etapp 2)", () => {
  const dialog = source("components/manufacturing/ManufacturingSupplyDialog.tsx");
  const card = source("components/manufacturing/ManufacturingOrderDetail.tsx");
  const structure = source("components/planning/StructurePageClient.tsx");

  it("sends the shown preview's `expected` and the ticked articles to refill, valid for the API's schema", () => {
    const expected = { deliveryDate: null, orders: [{ articleId: "00000000-0000-4000-8000-0000000000a1", quantity: 5, level: 1 }], purchases: [], lego: [], targets: [] };
    const body = web.manufacturingSupplyPayload(
      {
        expected,
        stock: [
          {
            articleId: "00000000-0000-4000-8000-0000000000b1",
            articleNumber: "LS",
            articleName: "Skruv",
            type: "purchased",
            shortQuantity: 3,
            horizonWeek: "2030-03-04", undatedNeed: false,
            refills: [{ key: "purchase:x:2030-03-04", kind: "purchase", quantity: 20, needDate: null, needWeek: null, latestDate: null, late: false, reason: "safety_stock" }],
          },
        ],
      },
      new Set(["00000000-0000-4000-8000-0000000000b1"])
    );
    expect(body.expected).toBe(expected);
    expect(body.refills).toEqual([{ articleId: "00000000-0000-4000-8000-0000000000b1", kind: "purchase" }]);
    expect(createManufacturingSupplySchema.safeParse(body).success).toBe(true);
  });

  it("the dialog writes what it showed, adopts a 409's preview and asks Tillverkning for the TOs", () => {
    expect(dialog).toMatch(/manufacturingSupplyPayload\(preview, refillArticles\)/);
    expect(dialog).toMatch(/body\?\.code === "supply-changed" && body\.result/);
    expect(dialog).toMatch(/const canMakeOrders = can\(\["tillverkning"\]\);/);
    expect(dialog).toMatch(/disabled=\{pending \|\| permission !== null\}/);
  });

  it("the card offers it on an open TO to the planner and the purchaser, with the line under Material; the structure's menu opens the same dialog", () => {
    expect(card).toMatch(/const canSupply = !readOnly && \(order\.status === "released" \|\| order\.status === "in_progress"\) && can\(\["tillverkning", "inkop"\]\);/);
    expect(card).toMatch(/<ManufacturingSupplyHint orderId=\{order\.id\}/);
    expect(card).toMatch(/<ManufacturingSupplyDialog/);
    expect(card).not.toMatch(/MissingComponentsDialog/);
    expect(structure).toMatch(/label: "Order på det som saknas…"/);
    expect([...web.MANUFACTURING_SUPPLY_STATUSES]).toEqual(["released", "in_progress"]);
  });
});

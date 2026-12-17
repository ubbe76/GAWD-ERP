import { describe, expect, it } from "vitest";
import { activeDrawingsText, articleTypesInTree, latestPreCalculation, operationTimeSum, usableOnHand } from "../../web/lib/beredning";
import type { ArticleDrawing, BomTreeNode, CostCalculation, StockBalance } from "../../web/lib/types";

// Beredning i två tabeller (2026-12-17): the Operationer table's Summa row
// and the facts over the tables.

type Op = Parameters<typeof operationTimeSum>[0][number];
const op = (over: Partial<Op> = {}): Op => ({
  setupTime: "0",
  runTimePerUnit: "0",
  timeUnit: "minutes_per_unit",
  costingOnly: false,
  workCenterType: "machine",
  ...over,
});

describe("operationTimeSum", () => {
  it("adds the ordinary operations' ställtid and stycktid in minutes", () => {
    const sum = operationTimeSum([
      op({ setupTime: "12.5", runTimePerUnit: "0.1" }),
      op({ setupTime: "20", runTimePerUnit: "0.2", timeUnit: "units_per_hour" }),
    ]);
    expect(sum).toEqual({ label: "Summa", setupMinutes: 32.5, runMinutes: 0.3, runUnit: "minutes_per_unit" });
  });

  it("leaves lego out silently and a Kalkyl operation out with the label saying so", () => {
    const sum = operationTimeSum([
      op({ setupTime: "10", runTimePerUnit: "2" }),
      op({ workCenterType: "subcontract", setupTime: "0", runTimePerUnit: "0" }),
      op({ costingOnly: true, setupTime: "5", runTimePerUnit: "5" }),
    ]);
    expect(sum).toEqual({ label: "Summa utan Kalkyl", setupMinutes: 10, runMinutes: 2, runUnit: "minutes_per_unit" });
  });

  it("shows seconds only when every summed operation is shown in seconds", () => {
    expect(
      operationTimeSum([
        op({ runTimePerUnit: "0.5", timeUnit: "seconds_per_unit" }),
        op({ runTimePerUnit: "0.25", timeUnit: "seconds_per_unit" }),
        op({ costingOnly: true, runTimePerUnit: "1" }),
      ])?.runUnit
    ).toBe("seconds_per_unit");
    expect(
      operationTimeSum([op({ timeUnit: "seconds_per_unit" }), op({ timeUnit: "units_per_hour" })])?.runUnit
    ).toBe("minutes_per_unit");
  });

  it("keeps the stored eight decimals and gives null when nothing is added", () => {
    expect(operationTimeSum([op({ runTimePerUnit: "0.00083333" }), op({ runTimePerUnit: "0.00083333" })])?.runMinutes).toBe(
      0.00166666
    );
    expect(operationTimeSum([])).toBeNull();
    expect(operationTimeSum([op({ workCenterType: "subcontract" }), op({ costingOnly: true })])).toBeNull();
  });
});

const balance = (quantityOnHand: string, locationBlocked = false): StockBalance => ({
  articleId: "a",
  articleNumber: "1012",
  articleName: "Plåt",
  locationId: null,
  quantityOnHand,
  locationName: null,
  warehouseName: null,
  locationBlocked,
  unitCode: "st",
});

describe("usableOnHand", () => {
  it("sums the usable balance without spärrade lagerplatser", () => {
    expect(usableOnHand([balance("4.5"), balance("2"), balance("10", true)])).toEqual({ quantity: 6.5, unitCode: "st" });
  });

  it("is zero without a unit when the article has no balance rows", () => {
    expect(usableOnHand([])).toEqual({ quantity: 0, unitCode: null });
  });
});

const drawing = (drawingNumber: string, revisions: { revision: string; isActive: boolean }[]): ArticleDrawing => ({
  id: drawingNumber,
  articleId: "a",
  drawingNumber,
  createdAt: "2026-12-01T00:00:00Z",
  revisions: revisions.map((r, i) => ({
    id: `${drawingNumber}-${i}`,
    drawingId: drawingNumber,
    revision: r.revision,
    comment: null,
    isActive: r.isActive,
    createdAt: "2026-12-01T00:00:00Z",
  })),
});

describe("activeDrawingsText", () => {
  it("names each drawing with its active revision", () => {
    expect(
      activeDrawingsText([
        drawing("R-3004", [
          { revision: "A", isActive: false },
          { revision: "B", isActive: true },
        ]),
        drawing("R-3004-SVETS", [{ revision: "A", isActive: false }]),
      ])
    ).toBe("R-3004 rev B, R-3004-SVETS (ingen aktiv revision)");
    expect(activeDrawingsText([])).toBeNull();
  });
});

describe("latestPreCalculation", () => {
  it("takes the newest saved pre-calculation with a quantity", () => {
    const calc = (id: string, type: "pre" | "post", quantity: string) => ({ id, type, quantity }) as CostCalculation;
    const list = [calc("post", "post", "10"), calc("zero", "pre", "0"), calc("pre-new", "pre", "5"), calc("pre-old", "pre", "1")];
    expect(latestPreCalculation(list)?.id).toBe("pre-new");
    expect(latestPreCalculation([calc("post", "post", "1")])).toBeNull();
  });
});

describe("articleTypesInTree", () => {
  const node = (type: BomTreeNode["type"], children: BomTreeNode[] = []): BomTreeNode => ({
    articleId: `id-${type}`,
    articleNumber: "1",
    name: "x",
    type,
    isPhantom: false,
    quantity: null,
    bomRowId: null,
    costingOnly: false,
    children,
  });

  it("lists the types in the tree once, Tillverkad first, then Köpt and Tjänst", () => {
    const tree = node("manufactured", [node("service"), node("manufactured", [node("purchased"), node("purchased")])]);
    expect(articleTypesInTree(tree)).toEqual(["manufactured", "purchased", "service"]);
  });

  it("leaves out types the tree does not have", () => {
    expect(articleTypesInTree(node("manufactured", [node("purchased")]))).toEqual(["manufactured", "purchased"]);
    expect(articleTypesInTree(node("manufactured"))).toEqual(["manufactured"]);
  });
});

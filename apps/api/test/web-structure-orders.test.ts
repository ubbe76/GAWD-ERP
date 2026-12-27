// Underartiklar on the forms, the handover to the TO card and the
// Strukturorder list (apps/web/lib/subOrders.ts, lib/structureOrders.ts).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { structureOrdersPreviewSchema, structureOrdersSchema } from "@navet/shared";
import * as sub from "../../web/lib/subOrders.js";
import * as web from "../../web/lib/structureOrders.js";

const source = (path: string) => readFileSync(fileURLToPath(new URL(`../../web/${path}`, import.meta.url)), "utf8");
const part = (componentType: "manufactured" | "purchased", more: { phantom?: boolean; costingOnly?: boolean } = {}) => ({
  componentType,
  componentIsPhantom: more.phantom ?? false,
  costingOnly: more.costingOnly ?? false,
});
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const row = (key: string, more: Partial<web.StructureOrderRow> = {}): web.StructureOrderRow => ({
  key,
  parentKey: null,
  level: 1,
  articleId: A,
  articleNumber: "100200",
  articleName: "Stativ",
  unitCode: "ST",
  quantity: 5,
  dueDate: "2030-03-04",
  late: false,
  needDate: "2030-03-05",
  onHand: 0,
  coveredBy: [],
  existing: null,
  skipped: false,
  underSkipped: false,
  ...more,
});
const made = (key: string, more: Partial<web.StructureOrderRow> = {}) =>
  row(key, { existing: { id: B, orderNumber: "TO-1050", status: "released" }, ...more });

describe("Underartiklar: what the form offers", () => {
  it("nothing without a structure, and a kalkylrad is not one", () => {
    expect(sub.subOrderOffer([], false)).toBeNull();
    expect(sub.subOrderOffer([part("manufactured", { costingOnly: true })], false)).toBeNull();
    expect(sub.effectiveSubOrders(null, "structure")).toBe("none");
  });

  it("Strukturorder needs something manufactured — a phantom may hide it, a beställningsvara is not known here", () => {
    expect(sub.subOrderOffer([part("purchased")], false)).toEqual({ made: false });
    expect(sub.subOrderOffer([part("purchased"), part("manufactured")], false)).toEqual({ made: true });
    expect(sub.subOrderOffer([part("purchased", { phantom: true })], false)).toEqual({ made: true });
    expect(sub.subOrderOffer([], true)).toEqual({ made: true });
    expect(sub.effectiveSubOrders({ made: false }, "structure")).toBe("supply");
    expect(sub.effectiveSubOrders({ made: true }, "structure")).toBe("structure");
    expect(sub.effectiveSubOrders({ made: false }, "none")).toBe("none");
  });

  it("Order på det som saknas is the default, and the three are named as the user chose them", () => {
    expect(sub.DEFAULT_SUB_ORDERS).toBe("supply");
    expect(sub.SUB_ORDER_CHOICES.map((c) => sub.SUB_ORDER_TEXTS[c].label)).toEqual(["Bara den här ordern", "Order på det som saknas", "Strukturorder"]);
  });

  it("both forms that create a TO show the choice and hand it over", () => {
    for (const path of ["components/manufacturing/NewManufacturingOrderForm.tsx", "components/sales/SalesOrderDetail.tsx"]) {
      expect(source(path)).toMatch(/<SubOrdersField state=\{subOrders\}/);
      expect(source(path)).toMatch(/stashSubOrders\((order|mo)\.id, subOrders\.choice\)/);
    }
    expect(source("components/manufacturing/SubOrdersField.tsx")).toMatch(/useCan\(\)\(\["tillverkning"\]\)/);
  });
});

describe("the handover to the TO card", () => {
  afterEach(() => vi.unstubAllGlobals());
  const storage = () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    });
    return kept;
  };

  it("is read once, per order, and Bara den här ordern leaves nothing", () => {
    const kept = storage();
    sub.stashSubOrders("a", "structure");
    sub.stashSubOrders("b", "none");
    expect(kept.size).toBe(1);
    expect(sub.takeSubOrders("b")).toBeNull();
    expect(sub.takeSubOrders("a")).toBe("structure");
    expect(sub.takeSubOrders("a")).toBeNull();
  });

  it("an unknown value or no storage opens nothing", () => {
    const kept = storage();
    kept.set("nav-sub-orders:a", "everything");
    expect(sub.takeSubOrders("a")).toBeNull();
    vi.unstubAllGlobals();
    expect(() => sub.stashSubOrders("a", "supply")).not.toThrow();
    expect(sub.takeSubOrders("a")).toBeNull();
  });

  it("the card opens the list by itself: Order på det som saknas only when there is something in it", () => {
    const card = source("components/manufacturing/ManufacturingOrderDetail.tsx");
    expect(card).toMatch(/const asked = takeSubOrders\(order\.id\);\s+if \(asked\) setSubOrders\(asked\);/);
    expect(card).toMatch(/if \(supplyHasContent\(preview\)\)/);
    expect(card).toMatch(/if \(subOrders === "structure" && canEditLines\) setStructureOpen\("created"\)/);
  });
});

describe("Strukturorder: the choices and what is sent", () => {
  it("sends the rows left out and the changed quantities, and nothing for a row put back or a number that cannot be read", () => {
    const edits = { [A]: { skip: true }, [B]: { quantity: "7.5" }, "a": { skip: false }, "b": { quantity: "" }, "c": { quantity: "0" }, "d": { skip: true, quantity: "" } };
    expect(web.structureChoices(edits)).toEqual([{ key: A, skip: true }, { key: B, quantity: 7.5 }, { key: "d", skip: true }]);
    expect(structureOrdersPreviewSchema.safeParse({ choices: web.structureChoices({ [A]: { skip: true }, [`${A}/${B}`]: { quantity: "7.5" } }) }).success).toBe(true);
  });

  it("the payload is the rows that were shown with an order to make", () => {
    const rows = [row(A), row(`${A}/${B}`, { parentKey: A, level: 2, quantity: 10 }), row(B, { skipped: true }), row(`${B}/${A}`, { parentKey: B, underSkipped: true }), made(`mo:${B}`)];
    const body = web.structureOrdersPayload({ rows }, { [B]: { skip: true } });
    expect(body).toEqual({ choices: [{ key: B, skip: true }], expected: [{ key: A, quantity: 5 }, { key: `${A}/${B}`, quantity: 10 }] });
    expect(structureOrdersSchema.safeParse(body).success).toBe(true);
  });

  it("a row left out takes what is under it with it, at any depth", () => {
    const rows = [row("a"), row("a/b", { parentKey: "a" }), row("a/b/c", { parentKey: "a/b" }), row("d")];
    const left = (key: string, edits: web.StructureEdits) => web.rowLeftOut(rows.find((r) => r.key === key)!, rows, edits);
    expect(left("a", { a: { skip: true } })).toBe("own");
    expect(left("a/b/c", { a: { skip: true } })).toBe("above");
    expect(left("d", { a: { skip: true } })).toBeNull();
    // Ticked away itself under one that is: the row above decides.
    expect(left("a/b", { a: { skip: true }, "a/b": { skip: true } })).toBe("above");
    expect(left("a/b", { a: { skip: false }, "a/b": { skip: true } })).toBe("own");
  });

  it("the create waits for a quantity that cannot be read, not for one on a row left out", () => {
    const rows = [row("a"), row("a/b", { parentKey: "a" })];
    expect(web.hasUnreadableQuantity(rows, { "a/b": { quantity: "" } })).toBe(true);
    expect(web.hasUnreadableQuantity(rows, { "a/b": { quantity: "0" } })).toBe(true);
    expect(web.hasUnreadableQuantity(rows, { a: { skip: true }, "a/b": { quantity: "" } })).toBe(false);
    expect(web.hasUnreadableQuantity(rows, { "a/b": { quantity: "3" } })).toBe(false);
  });

  it("says what the article's Avrundning makes of the typed quantity", () => {
    expect(web.roundedText(row("a", { quantity: 10 }), { a: { quantity: "7" } })).toBe("Avrundas till 10 ST");
    expect(web.roundedText(row("a", { quantity: 10 }), { a: { quantity: "10" } })).toBeNull();
    expect(web.roundedText(row("a", { quantity: 10 }), {})).toBeNull();
  });

  it("words the button, the stock and an empty list", () => {
    expect(web.structureButtonLabel(1)).toBe("Skapa 1 tillverkningsorder");
    expect(web.structureButtonLabel(5)).toBe("Skapa 5 tillverkningsordrar");
    expect(web.structureStockText({ onHand: 12, unitCode: "ST" })).toBe("12 ST i lager");
    expect(web.structureStockText({ onHand: 0, unitCode: "ST" })).toBe("Inget i lager");
    expect(web.structureEmptyText({ rows: [] })).toBe("Strukturen har inga tillverkade artiklar att skapa ordrar för.");
    expect(web.structureEmptyText({ rows: [made("mo:a")] })).toBe("Alla tillverkade artiklar i strukturen har redan en tillverkningsorder.");
    expect(web.structureEmptyText({ rows: [made("mo:a"), row("b")] })).toBeNull();
  });

  it("the dialog adopts a 409's list, and never creates from a list that is being worked out", () => {
    const dialog = source("components/manufacturing/StructureOrdersDialog.tsx");
    expect(dialog).toMatch(/body\?\.code === "structure-orders-changed" && body\.result/);
    expect(dialog).toMatch(/disabled=\{pending \|\| reading \|\| unreadable \|\| answer\.count === 0\}/);
    expect(dialog).toMatch(/if \(mine !== sequence\.current\) return;/);
  });
});

describe("Hör till", () => {
  it("is on the card and in the list", () => {
    expect(source("components/manufacturing/ManufacturingOrderDetail.tsx")).toMatch(/Hör till:/);
    expect(source("components/manufacturing/ManufacturingOrdersPageClient.tsx")).toMatch(/Hör till \{order\.parentOrder\.orderNumber\}/);
  });
});

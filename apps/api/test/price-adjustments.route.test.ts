import type { InjectOptions } from "fastify";
import type { z } from "zod";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  articleGroups,
  articleSalesPriceHistory,
  articleStandardCostHistory,
  articleSupplierPriceBreaks,
  articleSupplierPriceHistory,
  articleSuppliers,
  articles,
  auditLog,
  customerPrices,
  customers,
  db,
  permissionGroups,
  priceAdjustmentRows,
  priceAdjustments,
  priceListRows,
  priceLists,
  suppliers,
  users,
} from "@navet/db";
import {
  createPriceAdjustmentSchema,
  PRICE_ADJUSTMENT_KINDS,
  PRICE_ADJUSTMENT_MAX_ROWS,
  previewPriceAdjustmentSchema,
  type PriceAdjustmentKind,
} from "@navet/shared";
import { buildApp } from "../src/app.js";
import { getOrCreateDefaultUnitId } from "../src/modules/article/repository/default-unit.js";
import { writeStandardCostInTx } from "../src/modules/article/repository/article.repository.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createPriceAdjustmentService } from "../src/modules/price-adjustment/service/price-adjustment.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { addDays, stockholmToday } from "../src/modules/system/service/delivery-days.js";
import { parsed } from "./helpers/parsed.js";

// Prisjustering i bulk through the real app: the preview, the save with its
// stale check, the status flow (planned → applied | cancelled, applied →
// undone), "manuellt vinner" on apply and undo, the staffel, the currencies,
// the permission per price kind, Endast läsning, the histories and the
// background job. All data made up.

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const PASSWORD = "correcthorsebattery";
const RESET = async () => {
  await db.execute(
    sql`TRUNCATE price_adjustments, price_list_rows, price_lists, customer_prices, customers, article_suppliers, suppliers, articles, article_groups, audit_log, users CASCADE`
  );
  await db.execute(sql`DELETE FROM permission_groups WHERE code LIKE 'PJ%'`);
  await db.execute(sql`UPDATE number_series SET next_number = 1001 WHERE key = 'price_adjustment'`);
};

let app: ReturnType<typeof buildApp>;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
});
beforeEach(RESET);
afterAll(async () => {
  await app.close();
  await RESET();
});

async function userWith(permissions: string[] | "admin", name: string, readOnly = false) {
  const email = `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`;
  if (permissions === "admin") {
    await authService.createUser({ email, password: PASSWORD, name, role: "admin" });
  } else {
    const [group] = await db
      .insert(permissionGroups)
      .values({ code: `PJ${crypto.randomUUID().slice(0, 6)}`, name: `${name} ${crypto.randomUUID().slice(0, 4)}`, permissions })
      .returning();
    await authService.createUser({ email, password: PASSWORD, name, role: "user", permissionGroupId: group!.id, readOnly });
  }
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  const cookie = `session=${res.cookies.find((c) => c.name === "session")!.value}`;
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  return { id: row!.id, ...api(cookie) };
}

function api(cookie: string) {
  return {
    get: (url: string) => app.inject({ method: "GET", url: `/api/v1${url}`, headers: { cookie } }),
    post: (url: string, payload?: InjectOptions["payload"]) => app.inject({ method: "POST", url: `/api/v1${url}`, headers: { cookie }, payload }),
  };
}
type Api = ReturnType<typeof api>;

const today = stockholmToday();
const tomorrow = addDays(today, 1);

// Two suppliers (SEK and EUR), two articles with a catalog, price lists in
// two currencies and customer prices in two.
async function seed() {
  const unitId = await getOrCreateDefaultUnitId(db);
  const [plate, fasteners] = await db
    .insert(articleGroups)
    .values([
      { code: "10", name: "Plåt" },
      { code: "20", name: "Fästelement" },
    ])
    .returning();
  const [steel, bolts] = await db
    .insert(suppliers)
    .values([
      { supplierNumber: "L-1", name: "Exempel Stål AB" },
      { supplierNumber: "L-2", name: "Exempel Bolzen GmbH", currency: "EUR" },
    ])
    .returning();
  const [sheet, bolt, old] = await db
    .insert(articles)
    .values([
      { articleNumber: "A-100", name: "Plåt 2 mm", type: "purchased", unitId, groupId: plate!.id, standardCost: "10", salesPrice: "20" },
      { articleNumber: "A-200", name: "Bult M8", type: "purchased", unitId, groupId: fasteners!.id, standardCost: "1.2345", salesPrice: "199.5" },
      { articleNumber: "A-300", name: "Utgången", type: "manufactured", unitId, standardCost: "50", salesPrice: "80", active: false },
    ])
    .returning();
  const [sheetSteel, sheetBolts, boltSteel] = await db
    .insert(articleSuppliers)
    .values([
      { articleId: sheet!.id, supplierId: steel!.id, price: "8", currency: "SEK", isPrimary: true },
      { articleId: sheet!.id, supplierId: bolts!.id, price: "1.5", currency: "EUR" },
      // No price: never in a selection.
      { articleId: bolt!.id, supplierId: steel!.id, price: null, currency: "SEK", isPrimary: true },
    ])
    .returning();
  await db.insert(articleSupplierPriceBreaks).values([
    { articleSupplierId: sheetSteel!.id, fromQuantity: "10", price: "7" },
    { articleSupplierId: sheetSteel!.id, fromQuantity: "100", price: "6" },
  ]);
  const [listSek, listEur] = await db
    .insert(priceLists)
    .values([
      { code: "STD", name: "Standard" },
      { code: "EXP", name: "Export", currency: "EUR" },
    ])
    .returning();
  await db.insert(priceListRows).values([
    { priceListId: listSek!.id, articleId: sheet!.id, fromQuantity: "1", unitPrice: "25" },
    { priceListId: listSek!.id, articleId: sheet!.id, fromQuantity: "10", unitPrice: "22" },
    { priceListId: listEur!.id, articleId: sheet!.id, fromQuantity: "1", unitPrice: "3" },
  ]);
  const [kund, kunde] = await db
    .insert(customers)
    .values([
      { customerNumber: "K-1", name: "Exempel Kök AB" },
      { customerNumber: "K-2", name: "Beispiel Küchen GmbH", currency: "EUR" },
    ])
    .returning();
  await db.insert(customerPrices).values([
    { customerId: kund!.id, articleId: sheet!.id, fromQuantity: "1", unitPrice: "18" },
    // A discount rule and a varugrupp rule: never adjusted.
    { customerId: kund!.id, articleId: bolt!.id, fromQuantity: "1", discountPercent: "10" },
    { customerId: kund!.id, articleGroupId: plate!.id, fromQuantity: "1", unitPrice: "17" },
    { customerId: kunde!.id, articleId: sheet!.id, fromQuantity: "1", unitPrice: "2" },
  ]);
  return {
    plate: plate!,
    fasteners: fasteners!,
    steel: steel!,
    bolts: bolts!,
    sheet: sheet!,
    bolt: bolt!,
    old: old!,
    sheetSteel: sheetSteel!,
    sheetBolts: sheetBolts!,
    boltSteel: boltSteel!,
    listSek: listSek!,
    listEur: listEur!,
    kund: kund!,
    kunde: kunde!,
  };
}

type PreviewRow = { key: string; articleNumber: string; partner: string | null; fromQuantity: number; currency: string; oldPrice: number; newPrice: number; problem: string | null; alreadyPlanned: boolean };
type Change = z.input<typeof previewPriceAdjustmentSchema>;

async function preview(client: Api, change: Change) {
  const res = await client.post("/price-adjustments/preview", change);
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as { rows: PreviewRow[]; currencies: string[]; alreadyPlannedCount: number };
}

// Previews and saves every row (or the ones `keep` lets through).
async function save(client: Api, change: Change, validFrom: string, keep: (row: PreviewRow) => boolean = () => true) {
  const rows = (await preview(client, change)).rows.filter(keep).map((r) => ({ key: r.key, oldPrice: r.oldPrice }));
  return client.post("/price-adjustments", { ...change, validFrom, rows });
}

const supplierPrices = async (articleSupplierId: string) => {
  const [row] = await db.select({ price: articleSuppliers.price }).from(articleSuppliers).where(eq(articleSuppliers.id, articleSupplierId));
  const breaks = await db
    .select({ fromQuantity: articleSupplierPriceBreaks.fromQuantity, price: articleSupplierPriceBreaks.price })
    .from(articleSupplierPriceBreaks)
    .where(eq(articleSupplierPriceBreaks.articleSupplierId, articleSupplierId))
    .orderBy(asc(articleSupplierPriceBreaks.fromQuantity));
  return [Number(row!.price), ...breaks.map((b) => Number(b.price))];
};
const articlePrices = async (id: string) => {
  const [row] = await db.select({ standardCost: articles.standardCost, salesPrice: articles.salesPrice }).from(articles).where(eq(articles.id, id));
  return { standardCost: Number(row!.standardCost), salesPrice: Number(row!.salesPrice) };
};
const auditActions = async () =>
  (await db.select({ id: auditLog.entityId, action: auditLog.action }).from(auditLog).where(eq(auditLog.entityType, "price_adjustment")).orderBy(asc(auditLog.createdAt), asc(auditLog.id))).map(
    (r) => `${r.id} ${r.action}`
  );

const steelPlus10 = (s: { steel: { id: string } }): Change => ({
  kind: "supplier",
  selection: { supplierId: s.steel.id },
  method: "percent",
  value: 10,
  rounding: "cent",
});

describe("the preview", () => {
  it("shows the supplier's prices with the staffel, each price adjusted and rounded by itself", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const result = await preview(admin, steelPlus10(s));
    expect(result.currencies).toEqual(["SEK"]);
    expect(result.alreadyPlannedCount).toBe(0);
    expect(result.rows.map((r) => [r.articleNumber, r.partner, r.fromQuantity, r.oldPrice, r.newPrice, r.problem])).toEqual([
      ["A-100", "Exempel Stål AB", 1, 8, 8.8, null],
      ["A-100", "Exempel Stål AB", 10, 7, 7.7, null],
      ["A-100", "Exempel Stål AB", 100, 6, 6.6, null],
    ]);
    expect(result.rows.map((r) => r.key)).toEqual([`${s.sheetSteel.id}:1`, `${s.sheetSteel.id}:10`, `${s.sheetSteel.id}:100`]);
    // Nothing is written by a preview.
    expect(await db.select().from(priceAdjustments)).toEqual([]);
  });

  it("selects by kind: standard and sales prices per article, price lists and customer prices", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const change = (kind: PriceAdjustmentKind, selection: Change["selection"] = {}): Change => ({ kind, selection, method: "percent", value: 0, rounding: "none" });
    const numbers = (rows: PreviewRow[]) => rows.map((r) => `${r.articleNumber} ${r.partner ?? "-"} ${r.fromQuantity} ${r.oldPrice} ${r.currency}`);

    // Bara aktiva artiklar is on unless turned off.
    expect(numbers((await preview(admin, change("standard"))).rows)).toEqual(["A-100 - 1 10 SEK", "A-200 - 1 1.2345 SEK"]);
    expect(numbers((await preview(admin, change("standard", { activeOnly: false }))).rows)).toHaveLength(3);
    expect(numbers((await preview(admin, change("sales", { articleGroupIds: [s.fasteners.id] }))).rows)).toEqual(["A-200 - 1 199.5 SEK"]);
    expect(numbers((await preview(admin, change("sales", { articleTypes: ["manufactured"], activeOnly: false }))).rows)).toEqual(["A-300 - 1 80 SEK"]);
    expect(numbers((await preview(admin, change("sales", { search: "bult" }))).rows)).toEqual(["A-200 - 1 199.5 SEK"]);
    // Leverantör on the other kinds = the article's huvudleverantör.
    expect(numbers((await preview(admin, change("standard", { supplierId: s.steel.id }))).rows)).toHaveLength(2);
    expect(numbers((await preview(admin, change("standard", { supplierId: s.bolts.id }))).rows)).toEqual([]);

    expect(numbers((await preview(admin, change("price_list"))).rows)).toEqual([
      "A-100 Export 1 3 EUR",
      "A-100 Standard 1 25 SEK",
      "A-100 Standard 10 22 SEK",
    ]);
    expect(numbers((await preview(admin, change("price_list", { priceListId: s.listEur.id }))).rows)).toEqual(["A-100 Export 1 3 EUR"]);
    expect(numbers((await preview(admin, change("price_list", { currency: "sek" }))).rows)).toHaveLength(2);

    // Only rules on an article with a price — not the discount, not the varugrupp rule.
    expect(numbers((await preview(admin, change("customer"))).rows)).toEqual(["A-100 Beispiel Küchen GmbH 1 2 EUR", "A-100 Exempel Kök AB 1 18 SEK"]);
    expect(numbers((await preview(admin, change("customer", { customerId: s.kund.id }))).rows)).toEqual(["A-100 Exempel Kök AB 1 18 SEK"]);
  });

  it("refuses an amount over several currencies, and takes it with a currency chosen", async () => {
    await seed();
    const admin = await userWith("admin", "Admin");
    const change: Change = { kind: "supplier", selection: {}, method: "amount", value: 1, rounding: "none" };
    const mixed = await admin.post("/price-adjustments/preview", change);
    expect(mixed.statusCode).toBe(400);
    expect(mixed.json()).toMatchObject({ code: "price-adjustment-mixed-currencies", currencies: ["EUR", "SEK"] });
    // A percentage works across currencies.
    expect((await preview(admin, { ...change, method: "percent" })).currencies).toEqual(["EUR", "SEK"]);
    const eur = await preview(admin, { ...change, selection: { currency: "EUR" } });
    expect(eur.rows.map((r) => [r.oldPrice, r.newPrice, r.currency])).toEqual([[1.5, 2.5, "EUR"]]);
    // The save is refused the same way.
    const saved = await admin.post("/price-adjustments", { ...change, validFrom: today, rows: [{ key: eur.rows[0]!.key, oldPrice: 1.5 }] });
    expect(saved.statusCode).toBe(400);
    expect(saved.json().code).toBe("price-adjustment-mixed-currencies");
  });

  it("marks a price that would be negative, and the save refuses that row", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const change: Change = { kind: "supplier", selection: { supplierId: s.steel.id }, method: "amount", value: -6.5, rounding: "none" };
    const result = await preview(admin, change);
    expect(result.rows.map((r) => [r.fromQuantity, r.newPrice, r.problem])).toEqual([
      [1, 1.5, null],
      [10, 0.5, null],
      [100, -0.5, "negative"],
    ]);
    const refused = await save(admin, change, today);
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({ code: "price-adjustment-invalid-price", keys: [`${s.sheetSteel.id}:100`] });
    expect(await db.select().from(priceAdjustments)).toEqual([]);
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8, 7, 6]);

    const saved = await save(admin, change, today, (r) => r.problem === null);
    expect(saved.statusCode).toBe(201);
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([1.5, 0.5, 6]);
  });

  it("refuses a selection with more prices than an adjustment may hold", async () => {
    const unitId = await getOrCreateDefaultUnitId(db);
    const admin = await userWith("admin", "Admin");
    const many = Array.from({ length: PRICE_ADJUSTMENT_MAX_ROWS + 1 }, (_, i) => ({
      articleNumber: `M-${String(i).padStart(5, "0")}`,
      name: `Massartikel ${i}`,
      type: "purchased" as const,
      unitId,
      salesPrice: "10",
    }));
    for (let i = 0; i < many.length; i += 1000) await db.insert(articles).values(many.slice(i, i + 1000));
    const change: Change = { kind: "sales", selection: {}, method: "percent", value: 5, rounding: "none" };
    const res = await admin.post("/price-adjustments/preview", change);
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: "price-adjustment-too-many", max: PRICE_ADJUSTMENT_MAX_ROWS });
    // Narrowed down it goes through.
    expect((await preview(admin, { ...change, selection: { search: "M-0000" } })).rows).toHaveLength(10);
  });

  it("validates the change", async () => {
    await seed();
    const admin = await userWith("admin", "Admin");
    const base = { kind: "sales", selection: {}, method: "percent", rounding: "none" };
    for (const value of [-100, 1000.01, "", null]) {
      const res = await admin.post("/price-adjustments/preview", { ...base, value });
      expect(res.statusCode, String(value)).toBe(400);
      expect(res.json().code).toBe("validation-failed");
    }
    expect((await admin.post("/price-adjustments/preview", { ...base, value: -99.99 })).statusCode).toBe(200);
    expect((await admin.post("/price-adjustments/preview", { ...base, value: 1000 })).statusCode).toBe(200);
    expect((await admin.post("/price-adjustments/preview", { ...base, method: "amount", value: 1e11 })).statusCode).toBe(400);
    expect((await admin.post("/price-adjustments/preview", { ...base, kind: "freight", value: 1 })).statusCode).toBe(400);
    expect((await admin.post("/price-adjustments", { ...base, value: 1, validFrom: today, rows: [] })).statusCode).toBe(400);
  });
});

describe("the status flow", () => {
  it("applies at once when Gäller från is today, and Ångra puts the prices back", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const historyBefore = (await db.select().from(articleSupplierPriceHistory)).length;

    const created = await save(admin, steelPlus10(s), today);
    expect(created.statusCode, created.body).toBe(201);
    const adjustment = created.json();
    expect(adjustment).toMatchObject({
      number: "PJ-1001",
      kind: "supplier",
      method: "percent",
      value: 10,
      rounding: "cent",
      validFrom: today,
      status: "applied",
      selection: { supplierId: s.steel.id, activeOnly: true },
      selectionNames: { supplier: "Exempel Stål AB", articleGroups: [], articleCode: null, priceList: null, customer: null },
      createdBy: admin.id,
      createdByName: "Admin",
      appliedBy: admin.id,
      rowCount: 3,
      counts: { pending: 0, applied: 3, skipped: 0, undone: 0, undoSkipped: 0 },
    });
    expect(adjustment.appliedAt).not.toBeNull();
    expect(adjustment.rows.map((r: { fromQuantity: number; oldPrice: number; newPrice: number; outcome: string; reason: string | null }) => [r.fromQuantity, r.oldPrice, r.newPrice, r.outcome, r.reason])).toEqual([
      [1, 8, 8.8, "applied", null],
      [10, 7, 7.7, "applied", null],
      [100, 6, 6.6, "applied", null],
    ]);
    // The staffel followed.
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8.8, 7.7, 6.6]);
    // The other supplier's row was not in the selection.
    expect(await supplierPrices(s.sheetBolts.id)).toEqual([1.5]);
    // The catalog's deferred triggers took one snapshot at commit.
    const history = await db.select().from(articleSupplierPriceHistory).orderBy(asc(articleSupplierPriceHistory.validFrom));
    expect(history).toHaveLength(historyBefore + 1);
    expect(Number(history.at(-1)!.price)).toBe(8.8);
    expect(history.at(-1)!.priceBreaks).toEqual([
      { fromQuantity: 10, price: 7.7 },
      { fromQuantity: 100, price: 6.6 },
    ]);

    // An applied adjustment is neither cancelled nor applied again.
    for (const action of ["cancel", "apply"]) {
      const res = await admin.post(`/price-adjustments/${adjustment.id}/${action}`);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: "price-adjustment-not-planned", status: "applied" });
    }

    const undone = await admin.post(`/price-adjustments/${adjustment.id}/undo`);
    expect(undone.statusCode, undone.body).toBe(200);
    expect(undone.json()).toMatchObject({ status: "undone", undoneBy: admin.id, counts: { pending: 0, applied: 0, skipped: 0, undone: 3, undoSkipped: 0 } });
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8, 7, 6]);

    const again = await admin.post(`/price-adjustments/${adjustment.id}/undo`);
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ code: "price-adjustment-not-applied", status: "undone" });

    expect(await auditActions()).toEqual(["PJ-1001 created", "PJ-1001 applied", "PJ-1001 undone"]);
    const [appliedEntry] = await db.select().from(auditLog).where(and(eq(auditLog.entityType, "price_adjustment"), eq(auditLog.action, "applied")));
    expect(appliedEntry!.detail).toMatchObject({ applied: 3, skipped: 0 });
  });

  it("plans a later day, and a planned adjustment is cancelled without touching a price", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const created = await save(admin, steelPlus10(s), tomorrow);
    expect(created.statusCode).toBe(201);
    const adjustment = created.json();
    expect(adjustment).toMatchObject({ status: "planned", appliedAt: null, counts: { pending: 3, applied: 0 } });
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8, 7, 6]);

    // Another adjustment over the same prices is warned about.
    const overlap = await preview(admin, { ...steelPlus10(s), selection: {} });
    expect(overlap.alreadyPlannedCount).toBe(3);
    expect(overlap.rows.map((r) => r.alreadyPlanned)).toEqual([false, true, true, true]);
    // … only for the same kind: a standard price has its own key space.
    expect((await preview(admin, { kind: "standard", selection: {}, method: "percent", value: 1, rounding: "none" })).alreadyPlannedCount).toBe(0);

    const undo = await admin.post(`/price-adjustments/${adjustment.id}/undo`);
    expect(undo.statusCode).toBe(409);
    expect(undo.json().code).toBe("price-adjustment-not-applied");

    const cancelled = await admin.post(`/price-adjustments/${adjustment.id}/cancel`);
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json()).toMatchObject({ status: "cancelled", cancelledBy: admin.id, counts: { pending: 3 } });
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8, 7, 6]);
    expect((await preview(admin, steelPlus10(s))).alreadyPlannedCount).toBe(0);

    for (const action of ["cancel", "apply"]) {
      const res = await admin.post(`/price-adjustments/${adjustment.id}/${action}`);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ code: "price-adjustment-not-planned", status: "cancelled" });
    }
    expect(await auditActions()).toEqual(["PJ-1001 created", "PJ-1001 cancelled"]);
  });

  it("Genomför nu applies a planned adjustment; a price changed meanwhile is skipped, and one changed afterwards is not undone", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const adjustment = (await save(admin, steelPlus10(s), tomorrow)).json();

    // Between planning and applying: the base price is changed by hand and
    // the 100 step is removed.
    await db.update(articleSuppliers).set({ price: "9" }).where(eq(articleSuppliers.id, s.sheetSteel.id));
    await db
      .delete(articleSupplierPriceBreaks)
      .where(and(eq(articleSupplierPriceBreaks.articleSupplierId, s.sheetSteel.id), eq(articleSupplierPriceBreaks.fromQuantity, "100")));

    const applied = await admin.post(`/price-adjustments/${adjustment.id}/apply`);
    expect(applied.statusCode, applied.body).toBe(200);
    expect(applied.json()).toMatchObject({ status: "applied", appliedBy: admin.id, counts: { pending: 0, applied: 1, skipped: 2 } });
    expect(applied.json().rows.map((r: { fromQuantity: number; outcome: string; reason: string | null }) => [r.fromQuantity, r.outcome, r.reason])).toEqual([
      [1, "skipped", "changed"],
      [10, "applied", null],
      [100, "skipped", "removed"],
    ]);
    // Manuellt vinner: 9 stays, only the 10 step was written.
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([9, 7.7]);

    // After applying: the applied step is changed by hand.
    await db
      .update(articleSupplierPriceBreaks)
      .set({ price: "7.5" })
      .where(and(eq(articleSupplierPriceBreaks.articleSupplierId, s.sheetSteel.id), eq(articleSupplierPriceBreaks.fromQuantity, "10")));
    const undone = await admin.post(`/price-adjustments/${adjustment.id}/undo`);
    expect(undone.statusCode).toBe(200);
    expect(undone.json()).toMatchObject({ status: "undone", counts: { pending: 0, applied: 0, skipped: 2, undone: 0, undoSkipped: 1 } });
    expect(undone.json().rows.map((r: { fromQuantity: number; outcome: string; reason: string | null }) => [r.fromQuantity, r.outcome, r.reason])).toEqual([
      [1, "skipped", "changed"],
      [10, "undo_skipped", "changed"],
      [100, "skipped", "removed"],
    ]);
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([9, 7.5]);

    const entries = await db.select().from(auditLog).where(eq(auditLog.entityType, "price_adjustment")).orderBy(asc(auditLog.createdAt), asc(auditLog.id));
    expect(entries.map((e) => [e.action, e.detail])).toMatchObject([
      ["created", { kind: "supplier", rows: 3, validFrom: tomorrow }],
      ["applied", { applied: 1, skipped: 2, changed: 1, removed: 1, early: true }],
      ["undone", { undone: 0, skipped: 1, changed: 1, removed: 0 }],
    ]);
  });

  it("a staffel replaced as a set keeps its key: the same step with the same price is still adjusted", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const adjustment = (await save(admin, steelPlus10(s), tomorrow)).json();
    // The catalog's writer replaces the staffel (delete + insert): new row ids.
    await db.delete(articleSupplierPriceBreaks).where(eq(articleSupplierPriceBreaks.articleSupplierId, s.sheetSteel.id));
    await db.insert(articleSupplierPriceBreaks).values([
      { articleSupplierId: s.sheetSteel.id, fromQuantity: "10.0000", price: "7.0000" },
      { articleSupplierId: s.sheetSteel.id, fromQuantity: "100", price: "5" },
    ]);
    const applied = (await admin.post(`/price-adjustments/${adjustment.id}/apply`)).json();
    expect(applied.counts).toMatchObject({ applied: 2, skipped: 1 });
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8.8, 7.7, 5]);
  });

  it("answers 409 with a fresh preview when a chosen price is no longer the previewed one, and writes nothing", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const change = steelPlus10(s);
    const rows = (await preview(admin, change)).rows.map((r) => ({ key: r.key, oldPrice: r.oldPrice }));
    await db.update(articleSuppliers).set({ price: "8.5" }).where(eq(articleSuppliers.id, s.sheetSteel.id));

    const stale = await admin.post("/price-adjustments", { ...change, validFrom: today, rows });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().code).toBe("price-adjustment-stale");
    expect(stale.json().preview.rows.map((r: PreviewRow) => [r.fromQuantity, r.oldPrice, r.newPrice])).toEqual([
      [1, 8.5, 9.35],
      [10, 7, 7.7],
      [100, 6, 6.6],
    ]);
    expect(await db.select().from(priceAdjustments)).toEqual([]);
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8.5, 7, 6]);
    // No PJ number was burnt.
    const fresh = stale.json().preview.rows.map((r: PreviewRow) => ({ key: r.key, oldPrice: r.oldPrice }));
    const saved = await admin.post("/price-adjustments", { ...change, validFrom: today, rows: fresh });
    expect(saved.statusCode).toBe(201);
    expect(saved.json().number).toBe("PJ-1001");

    // A key that is not in the selection (any more) is stale too.
    const unknown = await admin.post("/price-adjustments", { ...change, validFrom: today, rows: [{ key: `${s.sheetBolts.id}:1`, oldPrice: 1.5 }] });
    expect(unknown.statusCode).toBe(409);
    expect(unknown.json().code).toBe("price-adjustment-stale");
  });

  it("refuses a day before today, an unknown adjustment and a malformed id", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const past = await save(admin, steelPlus10(s), addDays(today, -1));
    expect(past.statusCode).toBe(400);
    expect(past.json().code).toBe("price-adjustment-date-in-past");
    const unknown = "11111111-1111-4111-8111-111111111111";
    expect((await admin.get(`/price-adjustments/${unknown}`)).json().code).toBe("price-adjustment-not-found");
    for (const action of ["apply", "cancel", "undo"]) {
      const res = await admin.post(`/price-adjustments/${unknown}/${action}`);
      expect(res.statusCode).toBe(404);
    }
    expect((await admin.get("/price-adjustments/preview")).statusCode).toBe(400);
  });
});

describe("Egen ändring", () => {
  type SavedRow = { fromQuantity: number; oldPrice: number; newPrice: number; ownValue: number | null; outcome: string };
  const rowsOf = (adjustment: { rows: SavedRow[] }) => adjustment.rows.map((r) => [r.fromQuantity, r.oldPrice, r.newPrice, r.ownValue, r.outcome]);

  it("a row's own percentage gives its new price with the adjustment's rounding, is kept on the row and undone like the others", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const change = steelPlus10(s);
    const rows = (await preview(admin, change)).rows.map((r) => ({
      key: r.key,
      oldPrice: r.oldPrice,
      // 7 + 5 % = 7.35; 6 − 33.333 % = 4.00002 ⇒ 4 (öre); the base price
      // takes its own value 10, the adjustment's — no own change.
      ...(r.fromQuantity === 10 ? { value: 5 } : r.fromQuantity === 100 ? { value: -33.333 } : { value: 10 }),
    }));
    const created = await admin.post("/price-adjustments", { ...change, validFrom: today, rows });
    expect(created.statusCode, created.body).toBe(201);
    const adjustment = created.json();
    expect(rowsOf(adjustment)).toEqual([
      [1, 8, 8.8, null, "applied"],
      [10, 7, 7.35, 5, "applied"],
      [100, 6, 4, -33.333, "applied"],
    ]);
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8.8, 7.35, 4]);
    const [createdEntry] = await db.select().from(auditLog).where(and(eq(auditLog.entityType, "price_adjustment"), eq(auditLog.action, "created")));
    expect(createdEntry!.detail).toMatchObject({ rows: 3, ownValueRows: 2 });

    const read = await admin.get(`/price-adjustments/${adjustment.id}`);
    expect(rowsOf(read.json())).toEqual(rowsOf(adjustment));

    const undone = await admin.post(`/price-adjustments/${adjustment.id}/undo`);
    expect(undone.statusCode, undone.body).toBe(200);
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8, 7, 6]);
  });

  it("a planned adjustment keeps the own price it was saved with until Genomför nu", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const change: Change = { kind: "sales", selection: { search: "A-" }, method: "amount", value: 5, rounding: "unit" };
    const rows = (await preview(admin, change)).rows.map((r) => ({ key: r.key, oldPrice: r.oldPrice, ...(r.articleNumber === "A-200" ? { value: 0.4 } : {}) }));
    expect(rows).toHaveLength(2);
    const created = await admin.post("/price-adjustments", { ...change, validFrom: tomorrow, rows });
    expect(created.statusCode, created.body).toBe(201);
    // 20 + 5 = 25; 199.5 + 0.4 = 199.9 ⇒ 200 (hela kronor).
    expect(rowsOf(created.json())).toEqual([
      [1, 20, 25, null, "pending"],
      [1, 199.5, 200, 0.4, "pending"],
    ]);
    expect((await articlePrices(s.bolt.id)).salesPrice).toBe(199.5);
    const applied = await admin.post(`/price-adjustments/${created.json().id}/apply`);
    expect(applied.statusCode, applied.body).toBe(200);
    expect((await articlePrices(s.sheet.id)).salesPrice).toBe(25);
    expect((await articlePrices(s.bolt.id)).salesPrice).toBe(200);
  });

  it("an own change may make a row saveable that the adjustment's would not, or one unsaveable", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const change: Change = { kind: "supplier", selection: { supplierId: s.steel.id }, method: "amount", value: -6.5, rounding: "none" };
    const previewed = (await preview(admin, change)).rows;
    expect(previewed.find((r) => r.fromQuantity === 100)!.problem).toBe("negative");
    const keyOf = (q: number) => previewed.find((r) => r.fromQuantity === q)!.key;

    // −7 on the base price: 8 − 7 = 1; −7 on the 10 step: 7 − 7 = 0; −8 ⇒ negative.
    const refused = await admin.post("/price-adjustments", {
      ...change,
      validFrom: today,
      rows: [
        { key: keyOf(1), oldPrice: 8, value: -7 },
        { key: keyOf(10), oldPrice: 7, value: -8 },
      ],
    });
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({ code: "price-adjustment-invalid-price", keys: [keyOf(10)] });
    expect(await db.select().from(priceAdjustments)).toEqual([]);

    // The step the adjustment's −6,50 made negative is saved with its own −1.
    const saved = await admin.post("/price-adjustments", {
      ...change,
      validFrom: today,
      rows: previewed.map((r) => ({ key: r.key, oldPrice: r.oldPrice, ...(r.fromQuantity === 100 ? { value: -1 } : {}) })),
    });
    expect(saved.statusCode, saved.body).toBe(201);
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([1.5, 0.5, 5]);
  });

  it("validates a row's own percentage with the adjustment's limits", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const change = steelPlus10(s);
    const [first] = (await preview(admin, change)).rows;
    for (const value of [-100, 1000.01, ""]) {
      const res = await admin.post("/price-adjustments", { ...change, validFrom: today, rows: [{ key: first!.key, oldPrice: first!.oldPrice, value }] });
      expect(res.statusCode, String(value)).toBe(400);
      expect(res.json().code).toBe("validation-failed");
    }
    // null is no own change.
    const plain = await admin.post("/price-adjustments", { ...change, validFrom: today, rows: [{ key: first!.key, oldPrice: first!.oldPrice, value: null }] });
    expect(plain.statusCode, plain.body).toBe(201);
    expect(rowsOf(plain.json())).toEqual([[1, 8, 8.8, null, "applied"]]);
  });
});

describe("the price kinds and their histories", () => {
  it("standard price: through the article's own writer, with a history row; Ångra writes one more", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const change: Change = { kind: "standard", selection: {}, method: "percent", value: 10, rounding: "none" };
    const adjustment = (await save(admin, change, today)).json();
    expect(adjustment.rows.map((r: { articleNumber: string; oldPrice: number; newPrice: number; currency: string; partnerName: string | null }) => [r.articleNumber, r.oldPrice, r.newPrice, r.currency, r.partnerName])).toEqual([
      ["A-100", 10, 11, "SEK", null],
      ["A-200", 1.2345, 1.358, "SEK", null],
    ]);
    expect(await articlePrices(s.sheet.id)).toEqual({ standardCost: 11, salesPrice: 20 });
    expect((await articlePrices(s.bolt.id)).standardCost).toBe(1.358);
    expect((await articlePrices(s.old.id)).standardCost).toBe(50);
    const history = () => db.select().from(articleStandardCostHistory).where(eq(articleStandardCostHistory.articleId, s.sheet.id)).orderBy(asc(articleStandardCostHistory.validFrom));
    expect((await history()).map((h) => Number(h.cost))).toEqual([11]);

    await admin.post(`/price-adjustments/${adjustment.id}/undo`);
    expect((await articlePrices(s.sheet.id)).standardCost).toBe(10);
    expect((await history()).map((h) => Number(h.cost))).toEqual([11, 10]);
  });

  it("sales price: the trigger writes the history", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const before = (await db.select().from(articleSalesPriceHistory).where(eq(articleSalesPriceHistory.articleId, s.bolt.id))).length;
    const change: Change = { kind: "sales", selection: {}, method: "amount", value: 2.25, rounding: "unit" };
    const adjustment = (await save(admin, change, today)).json();
    expect(adjustment.counts.applied).toBe(2);
    expect(await articlePrices(s.sheet.id)).toEqual({ standardCost: 10, salesPrice: 22 });
    expect((await articlePrices(s.bolt.id)).salesPrice).toBe(202);
    const history = await db.select().from(articleSalesPriceHistory).where(eq(articleSalesPriceHistory.articleId, s.bolt.id)).orderBy(asc(articleSalesPriceHistory.validFrom));
    expect(history).toHaveLength(before + 1);
    expect(Number(history.at(-1)!.price)).toBe(202);

    // Cleared by hand after applying: Ångra leaves it.
    await db.update(articles).set({ salesPrice: null }).where(eq(articles.id, s.bolt.id));
    const undone = (await admin.post(`/price-adjustments/${adjustment.id}/undo`)).json();
    expect(undone.counts).toMatchObject({ undone: 1, undoSkipped: 1 });
    expect((await articlePrices(s.sheet.id)).salesPrice).toBe(20);
  });

  it("price list rows and customer prices, with their staffel", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const list = (await save(admin, { kind: "price_list", selection: { priceListId: s.listSek.id }, method: "percent", value: -10, rounding: "ten" }, today)).json();
    expect(list.selectionNames.priceList).toBe("Standard");
    expect(list.rows.map((r: { fromQuantity: number; oldPrice: number; newPrice: number; partnerName: string }) => [r.partnerName, r.fromQuantity, r.oldPrice, r.newPrice])).toEqual([
      ["Standard", 1, 25, 20],
      ["Standard", 10, 22, 20],
    ]);
    const listRows = await db.select().from(priceListRows).orderBy(asc(priceListRows.unitPrice), asc(priceListRows.fromQuantity));
    expect(listRows.map((r) => Number(r.unitPrice))).toEqual([3, 20, 20]);

    const customer = (await save(admin, { kind: "customer", selection: { currency: "SEK" }, method: "amount", value: 1.5, rounding: "none" }, today)).json();
    expect(customer.rows.map((r: { partnerName: string; oldPrice: number; newPrice: number }) => [r.partnerName, r.oldPrice, r.newPrice])).toEqual([["Exempel Kök AB", 18, 19.5]]);
    const prices = await db.select().from(customerPrices).where(eq(customerPrices.customerId, s.kund.id));
    // The discount rule and the varugrupp rule are untouched.
    expect(prices.map((p) => [p.unitPrice === null ? null : Number(p.unitPrice), p.discountPercent === null ? null : Number(p.discountPercent)]).sort()).toEqual(
      [[17, null], [19.5, null], [null, 10]].sort()
    );

    // A removed price list row is skipped on Ångra.
    await db.delete(priceListRows).where(and(eq(priceListRows.priceListId, s.listSek.id), eq(priceListRows.fromQuantity, "10")));
    const undone = (await admin.post(`/price-adjustments/${list.id}/undo`)).json();
    expect(undone.rows.map((r: { fromQuantity: number; outcome: string; reason: string | null }) => [r.fromQuantity, r.outcome, r.reason])).toEqual([
      [1, "undone", null],
      [10, "undo_skipped", "removed"],
    ]);
  });

  it("keeps the rows when the article is deleted", async () => {
    const unitId = await getOrCreateDefaultUnitId(db);
    const [loose] = await db.insert(articles).values({ articleNumber: "A-900", name: "Lös artikel", type: "purchased", unitId, salesPrice: "5" }).returning();
    const admin = await userWith("admin", "Admin");
    const adjustment = (await save(admin, { kind: "sales", selection: {}, method: "percent", value: 100, rounding: "none" }, tomorrow)).json();
    await db.delete(articles).where(eq(articles.id, loose!.id));
    const applied = (await admin.post(`/price-adjustments/${adjustment.id}/apply`)).json();
    expect(applied.rows).toMatchObject([{ articleId: null, articleNumber: "A-900", articleName: "Lös artikel", outcome: "skipped", reason: "removed" }]);
  });
});

describe("the list", () => {
  it("answers { rows, total } with the counts, filtered and paged", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    await save(admin, steelPlus10(s), today);
    await save(admin, { kind: "sales", selection: { articleGroupIds: [s.plate.id] }, method: "percent", value: 5, rounding: "none" }, tomorrow);

    const all = (await admin.get("/price-adjustments")).json();
    expect(all.total).toBe(2);
    // Newest first.
    expect(all.rows.map((r: { number: string; status: string; rowCount: number }) => [r.number, r.status, r.rowCount])).toEqual([
      ["PJ-1002", "planned", 1],
      ["PJ-1001", "applied", 3],
    ]);
    expect(all.rows[0]).toMatchObject({ selectionNames: { articleGroups: ["Plåt"] }, counts: { pending: 1 } });
    expect(all.rows[0].rows).toBeUndefined();

    expect((await admin.get("/price-adjustments?status=planned")).json().rows.map((r: { number: string }) => r.number)).toEqual(["PJ-1002"]);
    expect((await admin.get("/price-adjustments?kind=supplier")).json().total).toBe(1);
    expect((await admin.get("/price-adjustments?search=1001")).json().rows.map((r: { number: string }) => r.number)).toEqual(["PJ-1001"]);
    expect((await admin.get("/price-adjustments?sort=number&limit=1")).json()).toMatchObject({ total: 2, rows: [{ number: "PJ-1001" }] });
    expect((await admin.get("/price-adjustments?status=nope")).statusCode).toBe(400);
  });
});

describe("who may", () => {
  it("writes per price kind by the rule of that kind's own writer", async () => {
    const s = await seed();
    const change = (kind: PriceAdjustmentKind): Change => ({ kind, selection: kind === "supplier" ? { supplierId: s.steel.id } : kind === "price_list" || kind === "customer" ? { currency: "SEK" } : {}, method: "percent", value: 1, rounding: "none" });
    const allowed: Record<string, PriceAdjustmentKind[]> = {
      // forsaljning: the customer prices. Not the price lists (admin), not purchase.
      forsaljning: ["customer"],
      // inkop: the supplier catalog (the article card's Inköp tab).
      inkop: ["supplier"],
      // artiklar: the catalog too, the standard price and the article's sales price.
      artiklar: ["supplier", "standard", "sales"],
    };
    for (const [permission, kinds] of Object.entries(allowed)) {
      const user = await userWith([permission], `User-${permission}`);
      for (const kind of PRICE_ADJUSTMENT_KINDS) {
        const previewed = await user.post("/price-adjustments/preview", change(kind));
        const saved = await save(await userWith("admin", "Admin"), change(kind), tomorrow);
        expect(saved.statusCode, `${kind} seed`).toBe(201);
        const id = saved.json().id;
        if (kinds.includes(kind)) {
          expect(previewed.statusCode, `${permission} ${kind}`).toBe(200);
          expect((await user.post(`/price-adjustments/${id}/cancel`)).statusCode, `${permission} cancel ${kind}`).toBe(200);
        } else {
          expect(previewed.statusCode, `${permission} ${kind}`).toBe(403);
          expect(previewed.json()).toMatchObject({ code: "price-adjustment-kind-forbidden", kind });
          const rows = [{ key: "x", oldPrice: 1 }];
          expect((await user.post("/price-adjustments", { ...change(kind), validFrom: today, rows })).json().code).toBe("price-adjustment-kind-forbidden");
          for (const action of ["apply", "cancel", "undo"]) {
            const res = await user.post(`/price-adjustments/${id}/${action}`);
            expect(res.statusCode, `${permission} ${action} ${kind}`).toBe(403);
            expect(res.json().code).toBe("price-adjustment-kind-forbidden");
          }
          await (await userWith("admin", "Admin")).post(`/price-adjustments/${id}/cancel`);
        }
      }
    }
    // Nothing was applied by anyone.
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8, 7, 6]);
  });

  it("a user who may write sales but not purchase gets 403 for a supplier adjustment", async () => {
    const s = await seed();
    const seller = await userWith(["forsaljning"], "Saljare");
    const res = await seller.post("/price-adjustments", { ...steelPlus10(s), validFrom: today, rows: [{ key: `${s.sheetSteel.id}:1`, oldPrice: 8 }] });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ code: "price-adjustment-kind-forbidden", kind: "supplier" });
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8, 7, 6]);
    expect(await db.select().from(priceAdjustments)).toEqual([]);
  });

  it("reads for the office, nothing for the workshop, and no write without a price menu", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const id = (await save(admin, steelPlus10(s), tomorrow)).json().id;

    const warehouse = await userWith(["lager"], "Lager");
    expect((await warehouse.get("/price-adjustments")).statusCode).toBe(200);
    expect((await warehouse.get(`/price-adjustments/${id}`)).statusCode).toBe(200);
    for (const res of [
      await warehouse.post("/price-adjustments/preview", steelPlus10(s)),
      await warehouse.post(`/price-adjustments/${id}/apply`),
      await warehouse.post(`/price-adjustments/${id}/cancel`),
    ]) {
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe("forbidden");
    }

    const workshop = await userWith(["terminal"], "Verkstad");
    expect((await workshop.get("/price-adjustments")).statusCode).toBe(403);
    expect((await workshop.get(`/price-adjustments/${id}`)).statusCode).toBe(403);

    expect((await app.inject({ method: "GET", url: "/api/v1/price-adjustments" })).statusCode).toBe(401);
  });

  it("Endast läsning: the preview is allowed, everything that writes is refused", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const planned = (await save(admin, steelPlus10(s), tomorrow)).json().id;
    const applied = (await save(admin, { kind: "standard", selection: {}, method: "percent", value: 1, rounding: "none" }, today)).json().id;

    const reader = await userWith(["artiklar", "inkop", "forsaljning"], "Lasare", true);
    const previewed = await preview(reader, steelPlus10(s));
    expect(previewed.rows).toHaveLength(3);
    expect((await reader.get("/price-adjustments")).json().total).toBe(2);

    const rows = previewed.rows.map((r) => ({ key: r.key, oldPrice: r.oldPrice }));
    for (const res of [
      await reader.post("/price-adjustments", { ...steelPlus10(s), validFrom: today, rows }),
      await reader.post(`/price-adjustments/${planned}/apply`),
      await reader.post(`/price-adjustments/${planned}/cancel`),
      await reader.post(`/price-adjustments/${applied}/undo`),
    ]) {
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe("read-only-account");
    }
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8, 7, 6]);
    expect((await admin.get(`/price-adjustments/${planned}`)).json().status).toBe("planned");
    expect((await admin.get(`/price-adjustments/${applied}`)).json().status).toBe("applied");
  });
});

describe("the background job", () => {
  const serviceOn = (day: string) =>
    createPriceAdjustmentService({
      db,
      audit: createAuditRepository(db),
      writeStandardCost: writeStandardCostInTx,
      today: () => day,
      log: () => {},
    });

  async function plan(user: { id: string }, change: Change, validFrom: string) {
    const service = serviceOn(today);
    const actor = { id: user.id, role: "admin" as const };
    const previewed = await service.preview(parsed(previewPriceAdjustmentSchema, change), actor);
    const rows = previewed.rows.map((r) => ({ key: r.key, oldPrice: r.oldPrice }));
    return service.create(parsed(createPriceAdjustmentSchema, { ...change, validFrom, rows }), actor);
  }

  it("applies a planned adjustment when its day has come, and leaves a later one", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const due = await plan(admin, steelPlus10(s), tomorrow);
    const later = await plan(admin, { kind: "sales", selection: {}, method: "percent", value: 50, rounding: "none" }, addDays(today, 5));
    expect([due.status, later.status]).toEqual(["planned", "planned"]);

    // Not yet.
    expect(await serviceOn(today).runDue()).toEqual({ applied: [], failed: [] });
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8, 7, 6]);

    expect(await serviceOn(tomorrow).runDue()).toEqual({ applied: ["PJ-1001"], failed: [] });
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8.8, 7.7, 6.6]);
    expect((await articlePrices(s.sheet.id)).salesPrice).toBe(20);
    const applied = await serviceOn(tomorrow).get(due.id);
    // Applied by the job: no user.
    expect(applied).toMatchObject({ status: "applied", appliedBy: null, appliedByName: null, counts: { applied: 3, pending: 0 } });
    expect((await serviceOn(tomorrow).get(later.id)).status).toBe("planned");
    const [entry] = await db.select().from(auditLog).where(and(eq(auditLog.entityType, "price_adjustment"), eq(auditLog.action, "applied")));
    expect(entry).toMatchObject({ entityId: "PJ-1001", userId: null, detail: { applied: 3, skipped: 0, scheduled: true } });

    // A second run finds nothing; a missed day is caught up later.
    expect(await serviceOn(tomorrow).runDue()).toEqual({ applied: [], failed: [] });
    expect(await serviceOn(addDays(today, 30)).runDue()).toEqual({ applied: ["PJ-1002"], failed: [] });
    expect((await articlePrices(s.sheet.id)).salesPrice).toBe(30);
  });

  it("never takes a cancelled adjustment", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const planned = await plan(admin, steelPlus10(s), tomorrow);
    await serviceOn(today).cancel(planned.id, { id: admin.id, role: "admin" });
    expect(await serviceOn(tomorrow).runDue()).toEqual({ applied: [], failed: [] });
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8, 7, 6]);
  });

  it("two runs at once apply a due adjustment once", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    // A percentage applied twice would show: 10 → 11 → 12.1.
    await plan(admin, { kind: "standard", selection: {}, method: "percent", value: 10, rounding: "none" }, tomorrow);
    await plan(admin, steelPlus10(s), tomorrow);
    const runs = await Promise.all([serviceOn(tomorrow).runDue(), serviceOn(tomorrow).runDue(), serviceOn(tomorrow).runDue()]);
    expect(runs.flatMap((r) => r.applied).sort()).toEqual(["PJ-1001", "PJ-1002"]);
    expect(runs.flatMap((r) => r.failed)).toEqual([]);
    expect((await articlePrices(s.sheet.id)).standardCost).toBe(11);
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8.8, 7.7, 6.6]);
    expect((await db.select().from(articleStandardCostHistory).where(eq(articleStandardCostHistory.articleId, s.sheet.id))).map((h) => Number(h.cost))).toEqual([11]);
    expect((await auditActions()).filter((a) => a.endsWith("applied")).sort()).toEqual(["PJ-1001 applied", "PJ-1002 applied"]);
    const outcomes = await db.select({ outcome: priceAdjustmentRows.outcome }).from(priceAdjustmentRows);
    expect(new Set(outcomes.map((o) => o.outcome))).toEqual(new Set(["applied"]));
  });

  it("the job waits for Genomför nu on the same adjustment instead of applying it twice", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    const planned = await plan(admin, { kind: "standard", selection: {}, method: "percent", value: 10, rounding: "none" }, tomorrow);
    const [now, job] = await Promise.all([admin.post(`/price-adjustments/${planned.id}/apply`), serviceOn(tomorrow).runDue()]);
    // Either Genomför nu won (the job skipped the locked row or found it
    // applied), or the job won and Genomför nu answers 409.
    expect([200, 409]).toContain(now.statusCode);
    expect(job.applied.length + (now.statusCode === 200 ? 1 : 0)).toBe(1);
    expect((await articlePrices(s.sheet.id)).standardCost).toBe(11);
  });

  it("logs a failing adjustment and goes on with the next", async () => {
    const s = await seed();
    const admin = await userWith("admin", "Admin");
    await plan(admin, { kind: "standard", selection: {}, method: "percent", value: 10, rounding: "none" }, tomorrow);
    await plan(admin, steelPlus10(s), tomorrow);
    const logged: string[] = [];
    const failing = createPriceAdjustmentService({
      db,
      audit: createAuditRepository(db),
      // The standard price's writer fails: its adjustment is rolled back whole.
      writeStandardCost: async () => {
        throw new Error("boom");
      },
      today: () => tomorrow,
      log: (message, extra) => logged.push(`${message} ${String(extra?.number)}`),
    });
    expect(await failing.runDue()).toEqual({ applied: ["PJ-1002"], failed: ["PJ-1001"] });
    expect(logged).toEqual(["price adjustment could not be applied PJ-1001"]);
    expect((await articlePrices(s.sheet.id)).standardCost).toBe(10);
    expect(await supplierPrices(s.sheetSteel.id)).toEqual([8.8, 7.7, 6.6]);
    const [stuck] = await db.select().from(priceAdjustments).where(eq(priceAdjustments.number, "PJ-1001"));
    expect(stuck!.status).toBe("planned");
    // The next run takes it.
    expect(await serviceOn(tomorrow).runDue()).toEqual({ applied: ["PJ-1001"], failed: [] });
  });
});

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  articleAlternativeLocations,
  articles,
  auditLog,
  customers,
  db,
  priceListRows,
  priceLists,
  stockLocations,
  stockTransactions,
  suppliers,
  systemSettings,
  warehouses,
} from "@navet/db";
import type { ImportCommitInput, ImportEntity } from "@navet/shared";
import { createArticleRepository } from "../src/modules/article/repository/article.repository.js";
import { createArticleService } from "../src/modules/article/service/article.service.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createImportRepository } from "../src/modules/import/repository/import.repository.js";
import { createImportExportRepository } from "../src/modules/import/repository/import-export.repository.js";
import { planArticleLocationImport } from "../src/modules/import/service/article-locations.js";
import { planArticleImport } from "../src/modules/import/service/articles.js";
import { detectImportEntity } from "../src/modules/import/service/detect.js";
import { IMPORT_FIELD_HELP } from "../src/modules/import/service/field-help.js";
import { ImportRegisterConflictError, createImportService } from "../src/modules/import/service/import.service.js";
import { planPriceListPriceImport } from "../src/modules/import/service/price-list-prices.js";
import { planStockLocationImport } from "../src/modules/import/service/stock-locations.js";
import { stockLocationRegisterExportColumns } from "../src/modules/stock/service/export-columns.js";
import { MULTIPLE_WAREHOUSES_KEY } from "../src/modules/stock/service/warehouse-mode.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { createSalesRepository } from "../src/modules/sales/repository/sales.repository.js";
import { waitForLockWaiter } from "./helpers/year-end.js";
import { allowMultipleWarehouses } from "./helpers/warehouses.js";

// Import och export samlat, steg 1 ("luckorna"): Försäljningspris and
// Huvudplats in the article file, the files Lagerplatser, Alternativa
// platser and Prislistepriser, and Aktiv in the customer and supplier files.
// The round trip of each is import-export.test.ts; here the rules, the row
// errors and the re-checks under the locks.

allowMultipleWarehouses();

const articleService = createArticleService(createArticleRepository(db));
const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const repo = createImportRepository(db);
const imports = createImportService(repo);

const TRUNCATE = sql`TRUNCATE article_alternative_locations, price_list_rows, article_sales_price_history, stock_count_sessions, stock_transactions,
  stock_locations, warehouses, customer_prices, customers, article_suppliers, suppliers, articles, audit_log, users CASCADE`;

async function clean() {
  await db.execute(TRUNCATE);
  await db.delete(priceLists).where(sql`${priceLists.code} like 'ZL%'`);
}
beforeEach(clean);
afterAll(clean);

// The entity's own template headings, so a test names the columns as a file does.
function input(entity: ImportEntity, headers: string[], rows: string[][], extra: Partial<ImportCommitInput> = {}): ImportCommitInput {
  const byHeader = new Map(IMPORT_FIELD_HELP[entity].map((f) => [f.header, f.field]));
  const mapping: Record<string, string | null> = {};
  for (const header of headers) {
    if (!byHeader.has(header)) throw new Error(`${entity} has no column ${header}`);
    mapping[header] = byHeader.get(header)!;
  }
  return { mapping, rows, ...extra };
}

async function makeArticle(articleNumber: string, patch: Record<string, unknown> = {}) {
  return articleService.createArticle({ articleNumber, name: articleNumber, type: "purchased", unit: "st", active: true, ...patch } as never);
}

async function makePlaces(warehouseName: string, names: (string | { name: string; active?: boolean; blocked?: boolean; fixed?: boolean; blockedNote?: string })[]) {
  const [warehouse] = await db.insert(warehouses).values({ name: warehouseName }).returning();
  const rows = await db
    .insert(stockLocations)
    .values(
      names.map((n) => {
        const place = typeof n === "string" ? { name: n } : n;
        return { warehouseId: warehouse!.id, ...place, blockedAt: place.blocked ? new Date() : null };
      })
    )
    .returning();
  return Object.fromEntries(rows.map((r) => [r.name, r]));
}

const place = async (name: string) => (await db.select().from(stockLocations).where(eq(stockLocations.name, name)))[0];
const article = async (articleNumber: string) => (await db.select().from(articles).where(eq(articles.articleNumber, articleNumber)))[0]!;
const errorsOf = (preview: { rows: { rowNumber: number; errors: string[] }[] }) =>
  preview.rows.filter((r) => r.errors.length > 0).map((r) => [r.rowNumber, r.errors.join(" | ")]);
const alternativesOf = async (articleId: string) =>
  (
    await db
      .select({ name: stockLocations.name })
      .from(articleAlternativeLocations)
      .innerJoin(stockLocations, eq(stockLocations.id, articleAlternativeLocations.locationId))
      .where(eq(articleAlternativeLocations.articleId, articleId))
      .orderBy(asc(articleAlternativeLocations.sortOrder))
  ).map((r) => r.name);

describe("artikelfilen: Försäljningspris", () => {
  const file = (rows: string[][], extra = {}) => input("articles", ["Artikelnummer", "Benämning", "Enhet", "Försäljningspris"], rows, extra);
  const history = async (articleId: string) =>
    (db.execute(sql`select price as sales_price from article_sales_price_history where article_id = ${articleId} order by valid_from, id`) as unknown) as Promise<{ sales_price: string | null }[]>;

  it("sets the price on a new and an existing article, 0 is a price, empty leaves it alone", async () => {
    const existing = await makeArticle("SP-1", { salesPrice: 100 });
    const result = await imports.commit("articles", file([["SP-1", "", "", "125,5"], ["SP-2", "Ny", "st", "0"], ["SP-3", "Utan pris", "st", ""]]));
    expect(result).toMatchObject({ created: 2, updated: 1 });
    expect((await article("SP-1")).salesPrice).toBe("125.5000");
    expect((await article("SP-2")).salesPrice).toBe("0.0000");
    expect((await article("SP-3")).salesPrice).toBeNull();

    // Empty cell: untouched.
    await imports.commit("articles", file([["SP-1", "", "", ""]]));
    expect((await article("SP-1")).salesPrice).toBe("125.5000");
    // The trigger (0169) wrote the history; the same price again writes nothing.
    const before = [...(await history(existing.id))];
    await imports.commit("articles", file([["SP-1", "", "", "125,5000"]]));
    expect([...(await history(existing.id))]).toEqual(before);
    expect(before.at(-1)).toMatchObject({ sales_price: "125.5000" });
  });

  it("refuses a negative, unreadable or too large price and rounds further decimals with a warning", async () => {
    const preview = await imports.preview(
      "articles",
      file([["SP-A", "A", "st", "-1"], ["SP-B", "B", "st", "tio"], ["SP-C", "C", "st", "99999999999"], ["SP-D", "D", "st", "1,234567"]])
    );
    expect(errorsOf(preview)).toEqual([
      [2, "Försäljningspriset kan inte vara negativt"],
      [3, expect.stringContaining("Ogiltigt försäljningspris")],
      [4, expect.stringContaining("Försäljningspriset är för stort")],
    ]);
    expect(preview.rows[3]!.warnings.join()).toContain("avrundas till 1.2346");
  });
});

describe("artikelfilen: Huvudplats", () => {
  const file = (rows: string[][]) => input("articles", ["Artikelnummer", "Benämning", "Enhet", "Huvudplats: lager", "Huvudplats"], rows);

  it("sets an existing place, creates a missing one, and *** means no huvudplats", async () => {
    const places = await makePlaces("ZL Lager", ["A1"]);
    await makeArticle("HP-1");
    await makeArticle("HP-2", { defaultLocationId: places["A1"]!.id });

    const rows = [["HP-1", "", "", "ZL Lager", "A1"], ["HP-2", "", "", "", "***"], ["HP-3", "Ny", "st", "ZL Lager", "B7"]];
    const preview = await imports.preview("articles", file(rows));
    expect(errorsOf(preview)).toEqual([]);
    expect(preview.willCreate).toMatchObject({ stockLocations: ["ZL Lager / B7"] });

    const result = await imports.commit("articles", file(rows));
    expect(result.registersCreated).toMatchObject({ stockLocations: ["ZL Lager / B7"] });
    const fallback = await place("***");
    expect((await article("HP-1")).defaultLocationId).toBe(places["A1"]!.id);
    expect((await article("HP-2")).defaultLocationId).toBe(fallback!.id);
    expect((await article("HP-3")).defaultLocationId).toBe((await place("B7"))!.id);

    // Empty cells: untouched.
    await imports.commit("articles", file([["HP-1", "Nytt namn", "", "", ""]]));
    expect((await article("HP-1")).defaultLocationId).toBe(places["A1"]!.id);
  });

  it("refuses a NEW huvudplats that is inactive or blocked with the card's text — the current one may stay", async () => {
    const places = await makePlaces("ZL Lager", [{ name: "Av", active: false }, { name: "Sp", blocked: true }]);
    await makeArticle("HP-4");
    await makeArticle("HP-5", { defaultLocationId: places["Av"]!.id });
    await db.update(articles).set({ defaultLocationId: places["Sp"]!.id }).where(eq(articles.articleNumber, "HP-5"));

    const preview = await imports.preview("articles", file([["HP-4", "", "", "ZL Lager", "Av"], ["HP-4b", "Ny", "st", "", "Sp"], ["HP-5", "", "", "ZL Lager", "Sp"]]));
    expect(errorsOf(preview)).toEqual([
      [2, "Lagerplatsen ZL Lager — Av är inaktiv och kan inte väljas som huvudplats."],
      [3, "Lagerplatsen ZL Lager — Sp är spärrad och kan inte väljas som huvudplats."],
    ]);
  });

  it("asks the rule again under the locks: a place blocked after the preview stops the commit", async () => {
    await makePlaces("ZL Lager", ["A1"]);
    await makeArticle("HP-6");
    const plan = await planArticleImport(file([["HP-6", "", "", "ZL Lager", "A1"]]), repo);
    expect(plan.hasErrors).toBe(false);
    await db.update(stockLocations).set({ blocked: true, blockedAt: new Date() }).where(eq(stockLocations.name, "A1"));
    await expect(repo.executeArticlePlan(plan)).rejects.toThrow(ImportRegisterConflictError);
    expect((await article("HP-6")).defaultLocationId).not.toBe((await place("A1"))!.id);
  });

  it("locks article → place: the commit waits for a transaction that holds the place, then judges what it did", async () => {
    await makePlaces("ZL Lager", ["A1"]);
    await makeArticle("HP-7");
    const plan = await planArticleImport(file([["HP-7", "", "", "ZL Lager", "A1"]]), repo);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let holding!: () => void;
    const holds = new Promise<void>((resolve) => (holding = resolve));
    const blocker = db.transaction(async (tx) => {
      await tx.update(stockLocations).set({ blocked: true, blockedAt: new Date() }).where(eq(stockLocations.name, "A1"));
      holding();
      await held;
    });
    await holds;
    const commit = repo.executeArticlePlan(plan).then(
      () => "written",
      (err: unknown) => err
    );
    await waitForLockWaiter().finally(release);
    await blocker;
    expect(await commit).toBeInstanceOf(ImportRegisterConflictError);
  });

  it("does not turn the saldo file into an article file: Lagerplats with Antal is still Lagersaldon", () => {
    expect(detectImportEntity(["Artikelnummer", "Lager", "Lagerplats", "Antal"])).toBe("stockBalances");
    expect(detectImportEntity(["Artikelnummer", "Benämning", "Huvudplats"])).toBe("articles");
    expect(detectImportEntity(["Artikelnummer", "Försäljningspris"])).toBe("articles");
  });
});

describe("Lagerplatser", () => {
  const HEADERS = ["Lager", "Lagerplats", "Fast", "Aktiv", "Spärrad", "Spärranteckning"];
  const file = (rows: string[][], extra = {}) => input("stockLocations", HEADERS, rows, extra);

  it("creates places (and the warehouse) with the defaults, and updates the cells a row fills in", async () => {
    await makePlaces("ZL Lager", ["A1"]);
    const rows = [
      ["ZL Lager", "A1", "Nej", "", "", ""],
      ["ZL Lager", "A2", "", "", "", ""],
      ["ZL Nytt", "K1", "Nej", "Nej", "Ja", "Karantän"],
    ];
    const preview = await imports.preview("stockLocations", file(rows));
    expect(errorsOf(preview)).toEqual([]);
    expect(preview.summary).toMatchObject({ create: 2, update: 1 });
    expect(preview.willCreate).toMatchObject({ warehouses: ["ZL Nytt"] });

    const result = await imports.commit("stockLocations", file(rows));
    expect(result).toMatchObject({ created: 2, updated: 1, registersCreated: { warehouses: ["ZL Nytt"] } });
    expect(await place("A1")).toMatchObject({ fixed: false, active: true, blocked: false });
    expect(await place("A2")).toMatchObject({ fixed: true, active: true, blocked: false, blockedNote: null });
    expect(await place("K1")).toMatchObject({ fixed: false, active: false, blocked: true, blockedNote: "Karantän" });

    // The same file again changes nothing.
    const again = await imports.preview("stockLocations", file(rows));
    expect(again.summary).toMatchObject({ create: 0, update: 0, skip: 3 });
  });

  it("goes through Spärra and Släpp spärr and logs them like the register does, with the importing user", async () => {
    const places = await makePlaces("ZL Lager", ["A1", { name: "K1", blocked: true, blockedNote: "Gammal" }]);
    const item = await makeArticle("LP-1", { defaultLocationId: places["A1"]!.id });
    await db.insert(stockTransactions).values({ articleId: item.id, locationId: places["A1"]!.id, quantityDelta: "4.0000", transactionType: "inventory_adjustment" });
    const user = await authService.createUser({ email: `lp-${crypto.randomUUID()}@example.com`, password: "correcthorsebattery", name: "Lp", role: "admin" });

    await imports.commit("stockLocations", file([["ZL Lager", "A1", "", "", "Ja", "Skadat gods"], ["ZL Lager", "K1", "", "", "Nej", ""], ["ZL Lager", "Q9", "", "", "Ja", ""]]), { userId: user.id });
    expect(await place("A1")).toMatchObject({ blocked: true, blockedNote: "Skadat gods" });
    expect(await place("K1")).toMatchObject({ blocked: false, blockedNote: null, blockedAt: null });

    const log = await db.select().from(auditLog).where(eq(auditLog.entityType, "stock_location")).orderBy(asc(auditLog.createdAt), asc(auditLog.action));
    expect(log.map((l) => [l.action, l.userId === user.id, l.detail]).sort((a, b) => String((a[2] as { name: string }).name).localeCompare((b[2] as { name: string }).name))).toEqual([
      ["blocked", true, { name: "A1", warehouseName: "ZL Lager", note: "Skadat gods", articlesWithStock: 1, defaultForArticles: 1 }],
      ["unblocked", true, { name: "K1", warehouseName: "ZL Lager", note: "Gammal", articlesWithStock: 0, defaultForArticles: 0 }],
      ["blocked", true, { name: "Q9", warehouseName: "ZL Lager", note: null, articlesWithStock: 0, defaultForArticles: 0 }],
    ]);

    // A new note on a place that stays blocked is written, without a transition.
    await imports.commit("stockLocations", file([["ZL Lager", "A1", "", "", "", "Väntar på besked"]]), { userId: user.id });
    expect(await place("A1")).toMatchObject({ blocked: true, blockedNote: "Väntar på besked" });
    expect(await db.select().from(auditLog).where(eq(auditLog.entityType, "stock_location"))).toHaveLength(3);
  });

  it("the preview of a Spärra leaves no audit row behind", async () => {
    await makePlaces("ZL Lager", ["A1"]);
    const dry = createImportService(repo, {
      dryRun: (fn) =>
        db
          .transaction(async (tx) => {
            await fn(createImportRepository(tx));
            throw new Error("rollback");
          })
          .catch(() => undefined) as never,
    });
    await dry.previewBatch([{ entity: "stockLocations", ...file([["ZL Lager", "A1", "", "", "Ja", ""]]) }]);
    expect(await place("A1")).toMatchObject({ blocked: false });
    expect(await db.select().from(auditLog).where(eq(auditLog.entityType, "stock_location"))).toHaveLength(0);
  });

  it("row errors: a place with stock inactivated, a note without a spärr, ***, the same place twice, junk", async () => {
    const places = await makePlaces("ZL Lager", ["A1", "A2"]);
    const item = await makeArticle("LP-2");
    await db.insert(stockTransactions).values({ articleId: item.id, locationId: places["A1"]!.id, quantityDelta: "1.0000", transactionType: "inventory_adjustment" });

    const preview = await imports.preview(
      "stockLocations",
      file([
        ["ZL Lager", "A1", "", "Nej", "", ""],
        ["ZL Lager", "A2", "", "", "", "Anteckning"],
        ["ZL Lager", "***", "", "", "", ""],
        ["ZL Lager", "a2", "", "", "", ""],
        ["ZL Lager", "N1", "", "", "Nej", "Anteckning"],
        ["ZL Lager", "N2", "kanske", "", "", ""],
        ["ZL Lager", "", "", "", "", ""],
      ])
    );
    expect(errorsOf(preview)).toEqual([
      [2, "Lagerplatsen ZL Lager — A1 har saldo kvar och kan inte inaktiveras — flytta eller nolla saldot först"],
      [3, "Spärranteckningen hör till en spärr — skriv Ja i Spärrad eller töm anteckningen"],
      [4, "Reservplatsen *** skapas och sköts av gawd — ta bort raden"],
      [5, "Lagerplatsen står flera gånger i filen"],
      [6, "Spärranteckningen hör till en spärr — skriv Ja i Spärrad eller töm anteckningen"],
      [7, "Ogiltigt värde 'kanske' för Fast — ange Ja eller Nej"],
      [8, "Lagerplats saknas"],
    ]);
    // An empty place may be retired.
    await imports.commit("stockLocations", file([["ZL Lager", "A2", "", "Nej", "", ""]]));
    expect(await place("A2")).toMatchObject({ active: false });
  });

  it("Flera lager off: a second warehouse is a row error, and a place without Lager goes into the one warehouse", async () => {
    await db.delete(systemSettings).where(eq(systemSettings.key, MULTIPLE_WAREHOUSES_KEY));
    await makePlaces("ZL Lager", ["A1"]);
    const preview = await imports.preview("stockLocations", file([["ZL Annat", "B1", "", "", "", ""], ["", "B2", "", "", "", ""]]));
    expect(errorsOf(preview)).toEqual([[2, expect.stringContaining("Flera lager är avstängt")]]);
    await imports.commit("stockLocations", file([["", "B2", "", "", "", ""]]));
    const [warehouse] = await db.select().from(warehouses).where(eq(warehouses.name, "ZL Lager"));
    expect(await place("B2")).toMatchObject({ warehouseId: warehouse!.id });
  });

  // Flera lager has been on and off again: the second warehouse and its
  // places stand there, retired, and an article still has one as huvudplats.
  async function retiredWarehouse() {
    const own = await makePlaces("ZL Lager", ["A1", "a1", "B1"]);
    const old = await makePlaces("ZL Gammalt", [{ name: "B1", active: false }, { name: "C1", active: false }]);
    await db.update(warehouses).set({ active: false }).where(eq(warehouses.name, "ZL Gammalt"));
    const item = await makeArticle("FL-1");
    await db.update(articles).set({ defaultLocationId: old["C1"]!.id }).where(eq(articles.id, item.id));
    await db.insert(articleAlternativeLocations).values({ articleId: item.id, locationId: old["B1"]!.id, sortOrder: 1 });
    await db.delete(systemSettings).where(eq(systemSettings.key, MULTIPLE_WAREHOUSES_KEY));
    return { own, old, item };
  }

  it("Flera lager off: what stands in a retired warehouse reads back unchanged, and a name's exact spelling wins", async () => {
    await retiredWarehouse();
    const exported = file([
      ["ZL Gammalt", "B1", "Ja", "Nej", "Nej", ""],
      ["ZL Gammalt", "C1", "Ja", "Nej", "Nej", ""],
      ["ZL Lager", "A1", "Ja", "Ja", "Nej", ""],
      ["ZL Lager", "a1", "Ja", "Ja", "Nej", ""],
      ["ZL Lager", "B1", "Ja", "Ja", "Nej", ""],
    ]);
    const places = await imports.preview("stockLocations", exported);
    expect(errorsOf(places)).toEqual([]);
    expect(places.summary).toMatchObject({ create: 0, update: 0, skip: 5 });

    const articleFile = await imports.preview("articles", input("articles", ["Artikelnummer", "Huvudplats: lager", "Huvudplats"], [["FL-1", "ZL Gammalt", "C1"]]));
    expect(errorsOf(articleFile)).toEqual([]);
    const alternatives = await imports.preview(
      "articleLocations",
      input("articleLocations", ["Artikelnummer", "Alternativ plats: lager", "Alternativ lagerplats"], [["FL-1", "ZL Gammalt", "B1"]])
    );
    expect(errorsOf(alternatives)).toEqual([]);
    expect(alternatives.summary).toMatchObject({ skip: 1 });
  });

  it("Flera lager off: a place in a retired warehouse is never taken into use", async () => {
    await retiredWarehouse();
    await makeArticle("FL-2");
    const refusal = (name: string) => `Lagerplatsen ${name} finns i lagret ZL Gammalt, som inte används när Flera lager är avstängt`;
    // With and without the warehouse named.
    expect(errorsOf(await imports.preview("stockLocations", file([["ZL Gammalt", "C1", "", "Ja", "", ""], ["", "C1", "", "Ja", "", ""]])))).toEqual([
      [2, refusal("C1")],
      [3, expect.stringContaining("flera gånger")],
    ]);
    expect(
      errorsOf(await imports.preview("articles", input("articles", ["Artikelnummer", "Huvudplats: lager", "Huvudplats"], [["FL-2", "ZL Gammalt", "C1"]])))
    ).toEqual([[2, refusal("C1")]]);
    expect(
      errorsOf(
        await imports.preview(
          "articleLocations",
          input("articleLocations", ["Artikelnummer", "Alternativ plats: lager", "Alternativ lagerplats"], [["FL-2", "ZL Gammalt", "B1"]])
        )
      )
    ).toEqual([[2, refusal("B1")]]);
    const stock = (rows: string[][]) => imports.preview("stockBalances", input("stockBalances", ["Artikelnummer", "Lager", "Lagerplats", "Antal"], rows));
    expect(errorsOf(await stock([["FL-2", "ZL Gammalt", "C1", "5"]]))).toEqual([[2, refusal("C1")]]);
    // B1 is in both: without Lager it is the one in use.
    await imports.commit("stockBalances", input("stockBalances", ["Artikelnummer", "Lager", "Lagerplats", "Antal"], [["FL-2", "", "B1", "5"]]));
    const [booked] = await db.select({ warehouse: warehouses.name }).from(stockTransactions).innerJoin(stockLocations, eq(stockLocations.id, stockTransactions.locationId)).innerJoin(warehouses, eq(warehouses.id, stockLocations.warehouseId));
    expect(booked).toEqual({ warehouse: "ZL Lager" });
  });

  it("Hoppa över leaves an existing place alone", async () => {
    await makePlaces("ZL Lager", ["A1"]);
    const result = await imports.commit("stockLocations", file([["ZL Lager", "A1", "Nej", "", "", ""], ["ZL Lager", "A2", "Nej", "", "", ""]], { skipExisting: true }));
    expect(result).toMatchObject({ created: 1, updated: 0 });
    expect(await place("A1")).toMatchObject({ fixed: true });
  });

  it("reads the lagerplats register's own export: Status and Anteckning map, the sums do not", async () => {
    const headers = stockLocationRegisterExportColumns.map((c) => c.label);
    expect(detectImportEntity(headers)).toBe("stockLocations");
    await makePlaces("ZL Lager", ["A1"]);
    const parsed = await imports.parse("stockLocations", Buffer.from(`${headers.join(";")}\nZL Lager;A1;LP0001;Nej;Ja;2026-11-01 10:00;Trasig hylla;0;;Aktiv\nZL Lager;T1;LP0002;Nej;Nej;;;0;;Inaktiv\n`, "utf8"));
    expect(parsed.suggestedMapping).toEqual({
      Lager: "warehouseName",
      Lagerplats: "locationName",
      Etikettkod: null,
      Fast: "fixed",
      Spärrad: "blocked",
      "Spärrad sedan": null,
      Anteckning: "blockedNote",
      Artiklar: null,
      Saldo: null,
      Status: "active",
    });
    await imports.commit("stockLocations", { mapping: parsed.suggestedMapping, rows: parsed.rows });
    expect(await place("A1")).toMatchObject({ fixed: false, blocked: true, blockedNote: "Trasig hylla", active: true });
    expect(await place("T1")).toMatchObject({ fixed: false, blocked: false, active: false });
  });

  it("asks the rules again under the row locks", async () => {
    const places = await makePlaces("ZL Lager", ["A1", "A2"]);
    const item = await makeArticle("LP-3");
    const retire = await planStockLocationImport(file([["ZL Lager", "A1", "", "Nej", "", ""]]), repo);
    const block = await planStockLocationImport(file([["ZL Lager", "A2", "", "", "Ja", ""]]), repo);
    expect(retire.hasErrors || block.hasErrors).toBe(false);
    // Stock arrives, and somebody else blocks the place.
    await db.insert(stockTransactions).values({ articleId: item.id, locationId: places["A1"]!.id, quantityDelta: "1.0000", transactionType: "inventory_adjustment" });
    await db.update(stockLocations).set({ blocked: true, blockedAt: new Date() }).where(eq(stockLocations.id, places["A2"]!.id));
    await expect(repo.executeStockLocationPlan(retire)).rejects.toThrow(/har saldo kvar/);
    await expect(repo.executeStockLocationPlan(block)).rejects.toThrow(ImportRegisterConflictError);
    expect(await place("A1")).toMatchObject({ active: true });
  });

  it("does not export the reservplats", async () => {
    await makeArticle("LP-4"); // creates ***
    await makePlaces("ZL Lager", ["A1"]);
    const records = await createImportExportRepository(db).stockLocations(false);
    expect(records.some((r) => r.locationName === "***")).toBe(true);
    const { stockLocationExportBlocks } = await import("../src/modules/import/service/import-export.js");
    expect(stockLocationExportBlocks(records).flat().map((r) => r["locationName"])).toEqual(["A1"]);
  });
});

describe("Alternativa platser", () => {
  const file = (rows: string[][], extra = {}) => input("articleLocations", ["Artikelnummer", "Alternativ plats: lager", "Alternativ lagerplats"], rows, extra);

  it("replaces the article's whole set in the file's order, creates a missing place and leaves other articles alone", async () => {
    const places = await makePlaces("ZL Lager", ["A1", "A2", "A3"]);
    const one = await makeArticle("AP-1");
    const two = await makeArticle("AP-2");
    await db.insert(articleAlternativeLocations).values([
      { articleId: one.id, locationId: places["A1"]!.id, sortOrder: 1 },
      { articleId: two.id, locationId: places["A1"]!.id, sortOrder: 1 },
    ]);
    const rows = [["AP-1", "ZL Lager", "A3"], ["AP-1", "", "A2"], ["AP-1", "ZL Lager", "N1"]];
    const preview = await imports.preview("articleLocations", file(rows));
    expect(errorsOf(preview)).toEqual([]);
    expect(preview.willCreate).toMatchObject({ warehouses: [], stockLocations: ["ZL Lager / N1"] });
    const result = await imports.commit("articleLocations", file(rows));
    expect(result).toMatchObject({ created: 0, updated: 1, registersCreated: { stockLocations: ["ZL Lager / N1"] } });
    expect(await alternativesOf(one.id)).toEqual(["A3", "A2", "N1"]);
    expect(await alternativesOf(two.id)).toEqual(["A1"]);

    // Unchanged: skipped. A row without a place empties the set.
    expect((await imports.preview("articleLocations", file(rows))).summary).toMatchObject({ skip: 3, update: 0 });
    await imports.commit("articleLocations", file([["AP-1", "", ""]]));
    expect(await alternativesOf(one.id)).toEqual([]);
  });

  it("the card's rules as row errors, on the row that breaks them", async () => {
    const places = await makePlaces("ZL Lager", ["A1", "A2", { name: "Av", active: false }, { name: "Sp", blocked: true }]);
    await makeArticle("AP-3", { defaultLocationId: places["A1"]!.id });
    const kept = await makeArticle("AP-4");
    await db.insert(articleAlternativeLocations).values({ articleId: kept.id, locationId: places["Sp"]!.id, sortOrder: 1 });

    const preview = await imports.preview(
      "articleLocations",
      file([
        ["AP-3", "ZL Lager", "A1"],
        ["AP-3", "ZL Lager", "A2"],
        ["AP-3", "ZL Lager", "a2"],
        ["AP-3", "ZL Lager", "Av"],
        ["AP-3", "ZL Lager", "Sp"],
        ["AP-3", "", "***"],
        ["AP-3", "ZL Lager", ""],
        ["AP-X", "ZL Lager", "A2"],
        // A blocked place the article already has may stay.
        ["AP-4", "ZL Lager", "Sp"],
        ["AP-4", "ZL Lager", "A2"],
        ["AP-4", "", ""],
      ])
    );
    expect(errorsOf(preview)).toEqual([
      [2, "Huvudplatsen kan inte också vara en alternativ lagerplats."],
      [4, "Samma lagerplats står flera gånger bland de alternativa lagerplatserna."],
      [5, "Lagerplatsen ZL Lager — Av är inaktiv och kan inte läggas till som alternativ lagerplats."],
      [6, "Lagerplatsen ZL Lager — Sp är spärrad och kan inte läggas till som alternativ lagerplats."],
      [7, "Reservplatsen *** kan inte vara en alternativ lagerplats — den används när ingen annan plats går."],
      [8, "Alternativ lagerplats saknas — ange lagerplatsen i lagret, eller lämna båda tomma"],
      [9, "Artikeln AP-X finns inte i artikelregistret"],
      [12, expect.stringContaining("ska stå ensam")],
    ]);
  });

  it("at most 20 per article", async () => {
    await makePlaces("ZL Lager", Array.from({ length: 21 }, (_, i) => `P${String(i + 1).padStart(2, "0")}`));
    await makeArticle("AP-5");
    const preview = await imports.preview("articleLocations", file(Array.from({ length: 21 }, (_, i) => ["AP-5", "ZL Lager", `P${String(i + 1).padStart(2, "0")}`])));
    expect(errorsOf(preview)).toEqual([[22, "En artikel kan ha högst 20 alternativa lagerplatser."]]);
  });

  it("Hoppa över leaves an article that already has alternative places", async () => {
    const places = await makePlaces("ZL Lager", ["A1", "A2"]);
    const has = await makeArticle("AP-6");
    const none = await makeArticle("AP-7");
    await db.insert(articleAlternativeLocations).values({ articleId: has.id, locationId: places["A1"]!.id, sortOrder: 1 });
    const result = await imports.commit("articleLocations", file([["AP-6", "ZL Lager", "A2"], ["AP-7", "ZL Lager", "A2"]], { skipExisting: true }));
    expect(result).toMatchObject({ updated: 1 });
    expect(await alternativesOf(has.id)).toEqual(["A1"]);
    expect(await alternativesOf(none.id)).toEqual(["A2"]);
  });

  it("asks the card's rules again under the locks, and waits for a holder of the place", async () => {
    const places = await makePlaces("ZL Lager", ["A1", "A2"]);
    const item = await makeArticle("AP-8");
    const plan = await planArticleLocationImport(file([["AP-8", "ZL Lager", "A1"], ["AP-8", "ZL Lager", "A2"]]), repo);
    expect(plan.hasErrors).toBe(false);

    // A1 becomes the huvudplats meanwhile: the set is refused, nothing written.
    await db.update(articles).set({ defaultLocationId: places["A1"]!.id }).where(eq(articles.id, item.id));
    await expect(repo.executeArticleLocationPlan(plan)).rejects.toThrow(/Huvudplatsen kan inte också vara en alternativ lagerplats/);
    expect(await alternativesOf(item.id)).toEqual([]);
    await db.update(articles).set({ defaultLocationId: null }).where(eq(articles.id, item.id));

    // A Spärra in progress: the commit waits for the place, then refuses.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let holding!: () => void;
    const holds = new Promise<void>((resolve) => (holding = resolve));
    const blocker = db.transaction(async (tx) => {
      await tx.update(stockLocations).set({ blocked: true, blockedAt: new Date() }).where(eq(stockLocations.id, places["A2"]!.id));
      holding();
      await held;
    });
    await holds;
    const commit = repo.executeArticleLocationPlan(plan).then(
      () => "written",
      (err: unknown) => err
    );
    await waitForLockWaiter().finally(release);
    await blocker;
    expect(await commit).toBeInstanceOf(ImportRegisterConflictError);
    expect(await alternativesOf(item.id)).toEqual([]);
  });

  it("is recognised before the article file and the saldo file", () => {
    expect(detectImportEntity(["Artikelnummer", "Alternativ plats: lager", "Alternativ lagerplats"])).toBe("articleLocations");
    expect(detectImportEntity(["Artikelnummer", "Alternativ lagerplats"])).toBe("articleLocations");
  });
});

describe("Prislistepriser", () => {
  const HEADERS = ["Prislista", "Prislistans namn", "Valuta", "Artikelnummer", "Från antal", "Pris"];
  const file = (rows: string[][], extra = {}) => input("priceListPrices", HEADERS, rows, extra);
  const rowsOf = async (code: string) =>
    (
      await db
        .select({ articleNumber: articles.articleNumber, fromQuantity: priceListRows.fromQuantity, unitPrice: priceListRows.unitPrice })
        .from(priceListRows)
        .innerJoin(priceLists, eq(priceLists.id, priceListRows.priceListId))
        .innerJoin(articles, eq(articles.id, priceListRows.articleId))
        .where(eq(priceLists.code, code))
        .orderBy(asc(articles.articleNumber), asc(priceListRows.fromQuantity))
    ).map((r) => `${r.articleNumber} ${Number(r.fromQuantity)} ${Number(r.unitPrice)}`);

  it("creates a missing list (name = code, SEK) and replaces the rows per (price list, article)", async () => {
    await makeArticle("PP-1");
    await makeArticle("PP-2");
    const first = [["ZLA", "", "", "PP-1", "", "100"], ["ZLA", "", "", "PP-1", "10", "90,5"], ["ZLA", "", "", "PP-2", "1", "7"], ["ZLE", "ZL Export", "eur", "PP-1", "", "9"]];
    const preview = await imports.preview("priceListPrices", file(first));
    expect(errorsOf(preview)).toEqual([]);
    expect(preview.willCreate).toMatchObject({ priceLists: ["ZLA", "ZLE · ZL Export"] });
    const result = await imports.commit("priceListPrices", file(first));
    expect(result).toMatchObject({ created: 3, updated: 0, registersCreated: { priceLists: ["ZLA", "ZLE · ZL Export"] } });
    expect(await db.select({ code: priceLists.code, name: priceLists.name, currency: priceLists.currency }).from(priceLists).where(sql`${priceLists.code} like 'ZL%'`).orderBy(asc(priceLists.code))).toEqual([
      { code: "ZLA", name: "ZLA", currency: "SEK" },
      { code: "ZLE", name: "ZL Export", currency: "EUR" },
    ]);
    expect(await rowsOf("ZLA")).toEqual(["PP-1 1 100", "PP-1 10 90.5", "PP-2 1 7"]);

    // PP-1's set is replaced (10 goes, 50 comes, 1 changes); PP-2 is not in the file.
    const second = [["ZLA", "", "", "PP-1", "1", "101"], ["zla", "", "SEK", "PP-1", "50", "80"]];
    expect((await imports.preview("priceListPrices", file(second))).summary).toMatchObject({ update: 2, create: 0 });
    expect(await imports.commit("priceListPrices", file(second))).toMatchObject({ created: 0, updated: 1 });
    expect(await rowsOf("ZLA")).toEqual(["PP-1 1 101", "PP-1 50 80", "PP-2 1 7"]);

    // The same file again: nothing to do. Hoppa över: a pair with rows stays.
    expect((await imports.preview("priceListPrices", file(second))).summary).toMatchObject({ skip: 2, update: 0, create: 0 });
    await imports.commit("priceListPrices", file([["ZLA", "", "", "PP-1", "1", "5"]], { skipExisting: true }));
    expect(await rowsOf("ZLA")).toEqual(["PP-1 1 101", "PP-1 50 80", "PP-2 1 7"]);
  });

  it("finds the list on its name when no code matches; another name warns, another currency is a row error", async () => {
    await db.insert(priceLists).values({ code: "ZLB", name: "ZL Bas", currency: "SEK" });
    await makeArticle("PP-3");
    const preview = await imports.preview(
      "priceListPrices",
      file([
        ["zl bas", "", "", "PP-3", "", "10"],
        ["ZLB", "Annat namn", "", "PP-3", "5", "9"],
        ["ZLB", "", "EUR", "PP-3", "20", "8"],
        ["ZLB", "", "", "PP-3", "5", "7"],
        ["ZLB", "", "", "PP-X", "", "7"],
        ["ZLB", "", "", "PP-3", "0", "7"],
        ["ZLB", "", "", "PP-3", "30", "-1"],
        ["ZLB", "", "", "PP-3", "40", ""],
        ["", "", "", "PP-3", "", "1"],
        ["ZLN", "ZL Bas", "", "PP-3", "", "1"],
        ["ZLM", "", "kronor", "PP-3", "", "1"],
        ["ZLB", "", "", "PP-3", "60", "1,23456"],
      ])
    );
    expect(errorsOf(preview)).toEqual([
      [4, "Prislistan ZLB har valutan SEK, filen säger EUR — en prislistas valuta ändras inte av importen"],
      [5, "Samma prislista, artikel och Från antal (5) står flera gånger i filen"],
      [6, "Artikeln PP-X finns inte i artikelregistret"],
      [7, "Från antal måste vara större än 0"],
      [8, "Priset kan inte vara negativt"],
      [9, "Pris saknas"],
      [10, "Prislista saknas"],
      [11, "Det finns redan en prislista som heter ZL Bas — ange ett annat namn i Prislistans namn"],
      [12, expect.stringContaining("Ogiltig valuta 'KRONOR'")],
    ]);
    expect(preview.rows[1]!.warnings).toEqual(["Prislistan ZLB heter ZL Bas — namnet ändras inte av importen"]);
    expect(preview.rows[11]!.warnings.join()).toContain("avrundas till 1.2346");
  });

  it("locks the pair's rows FOR UPDATE: the commit waits for a writer of a row, then diffs against what it wrote", async () => {
    const [list] = await db.insert(priceLists).values({ code: "ZLC", name: "ZL C", currency: "SEK" }).returning();
    const item = await makeArticle("PP-4");
    const [row] = await db.insert(priceListRows).values({ priceListId: list!.id, articleId: item.id, fromQuantity: "1", unitPrice: "10" }).returning();
    const plan = await planPriceListPriceImport(file([["ZLC", "", "", "PP-4", "1", "12"], ["ZLC", "", "", "PP-4", "5", "11"]]), repo);

    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let holding!: () => void;
    const holds = new Promise<void>((resolve) => (holding = resolve));
    const writer = db.transaction(async (tx) => {
      // Another writer changes the price the plan read, and holds the row.
      await tx.update(priceListRows).set({ unitPrice: "12.0000" }).where(eq(priceListRows.id, row!.id));
      holding();
      await held;
    });
    await holds;
    const commit = repo.executePriceListPricePlan(plan).then(
      (result) => result,
      (err: unknown) => err
    );
    await waitForLockWaiter().finally(release);
    await writer;
    expect(await commit).toMatchObject({ created: 0, updated: 1 });
    expect(await rowsOf("ZLC")).toEqual(["PP-4 1 12", "PP-4 5 11"]);
    // The row kept its id: an unchanged step is not deleted and inserted.
    expect((await db.select().from(priceListRows).where(and(eq(priceListRows.id, row!.id)))).length).toBe(1);
  });

  it("a list whose currency changed after the preview stops the commit", async () => {
    await db.insert(priceLists).values({ code: "ZLD", name: "ZL D", currency: "SEK" });
    await makeArticle("PP-5");
    const plan = await planPriceListPriceImport(file([["ZLD", "", "", "PP-5", "", "12"]]), repo);
    await db.update(priceLists).set({ currency: "EUR" }).where(eq(priceLists.code, "ZLD"));
    await expect(repo.executePriceListPricePlan(plan)).rejects.toThrow(ImportRegisterConflictError);
    expect(await rowsOf("ZLD")).toEqual([]);
  });

  it("a currency change that waited for the import sees the rows it wrote", async () => {
    const [list] = await db.insert(priceLists).values({ code: "ZLF", name: "ZL F", currency: "SEK" }).returning();
    const item = await makeArticle("PP-6");
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let holding!: () => void;
    const holds = new Promise<void>((resolve) => (holding = resolve));
    const importing = db.transaction(async (tx) => {
      // The import's lock on the list, then a row.
      await tx.select({ id: priceLists.id }).from(priceLists).where(eq(priceLists.id, list!.id)).for("share");
      await tx.insert(priceListRows).values({ priceListId: list!.id, articleId: item.id, fromQuantity: "1", unitPrice: "10" });
      holding();
      await held;
    });
    await holds;
    const change = createSalesRepository(db).updatePriceList(list!.id, { currency: "EUR" }, { requireNoRows: true });
    await waitForLockWaiter().finally(release);
    await importing;
    expect(await change).toBe("has_rows");
    expect((await db.select().from(priceLists).where(eq(priceLists.id, list!.id)))[0]).toMatchObject({ currency: "SEK" });
    // Without rows the currency still changes, and a list that is gone is null.
    await db.delete(priceListRows).where(eq(priceListRows.priceListId, list!.id));
    expect(await createSalesRepository(db).updatePriceList(list!.id, { currency: "EUR" }, { requireNoRows: true })).toMatchObject({ currency: "EUR" });
    expect(await createSalesRepository(db).updatePriceList("11111111-1111-4111-8111-111111111111", { currency: "EUR" }, { requireNoRows: true })).toBeNull();
  });

  it("two lists whose codes differ in case only are two lists", async () => {
    await db.insert(priceLists).values([{ code: "ZLG", name: "ZL Stor", currency: "SEK" }, { code: "ZLg", name: "ZL Liten", currency: "SEK" }]);
    await makeArticle("PP-7");
    await imports.commit("priceListPrices", file([["ZLG", "", "", "PP-7", "1", "10"], ["ZLg", "", "", "PP-7", "1", "20"]]));
    expect(await rowsOf("ZLG")).toEqual(["PP-7 1 10"]);
    expect(await rowsOf("ZLg")).toEqual(["PP-7 1 20"]);
  });

  it("is recognised after the customer's and the supplier's price files", () => {
    expect(detectImportEntity(HEADERS)).toBe("priceListPrices");
    expect(detectImportEntity(["Artikelnummer", "Kund", "Prislista", "Pris"])).toBe("customerPrices");
    expect(detectImportEntity(["Artikelnummer", "Kundnummer", "Prislista", "Pris"])).toBe("customerPrices");
    expect(detectImportEntity(["Artikelnummer", "Leverantör", "Prislista", "Pris"])).toBe("supplierPrices");
    expect(detectImportEntity(["Artikelnummer", "Leverantörsnummer", "Prislista", "Pris"])).toBe("supplierPrices");
  });
});

describe("Aktiv i kund- och leverantörsfilen", () => {
  it("customers: Ja/Nej, empty = untouched, a new customer without a value is active", async () => {
    const file = (rows: string[][]) => input("customers", ["Kundnummer", "Namn", "Aktiv"], rows);
    await imports.commit("customers", file([["7001", "Aktiv kund", ""], ["7002", "Vilande kund", "Nej"]]));
    const state = async () => Object.fromEntries((await db.select().from(customers)).map((c) => [c.customerNumber, c.active]));
    expect(await state()).toEqual({ "7001": true, "7002": false });
    await imports.commit("customers", file([["7001", "", "0"], ["7002", "", ""]]));
    expect(await state()).toEqual({ "7001": false, "7002": false });
    await imports.commit("customers", file([["7002", "", "Ja"]]));
    expect(await state()).toEqual({ "7001": false, "7002": true });
    expect(errorsOf(await imports.preview("customers", file([["7001", "", "kanske"]])))).toEqual([[2, "Ogiltigt värde 'kanske' för Aktiv — ange Ja eller Nej"]]);
  });

  it("suppliers: Ja/Nej, empty = untouched, a new supplier without a value is active", async () => {
    const file = (rows: string[][]) => input("suppliers", ["Leverantörsnummer", "Namn", "Aktiv"], rows);
    await imports.commit("suppliers", file([["8001", "Aktiv leverantör", ""], ["8002", "Vilande leverantör", "Nej"]]));
    const state = async () => Object.fromEntries((await db.select().from(suppliers)).map((s) => [s.supplierNumber, s.active]));
    expect(await state()).toEqual({ "8001": true, "8002": false });
    await imports.commit("suppliers", file([["8001", "", "Nej"], ["8002", "", ""]]));
    expect(await state()).toEqual({ "8001": false, "8002": false });
    await imports.commit("suppliers", file([["8002", "", "1"]]));
    expect(await state()).toEqual({ "8001": false, "8002": true });
    expect(errorsOf(await imports.preview("suppliers", file([["8001", "", "kanske"]])))).toEqual([[2, "Ogiltigt värde 'kanske' för Aktiv — ange Ja eller Nej"]]);
  });
});

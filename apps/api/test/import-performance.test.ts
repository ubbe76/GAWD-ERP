import { createStockLocationSchema, updateSystemSettingsSchema } from "@navet/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { articleUnits, articles, db, stockLocations, systemSettings, units } from "@navet/db";
import { createArticleRepository } from "../src/modules/article/repository/article.repository.js";
import { createArticleService } from "../src/modules/article/service/article.service.js";
import { changedRows } from "../src/modules/import/repository/changed-rows.js";
import { createImportRepository, type ImportRepository } from "../src/modules/import/repository/import.repository.js";
import { createImportService } from "../src/modules/import/service/import.service.js";
import type { StockBalanceImportPlan } from "../src/modules/import/service/stock-balances.js";
import { createStockRepository } from "../src/modules/stock/repository/stock.repository.js";
import { BATCH_TRACKING_ENABLED_KEY } from "../src/modules/stock/service/batch-tracking.js";
import { createStockService } from "../src/modules/stock/service/stock.service.js";
import { parsed } from "./helpers/parsed.js";
import { testSystemService } from "./helpers/services.js";

// The import's two shortcuts (import.md, Tidsåtgången): the saldoimport
// books its rows in sets, and a row update that would change nothing is not
// written. Neither may change what an import does — the stock log is the
// same rows in the same order as row by row, and a row is only skipped when
// it holds the file's values at the moment of the write.

const articleService = createArticleService(createArticleRepository(db));
const stockService = createStockService(createStockRepository(db));
const repository = createImportRepository(db);
const imports = createImportService(repository);

const TRUNCATE = sql`TRUNCATE stock_count_sessions, stock_transactions, stock_locations, warehouses, customer_prices, article_suppliers, bom_components, routing_operations, article_units, work_centers, articles, customers, suppliers CASCADE`;
const resetSetting = () => db.delete(systemSettings).where(eq(systemSettings.key, BATCH_TRACKING_ENABLED_KEY));

beforeEach(async () => {
  await db.execute(TRUNCATE);
  await resetSetting();
});

afterAll(async () => {
  await db.execute(TRUNCATE);
  await resetSetting();
});

const file = (fields: string[], rows: string[][], extra: Record<string, unknown> = {}) => ({
  mapping: Object.fromEntries(fields.map((field) => [field, field])),
  rows,
  ...extra,
});

describe("saldoimporten i satser", () => {
  const STOCK_FIELDS = ["articleNumber", "warehouseName", "locationName", "quantity", "unitCost", "batchNumber"];
  const stock = (rows: string[][]) => file(STOCK_FIELDS, rows);

  // The log in the order the rows were written. They all carry the
  // transaction's time, so the heap order (ctid) is the only trace of it: a
  // multi-row insert writes its rows in VALUES order, and the test
  // databases never reuse space (setup.ts).
  async function log() {
    const rows = await db.execute<{ article: string; place: string; delta: string; cost: string | null; batch: string | null; note: string | null; kind: string }>(sql`
      SELECT a.article_number AS article, l.name AS place, t.quantity_delta::text AS delta, t.unit_cost::text AS cost,
             b.batch_number AS batch, t.note, t.transaction_type::text AS kind
      FROM stock_transactions t
      JOIN articles a ON a.id = t.article_id
      JOIN stock_locations l ON l.id = t.location_id
      LEFT JOIN stock_batches b ON b.id = t.batch_id
      ORDER BY t.ctid
    `);
    return [...rows].map((row) => {
      expect(row.note).toBe("Import av lagersaldo");
      expect(row.kind).toBe("inventory_adjustment");
      return `${row.article} ${row.place} ${row.delta} ${row.cost ?? "-"} ${row.batch ?? "-"}`;
    });
  }

  async function makeArticle(articleNumber: string, patch: Record<string, unknown> = {}) {
    return articleService.createArticle({ articleNumber, name: articleNumber, type: "purchased", unit: "st", active: true, ...patch } as never);
  }

  it("books a mixed file as the same rows in the same order as row by row", async () => {
    await testSystemService.updateSettings(parsed(updateSystemSettingsSchema, { batchTrackingEnabled: true }));
    const warehouse = await stockService.createWarehouse({ name: "Huvudlager", active: true });
    const place = (name: string, fixed: boolean) =>
      stockService.createLocation(parsed(createStockLocationSchema, { warehouseId: warehouse!.id, name, active: true, fixed }));
    await place("P1", true);
    const fast = await place("P2", true);
    const temporary = await place("T", false);
    await makeArticle("NY", { standardCost: 1 });
    await makeArticle("OKAD", { standardCost: 1 });
    await makeArticle("MINSKAD", { standardCost: 1 });
    await makeArticle("TOMD", { standardCost: 1 });
    const onTemporary = await makeArticle("TEMP", { standardCost: 1, defaultLocationId: temporary.id });
    await makeArticle("EFTER", { standardCost: 9 });
    await makeArticle("SAMMA", { standardCost: 1 });
    await makeArticle("BATCH", { standardCost: 1, batchTracked: true });

    await imports.commit(
      "stockBalances",
      stock([
        ["OKAD", "Huvudlager", "P1", "10", "", ""],
        ["MINSKAD", "Huvudlager", "P1", "10", "", ""],
        ["TOMD", "Huvudlager", "P2", "10", "", ""],
        ["TEMP", "Huvudlager", "T", "4", "", ""],
        ["SAMMA", "Huvudlager", "P1", "7", "", ""],
        ["BATCH", "Huvudlager", "P1", "5", "", "B1"],
      ])
    );
    const seeded = (await log()).length;
    expect(seeded).toBe(6);

    // New, increased, a batch row in between, decreased, a temporary place
    // emptied and then used by the NEXT row, a fast place emptied, unchanged.
    const result = await imports.commit(
      "stockBalances",
      stock([
        ["NY", "Huvudlager", "P9", "3", "2", ""],
        ["OKAD", "Huvudlager", "P1", "15", "4", ""],
        ["BATCH", "Huvudlager", "P1", "2", "", "B1"],
        ["MINSKAD", "Huvudlager", "P1", "6", "8", ""],
        ["TEMP", "Huvudlager", "T", "0", "", ""],
        ["EFTER", "Huvudlager", "T", "5", "", ""],
        ["TOMD", "Huvudlager", "P2", "0", "", ""],
        ["SAMMA", "Huvudlager", "P1", "7", "", ""],
      ])
    );
    expect(result).toMatchObject({ created: 2, updated: 5, skipped: 1, registersCreated: { stockLocations: ["Huvudlager / P9"] } });
    expect((await log()).slice(seeded)).toEqual([
      "NY P9 3.0000 2.0000 -",
      "OKAD P1 5.0000 4.0000 -",
      "BATCH P1 -3.0000 - B1",
      // A decrease carries no cost, whatever the file's À-pris says.
      "MINSKAD P1 -4.0000 - -",
      "TEMP T -4.0000 - -",
      "EFTER T 5.0000 9.0000 -",
      "TOMD P2 -10.0000 - -",
    ]);

    // The temporary place was retired when TEMP's row emptied it — the
    // article lost it as its huvudplats — and revived by EFTER's row after
    // it (the insert's trigger). Booked as one set, EFTER's row would have
    // been there first and the place never retired.
    const [article] = await db.select({ defaultLocationId: articles.defaultLocationId }).from(articles).where(eq(articles.id, onTemporary.id));
    expect(article!.defaultLocationId).toBeNull();
    const [revived] = await db.select({ active: stockLocations.active }).from(stockLocations).where(eq(stockLocations.id, temporary.id));
    expect(revived!.active).toBe(true);
    // A fast place that runs empty stays.
    const [emptied] = await db.select({ active: stockLocations.active }).from(stockLocations).where(eq(stockLocations.id, fast.id));
    expect(emptied!.active).toBe(true);
  });

  it("lets a second row of the same article and place read the first one's booking", async () => {
    await makeArticle("DUBBEL", { standardCost: 3 });
    // The planner refuses the same place twice; at commit two rows can still
    // meet (a place the plan took for another one). The plan is changed on
    // its way to the repository to get there.
    const meeting: ImportRepository = {
      ...repository,
      executeStockBalancePlan: (plan: StockBalanceImportPlan) => {
        plan.balances[1]!.target = plan.balances[0]!.target;
        return repository.executeStockBalancePlan(plan);
      },
    };
    const result = await createImportService(meeting).commit(
      "stockBalances",
      stock([
        ["DUBBEL", "Huvudlager", "P1", "5", "", ""],
        ["DUBBEL", "Huvudlager", "P2", "3", "", ""],
      ])
    );
    expect(result).toMatchObject({ created: 1, updated: 1 });
    expect(await log()).toEqual(["DUBBEL P1 5.0000 3.0000 -", "DUBBEL P1 -2.0000 - -"]);
  });

  it("books more rows than one set holds, in the file's order", async () => {
    const numbers = Array.from({ length: 620 }, (_, i) => `S-${String(i + 1).padStart(4, "0")}`);
    await imports.commit("articles", file(["articleNumber", "name", "standardCost"], numbers.map((n) => [n, n, "2"])));
    const rows = numbers.map((n, i) => [n, "Huvudlager", `H${(i % 7) + 1}`, String(i + 1), "", ""]);
    const result = await imports.commit("stockBalances", stock(rows));
    expect(result).toMatchObject({ created: 620, updated: 0 });
    expect(await log()).toEqual(numbers.map((n, i) => `${n} H${(i % 7) + 1} ${i + 1}.0000 2.0000 -`));
    // Read in again: nothing is booked.
    expect(await imports.commit("stockBalances", stock(rows))).toMatchObject({ created: 0, updated: 0, skipped: 620 });
    expect(await log()).toHaveLength(620);
  });
});

// Seven register files over the same few articles, as an export gives them.
const N = 4;
const made = (i: number) => `T-${i}`;
const bought = (i: number) => `K-${i}`;
function registerFiles() {
  const range = Array.from({ length: N }, (_, i) => i + 1);
  return {
    suppliers: file(["supplierNumber", "name", "city"], [["L1", "Leverantör 1", "Borås"], ["L2", "Leverantör 2", "Skara"]]),
    customers: file(["customerNumber", "name", "city"], [["C1", "Kund 1", "Lund"], ["C2", "Kund 2", "Umeå"]]),
    workCenters: file(["code", "name", "hourlyRate"], [["101", "Svarv", "650"]]),
    articles: file(
      ["articleNumber", "name", "type", "unitCode", "standardCost", "weight"],
      range.flatMap((i) => [
        [made(i), `Tillverkad ${i}`, "Tillverkad", "st", "100", "1,5"],
        [bought(i), `Köpt ${i}`, "Köpt", "st", "10", ""],
      ])
    ),
    articleUnits: file(["articleNumber", "unitCode", "factor"], range.flatMap((i) => [[made(i), "kg", "2"], [bought(i), "kg", "4"]])),
    routing: file(
      ["articleNumber", "sequenceNo", "workCenterCode", "setupTime", "runTimePerUnit", "description"],
      range.flatMap((i) => [[made(i), "10", "101", "15", "2", "Svarva"], [made(i), "20", "101", "5", "1", ""]]),
      { updateExisting: true }
    ),
    bom: file(["articleNumber", "componentNumber", "quantity"], range.map((i) => [made(i), bought(i), "2"]), { updateExisting: true }),
    supplierPrices: file(
      ["articleNumber", "supplierNumber", "price", "isPrimary"],
      range.flatMap((i) => [[bought(i), "L1", "8", "Ja"], [bought(i), "L2", "9", "Nej"]])
    ),
    customerPrices: file(["articleNumber", "customerNumber", "price"], range.map((i) => [made(i), "C1", "150"])),
  } as const;
}
type RegisterEntity = keyof ReturnType<typeof registerFiles>;
const ORDER: RegisterEntity[] = ["suppliers", "customers", "workCenters", "articles", "articleUnits", "routing", "bom", "supplierPrices", "customerPrices"];

// The table each file's row updates write, and a column of it the file sets.
const WRITES: { entity: RegisterEntity; table: string; column: string; other: string; execute: keyof ImportRepository; rows: number }[] = [
  { entity: "suppliers", table: "suppliers", column: "name", other: "'Annat namn'", execute: "executeSupplierPlan", rows: 2 },
  { entity: "customers", table: "customers", column: "name", other: "'Annat namn'", execute: "executeCustomerPlan", rows: 2 },
  { entity: "articles", table: "articles", column: "name", other: "'Annat namn'", execute: "executeArticlePlan", rows: 2 * N },
  { entity: "articleUnits", table: "article_units", column: "quantity_per_base", other: "0.123", execute: "executeArticleUnitPlan", rows: 2 * N },
  { entity: "routing", table: "routing_operations", column: "setup_time", other: "99", execute: "executeRoutingPlan", rows: 2 * N },
  { entity: "bom", table: "bom_components", column: "quantity", other: "99", execute: "executeBomPlan", rows: N },
  { entity: "supplierPrices", table: "article_suppliers", column: "price", other: "99", execute: "executeSupplierPricePlan", rows: 2 * N },
  { entity: "customerPrices", table: "customer_prices", column: "unit_price", other: "99", execute: "executeCustomerPricePlan", rows: N },
];

async function seedRegisters() {
  const files = registerFiles();
  for (const entity of ORDER) await imports.commit(entity, files[entity]);
  return files;
}

// id -> the row version (xmin changes with every write of the row) and the
// column's value.
async function versions(table: string, column: string): Promise<Record<string, string>> {
  const rows = await db.execute<{ id: string; version: string; value: string | null }>(
    sql`SELECT ctid::text AS id, xmin::text AS version, ${sql.raw(column)}::text AS value FROM ${sql.raw(table)} ORDER BY ctid`
  );
  return Object.fromEntries([...rows].map((row) => [row.id, `${row.version} ${row.value}`]));
}
async function values(table: string, column: string): Promise<string[]> {
  const rows = await db.execute<{ value: string | null }>(sql`SELECT ${sql.raw(column)}::text AS value FROM ${sql.raw(table)} ORDER BY 1`);
  return [...rows].map((row) => String(row.value));
}

describe("rader som inget ändrar skrivs inte", () => {
  it("a file read in again writes no row, and counts its rows as before", async () => {
    const files = await seedRegisters();
    const [stamp] = await db.select({ at: sql<string>`max(${articles.updatedAt})::text` }).from(articles);
    const before = new Map<string, Record<string, string>>();
    for (const write of WRITES) before.set(write.table, await versions(write.table, write.column));

    for (const write of WRITES) {
      const result = await imports.commit(write.entity, files[write.entity]);
      // "updated" still counts every row of the file that exists.
      expect(result, write.entity).toMatchObject({ created: 0, updated: write.rows });
    }
    for (const write of WRITES) {
      expect(Object.keys(before.get(write.table)!), write.table).toHaveLength(write.rows);
      expect(await versions(write.table, write.column), write.table).toEqual(before.get(write.table));
    }
    const [after] = await db.select({ at: sql<string>`max(${articles.updatedAt})::text` }).from(articles);
    expect(after!.at).toBe(stamp!.at);
  });

  it("writes exactly the rows that differ", async () => {
    const files = await seedRegisters();
    const before = await versions("articles", "name");
    const rows = files.articles.rows.map((row, index) => (index === 3 ? [row[0]!, "Nytt namn", ...row.slice(2)] : row));
    await imports.commit("articles", { ...files.articles, rows });
    const after = await versions("articles", "name");
    const written = Object.keys({ ...before, ...after }).filter((id) => before[id] !== after[id]);
    // One row got a new version (its old ctid is gone, a new one is there).
    expect(written).toHaveLength(2);
    expect(await values("articles", "name")).toContain("Nytt namn");

    // The primary supplier stays the primary one without being demoted and
    // promoted again; a file that moves the flag writes both rows.
    const prices = await versions("article_suppliers", "is_primary");
    const moved = files.supplierPrices.rows.map((row, index) => (index < 2 ? [row[0]!, row[1]!, row[2]!, index === 0 ? "Nej" : "Ja"] : row));
    await imports.commit("supplierPrices", { ...files.supplierPrices, rows: moved });
    const pricesAfter = await versions("article_suppliers", "is_primary");
    expect(Object.keys({ ...prices, ...pricesAfter }).filter((id) => prices[id] !== pricesAfter[id])).toHaveLength(4);
    const flags = await db.execute<{ supplier: string; n: string }>(sql`
      SELECT s.supplier_number AS supplier, count(*)::text AS n
      FROM article_suppliers c JOIN suppliers s ON s.id = c.supplier_id
      WHERE c.is_primary GROUP BY 1 ORDER BY 1
    `);
    expect([...flags]).toEqual([{ supplier: "L1", n: String(N - 1) }, { supplier: "L2", n: "1" }]);
  });

  // The plan is made first and without locks. A change that somebody commits
  // between the plan and the write must not survive a row the plan took for
  // unchanged: the comparison is made at the write, not from the plan's read.
  it.each(WRITES)("$entity: a change made after the plan gets the file's value back", async (write) => {
    const files = await seedRegisters();
    const stored = await values(write.table, write.column);
    const execute = repository[write.execute] as (...args: unknown[]) => Promise<unknown>;
    let changed = 0;
    const raced = {
      ...repository,
      [write.execute]: async (...args: unknown[]) => {
        // Somebody else's committed change of every row, after the plan.
        const rows = await db.execute(sql`UPDATE ${sql.raw(write.table)} SET ${sql.raw(write.column)} = ${sql.raw(write.other)} RETURNING 1`);
        changed = [...rows].length;
        return execute(...args);
      },
    } as ImportRepository;
    await createImportService(raced).commit(write.entity, files[write.entity]);
    expect(changed).toBe(write.rows);
    expect(await values(write.table, write.column)).toEqual(stored);
  });
});

describe("changedRows", () => {
  it("compares as the column stores the value, and only what the update sets", async () => {
    await imports.commit(
      "articles",
      file(["articleNumber", "name", "standardCost", "weight"], [["CR-1", "Ett", "12,5", ""], ["CR-2", "Två", "", "3"], ["CR-3", "Tre", "1", "1"]])
    );
    const rows = await db.select({ id: articles.id, articleNumber: articles.articleNumber }).from(articles).orderBy(articles.articleNumber);
    const [one, two, three] = rows.map((row) => row.id) as [string, string, string];
    const missing = "11111111-1111-4111-8111-111111111111";

    expect(
      await changedRows(db, articles, [
        // Named twice (below): both are written, whatever they set.
        { key: { id: one }, set: { name: "Ett" } },
        // null against null, the same number written another way, and a
        // column the update leaves out (undefined) is not compared.
        { key: { id: two }, set: { standardCost: undefined, nameEn: null, weight: "3.0", profile: null } },
        // One value of several differs.
        { key: { id: three }, set: { name: "Tre", weight: "1.5" } },
        { key: { id: one }, set: {} },
        // A row that is gone: the UPDATE would have matched nothing.
        { key: { id: missing }, set: { name: "Finns inte" } },
      ])
    ).toEqual([true, false, true, true, false]);
    // As the column stores it: the same number, text, flag and enum value —
    // and a number that rounds to the stored one at the column's scale.
    expect(
      await changedRows(db, articles, [
        { key: { id: one }, set: { standardCost: "12.50", name: "Ett", active: true, type: "purchased", tracking: "none" } },
        { key: { id: three }, set: { weight: "1.0001" } },
      ])
    ).toEqual([false, false]);
    // A value against null, and null against a value.
    expect(await changedRows(db, articles, [{ key: { id: one }, set: { standardCost: "12.50" } }])).toEqual([false]);
    expect(await changedRows(db, articles, [{ key: { id: one }, set: { weight: "2" } }])).toEqual([true]);
    expect(await changedRows(db, articles, [{ key: { id: one }, set: { standardCost: null } }])).toEqual([true]);
    expect(await changedRows(db, articles, [{ key: { id: two }, set: { profile: { shape: "round_bar", diameter: 20 } } }])).toEqual([true]);
    expect(await changedRows(db, articles, [])).toEqual([]);
    await expect(changedRows(db, articles, [{ key: { id: one }, set: { noSuchColumn: 1 } }])).rejects.toThrow("unknown column");
  });

  it("takes a key of two columns", async () => {
    await imports.commit("articles", file(["articleNumber", "name"], [["CR-4", "Fyra"]]));
    await imports.commit("articleUnits", file(["articleNumber", "unitCode", "factor"], [["CR-4", "kg", "4"]]));
    const [row] = await db
      .select({ articleId: articleUnits.articleId, unitId: articleUnits.unitId })
      .from(articleUnits)
      .innerJoin(units, eq(units.id, articleUnits.unitId))
      .where(eq(units.code, "kg"));
    const key = { articleId: row!.articleId, unitId: row!.unitId };
    expect(
      await changedRows(db, articleUnits, [{ key, set: { quantityPerBase: "0.25" } }])
    ).toEqual([false]);
    expect(await changedRows(db, articleUnits, [{ key, set: { quantityPerBase: "0.5" } }])).toEqual([true]);
  });
});

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import { db, articleGroups, customers, employees, instrumentAssignments, measuringInstruments, numberSeries, paymentTerms, stockCountSessions, stockLocations, stockTransactions, units, warehouses, deviationReasons } from "@navet/db";
import { getOrCreateFallbackLocation } from "../src/modules/stock/service/location-resolver.js";
import { buildApp } from "../src/app.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { createMeasuringInstrumentService } from "../src/modules/quality/service/measuring-instrument.service.js";
import { listMeasuringInstrumentsQuerySchema, type MeasuringInstrumentStatus } from "@navet/shared";
import { DEMO_DATA, DEMO_LOCATIONS } from "../src/modules/demo/service/demo-data.js";
import { createDemoDataService } from "../src/modules/demo/service/demo-data.service.js";
import { DEMO_DATA_NOT_AVAILABLE_EXIT, listInProse, runDemoDataCli } from "../src/modules/demo/service/demo-data-cli.js";
import { findDemoBlockers } from "../src/modules/demo/repository/demo-data.repository.js";

// Exempeldata through `gawd exempeldata` (src/cli/exempeldata.ts →
// runDemoDataCli; the user 2026-12-10 moved it out of the web app): the
// empty-register guard, the one-transaction write, the exit codes and the
// Swedish lines the terminal shows — and no web route left.

const TRUNCATE = sql`TRUNCATE articles, customers, suppliers, work_centers, measuring_instruments, employees, production_groups, article_groups, payment_terms, deviation_reasons, audit_log, user_settings, users CASCADE`;

// Warehouses and stock counts are not truncated by TRUNCATE above, so the
// tests' own ones are removed here — before every test, so a test that failed
// halfway cannot leave them behind for the next run.
const TEST_WAREHOUSES = ["Aaa-lager", "A-lager 1", "A-lager 2"];

async function cleanLocations() {
  await db.delete(stockCountSessions).where(eq(stockCountSessions.countNumber, "INV-DEMO"));
  await db.delete(stockLocations).where(inArray(stockLocations.name, Object.values(DEMO_LOCATIONS)));
  await db.delete(warehouses).where(inArray(warehouses.name, TEST_WAREHOUSES));
}

// One run of `gawd exempeldata`: the exit code and what it printed.
async function run() {
  const lines: string[] = [];
  const code = await runDemoDataCli(createDemoDataService(db), (line) => lines.push(line));
  return { code, lines };
}

beforeEach(async () => {
  await db.execute(TRUNCATE);
  await cleanLocations();
});

afterAll(async () => {
  await db.execute(TRUNCATE);
  await cleanLocations();
});

describe("exempeldata — gawd exempeldata", () => {
  it("is available on empty registers and creates the whole company in one go", async () => {
    expect(await findDemoBlockers(db)).toEqual([]);
    const [before] = await db.select().from(numberSeries).where(eq(numberSeries.key, "customer"));

    const created = await createDemoDataService(db).create(null);
    expect(created).toEqual({
      articles: DEMO_DATA.articles.length,
      workCenters: DEMO_DATA.workCenters.length,
      customers: DEMO_DATA.customers.length,
      suppliers: DEMO_DATA.suppliers.length,
      employees: DEMO_DATA.employees.length,
      measuringInstruments: DEMO_DATA.instruments.length,
      stockTransactions: DEMO_DATA.articles.filter((a) => a.openingStock).length,
    });

    const [after] = await db.select().from(numberSeries).where(eq(numberSeries.key, "customer"));
    expect(after!.nextNumber).toBe(before!.nextNumber + DEMO_DATA.customers.length);

    const rows = await db.select().from(stockTransactions);
    const plate = DEMO_DATA.articles.find((a) => a.articleNumber === "1001")!;
    const plateRow = rows.find((r) => r.note?.includes("Exempeldata") && Number(r.quantityDelta) === plate.openingStock);
    expect(plateRow?.transactionType).toBe("inventory_adjustment");
    expect(Number(plateRow?.unitCost)).toBe(780);
    expect(await findDemoBlockers(db)).toEqual(["articles", "customers", "suppliers", "workCenters", "employees", "measuringInstruments"]);

    // Kvalitet: the Avvikelseorsaker with their flags.
    const reasons = await db.select().from(deviationReasons);
    expect(reasons.map((r) => r.name).sort()).toEqual(DEMO_DATA.deviationReasons.map((r) => r.name).sort());
    expect(reasons.find((r) => r.code === "MASKIN")).toMatchObject({ appliesInternal: true, appliesScrap: true, appliesCustomer: false });
  });

  it("keeps an Avvikelseorsak that already exists under the same code or name", async () => {
    await db.insert(deviationReasons).values({ code: "TRANSP", name: "Skadad i transport", appliesSupplier: true });
    await db.insert(deviationReasons).values({ code: "MF", name: "Maskinfel", appliesInternal: true });
    expect((await run()).code).toBe(0);
    const reasons = await db.select().from(deviationReasons);
    expect(reasons).toHaveLength(DEMO_DATA.deviationReasons.length);
    expect(reasons.find((r) => r.code === "TRANSP")!.name).toBe("Skadad i transport");
    expect(reasons.find((r) => r.name === "Maskinfel")!.code).toBe("MF");
  });

  it("says what it created and exits 0", async () => {
    expect(await run()).toEqual({
      code: 0,
      lines: [
        `Exempeldata skapad: ${DEMO_DATA.articles.length} artiklar, ${DEMO_DATA.customers.length} kunder, ` +
          `${DEMO_DATA.suppliers.length} leverantörer, ${DEMO_DATA.workCenters.length} resurser, ${DEMO_DATA.employees.length} anställda, ` +
          `${DEMO_DATA.instruments.length} mätinstrument och ingående lagersaldon.`,
      ],
    });
  });

  it("refuses a second run with exit code 3 and says what is already there", async () => {
    await run();
    expect(await run()).toEqual({
      code: DEMO_DATA_NOT_AVAILABLE_EXIT,
      lines: ["Exempeldata kan bara skapas på en tom installation — det finns redan artiklar, kunder, leverantörer, resurser, anställda och mätinstrument. Ingenting har ändrats."],
    });
  });

  it("refuses an installation with a single customer and writes nothing", async () => {
    await db.insert(customers).values({ customerNumber: "K-1", name: "Befintlig kund" });
    const result = await run();
    expect(result.code).toBe(DEMO_DATA_NOT_AVAILABLE_EXIT);
    expect(result.lines[0]).toContain("det finns redan kunder.");
    expect(await db.select().from(stockTransactions)).toHaveLength(0);
  });

  it("never mixes its people and instruments with somebody's own", async () => {
    await db.insert(employees).values({ employeeNumber: "1", name: "Egen Anställd" });
    expect((await run()).lines[0]).toContain("det finns redan anställda.");
    await db.delete(employees);
    await db.insert(measuringInstruments).values({ number: "EGET-1", name: "Eget skjutmått" });
    expect((await run()).lines[0]).toContain("det finns redan mätinstrument.");
    expect(await db.select().from(stockTransactions)).toHaveLength(0);
  });

  it("the instruments show every state but Kasserad, numbered in the MI series", async () => {
    expect((await run()).code).toBe(0);
    // The register's own view, with the due-soon window as the installation has it.
    const register = createMeasuringInstrumentService({ db, audit: createAuditRepository(db) });
    const { rows } = await register.list(listMeasuringInstrumentsQuerySchema.parse({}));
    const status = new Map(rows.map((row) => [row.name, row.status]));
    const expected: MeasuringInstrumentStatus[] = ["ok", "due_soon", "overdue", "rejected", "blocked", "uncalibrated", "not_required", "ok"];
    expect(DEMO_DATA.instruments.map((instrument) => status.get(instrument.name))).toEqual(expected);
    expect(rows.every((row) => /^MI-\d+$/.test(row.number))).toBe(true);
    // The last holder in the file has it; the ones before have returned it.
    const holder = new Map(rows.map((row) => [row.name, row.holder?.employeeNumber]));
    expect(DEMO_DATA.instruments.map((instrument) => holder.get(instrument.name))).toEqual(
      DEMO_DATA.instruments.map((instrument) => instrument.holders.at(-1)?.employeeNumber)
    );
    expect(await db.select().from(instrumentAssignments)).toHaveLength(DEMO_DATA.instruments.flatMap((instrument) => instrument.holders).length);
    // Two have measured with the rejected one since it was approved.
    const rejected = await register.get(rows.find((row) => row.status === "rejected")!.id);
    expect(rejected.rejection?.assignments.map((one) => one.employeeNumber)).toEqual(["103", "102"]);
  });

  it("lists the registers in prose", () => {
    expect(listInProse(["kunder"])).toBe("kunder");
    expect(listInProse(["kunder", "resurser"])).toBe("kunder och resurser");
    expect(listInProse(["artiklar", "kunder", "resurser"])).toBe("artiklar, kunder och resurser");
  });

  it("reuses base data that already exists instead of failing on it", async () => {
    await db.insert(paymentTerms).values({ code: "30", name: "30 dagar netto" });
    await db.insert(articleGroups).values({ code: "100", name: "Råvaror" });
    expect((await run()).code).toBe(0);
    expect(await db.select().from(paymentTerms)).toHaveLength(1);
    expect(await db.select().from(articleGroups)).toHaveLength(DEMO_DATA.articleGroups.length);
  });

  it("reuses base data that has the same name under another code", async () => {
    await db.insert(paymentTerms).values({ code: "N30", name: "30 dagar netto" });
    await db.insert(articleGroups).values({ code: "110", name: "Råvaror" });
    expect((await run()).code).toBe(0);
    expect(await db.select().from(paymentTerms)).toHaveLength(1);
    const groups = await db.select().from(articleGroups);
    expect(groups.filter((g) => g.name === "Råvaror").map((g) => g.code)).toEqual(["110"]);
  });

  it("never puts its locations under the *** fallback warehouse", async () => {
    // A fresh installation's only warehouse is the fallback one.
    await getOrCreateFallbackLocation(db);
    expect((await run()).code).toBe(0);
    const rows = await db
      .select({ warehouse: warehouses.name })
      .from(stockLocations)
      .innerJoin(warehouses, eq(warehouses.id, stockLocations.warehouseId))
      .where(inArray(stockLocations.name, Object.values(DEMO_LOCATIONS)));
    expect(rows.map((r) => r.warehouse)).toEqual(["Huvudlager", "Huvudlager"]);
  });

  it("puts its locations under the first warehouse by name when there are several", async () => {
    await db.insert(warehouses).values([{ name: "A-lager 2" }, { name: "A-lager 1" }]);
    expect((await run()).code).toBe(0);
    const rows = await db
      .select({ warehouse: warehouses.name })
      .from(stockLocations)
      .innerJoin(warehouses, eq(warehouses.id, stockLocations.warehouseId))
      .where(inArray(stockLocations.name, Object.values(DEMO_LOCATIONS)));
    expect(rows.map((r) => r.warehouse)).toEqual(["A-lager 1", "A-lager 1"]);
  });

  it("respects a blocking stock count on a reused location: 409 and nothing written", async () => {
    await getOrCreateFallbackLocation(db);
    const [warehouse] = await db.insert(warehouses).values({ name: "Aaa-lager" }).returning({ id: warehouses.id });
    const [location] = await db.insert(stockLocations).values({ warehouseId: warehouse!.id, name: DEMO_LOCATIONS.raw }).returning({ id: stockLocations.id });
    await db.insert(stockCountSessions).values({ countNumber: "INV-DEMO", locationId: location!.id, status: "open", blocksTransactions: true });
    const result = await run();
    expect(result.code).toBe(DEMO_DATA_NOT_AVAILABLE_EXIT);
    expect(result.lines[0]).toMatch(/^Lagerplatsen .* är under inventering \(INV-DEMO\).*Exempeldata har inte skapats\.$/);
    expect(await db.select().from(stockTransactions)).toHaveLength(0);
  });

  it("creates the unit m when it is missing", async () => {
    await db.delete(units).where(eq(units.code, "m"));
    expect((await run()).code).toBe(0);
    expect(await db.select().from(units).where(eq(units.code, "m"))).toHaveLength(1);
  });

  it("lets exactly one of two simultaneous runs through", async () => {
    const results = await Promise.all([run(), run()]);
    expect(results.map((r) => r.code).sort()).toEqual([0, DEMO_DATA_NOT_AVAILABLE_EXIT]);
  });

  it("is no longer anything the web can call", async () => {
    const app = buildApp();
    await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: "admin@example.com", password: "ett-tillräckligt-långt-lösenord", name: "Admin", setupCode: app.setup.code.code },
    });
    const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email: "admin@example.com", password: "ett-tillräckligt-långt-lösenord" } });
    const cookie = login.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
    for (const method of ["GET", "POST"] as const) {
      expect((await app.inject({ method, url: "/api/v1/demo-data", headers: { cookie } })).statusCode).toBe(404);
    }
    expect(await db.select().from(stockTransactions)).toHaveLength(0);
    await app.close();
  });
});

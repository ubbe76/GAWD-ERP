import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { asc, eq, like, sql } from "drizzle-orm";
import {
  articleCodes,
  articleGroups,
  auditLog,
  carriers,
  costCenters,
  customers,
  db,
  deliveryTerms,
  deviationReasons,
  employeeWorkCenters,
  employees,
  materials,
  numberSeries,
  packageTypes,
  paymentTerms,
  projects,
  quoteLossReasons,
  units,
  users,
  weekSchedules,
  workCenters,
  type Tx,
} from "@navet/db";
import type { ImportCommitInput, ImportEntity, MaterialDesignation } from "@navet/shared";
import { createImportRepository } from "../src/modules/import/repository/import.repository.js";
import { createImportRunners } from "../src/modules/import/repository/import-run.js";
import { IMPORT_FIELD_HELP } from "../src/modules/import/service/field-help.js";
import {
  ImportConflictError,
  ImportRegisterConflictError,
  ImportValidationError,
  createImportService,
} from "../src/modules/import/service/import.service.js";
import { designationsCell, parseDesignationsCell, planMaterialImport } from "../src/modules/import/service/materials.js";
import { readRegisterCell, writeRegisterCell, type RegisterCell } from "../src/modules/import/service/register-cells.js";
import { planRegisterImport, type RegisterEntity } from "../src/modules/import/service/registers.js";
import { waitForLockWaiter } from "./helpers/year-end.js";

// The grunddata files (steg 3): the cells, the registers' and the materials'
// rules, and the write under the locks. The round trip of every type is
// import-export.test.ts, the uploads import-parts.test.ts.

const repo = createImportRepository(db);
const imports = createImportService(repo, createImportRunners(db));

const TRUNCATE = sql`TRUNCATE employee_work_centers, employees, projects, customers, work_centers, materials, articles, article_groups, audit_log, import_log, users CASCADE`;
async function clean() {
  await db.execute(TRUNCATE);
  await db.delete(units).where(like(units.code, "zq%"));
  for (const table of [articleCodes, packageTypes, deliveryTerms, paymentTerms, carriers, quoteLossReasons, deviationReasons, costCenters, weekSchedules]) {
    await db.delete(table).where(like(table.code, "ZQ%"));
  }
}
beforeEach(clean);
afterAll(clean);

function input(entity: ImportEntity, headers: string[], rows: string[][], extra: Partial<ImportCommitInput> = {}): ImportCommitInput {
  const byHeader = new Map(IMPORT_FIELD_HELP[entity].map((f) => [f.header, f.field]));
  for (const header of headers) if (!byHeader.has(header)) throw new Error(`${entity} has no column ${header}`);
  return { mapping: Object.fromEntries(headers.map((header) => [header, byHeader.get(header)!])), rows, ...extra };
}
const errorsOf = (plan: { rows: { rowNumber: number; errors: string[] }[] }) =>
  plan.rows.filter((r) => r.errors.length > 0).map((r) => [r.rowNumber, r.errors.join(" | ")]);
const plan = (entity: RegisterEntity, headers: string[], rows: string[][], extra = {}) => planRegisterImport(entity, input(entity, headers, rows, extra), repo);
const audits = async () =>
  (await db.select().from(auditLog).orderBy(asc(auditLog.createdAt), asc(auditLog.id))).filter((row) => row.entityType !== "import");
const makeUser = async () => (await db.insert(users).values({ email: `${crypto.randomUUID()}@example.com`, passwordHash: "x", name: "Importör" }).returning())[0]!;

// Another transaction that holds what `change` wrote until the import waits for it.
async function whileHeld<T>(change: (tx: Tx) => Promise<unknown>, run: () => Promise<T>): Promise<T | unknown> {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let holding!: () => void;
  const holds = new Promise<void>((resolve) => (holding = resolve));
  const blocker = db.transaction(async (tx) => {
    await change(tx);
    holding();
    await held;
  });
  await holds;
  const running = run().catch((err: unknown) => err);
  await waitForLockWaiter().finally(release);
  await blocker;
  return running;
}

describe("the cells", () => {
  const read = (cell: RegisterCell, raw: string, lookups = {}) => {
    const reading = readRegisterCell(cell, raw, "Kolumn", lookups);
    return "error" in reading ? reading.error : reading.warning ? [reading.value, reading.warning] : reading.value;
  };

  it("numbers: decimals of the column, percent signs, bounds", () => {
    const measure: RegisterCell = { kind: "decimal", precision: 10, scale: 2 };
    expect(read(measure, "1 200,5")).toBe(1200.5);
    expect(read(measure, "0")).toBe(0);
    expect(read(measure, "1,005")).toEqual([1.01, "'Kolumn' avrundas till 1,01"]);
    expect(read(measure, "-1")).toContain("0 eller mer");
    expect(read(measure, "100000000")).toContain("högst 99999999,99");
    expect(read(measure, "12 cm")).toContain("ange ett tal");
    const vat: RegisterCell = { kind: "decimal", precision: 5, scale: 2, percent: true, allowed: [25, 12, 6, 0] };
    expect([read(vat, "25 %"), read(vat, "6,00"), read(vat, "0")]).toEqual([25, 6, 0]);
    expect(read(vat, "24")).toBe("Ogiltigt värde '24' i 'Kolumn' — ange 25, 12, 6, 0");
    expect(read({ kind: "decimal", precision: 8, scale: 4, positive: true }, "0")).toContain("större än 0");
  });

  it("hours and minutes as numbers or as h:mm", () => {
    const hours: RegisterCell = { kind: "hours", max: 168 };
    expect([read(hours, "38,25"), read(hours, "38:15"), read(hours, "38:15:00"), read(hours, "40")]).toEqual([38.25, 38.25, 38.25, 40]);
    expect(read(hours, "38:75")).toContain("38:15");
    expect(read(hours, "169")).toContain("högst 168");
    const minutes: RegisterCell = { kind: "minutes", max: 600 };
    expect([read(minutes, "72"), read(minutes, "1:12")]).toEqual([72, 72]);
    expect(read(minutes, "7,5")).toContain("hela minuter");
    expect(read(minutes, "601")).toContain("högst 600");
  });

  it("choices by label, word or stored value; days; Ja and Nej", () => {
    const status: RegisterCell = { kind: "choice", choices: [{ value: "open", label: "Öppet", words: ["Öppen"] }, { value: "closed", label: "Stängt" }] };
    expect([read(status, "öppet"), read(status, "ÖPPEN"), read(status, "closed")]).toEqual(["open", "open", "closed"]);
    expect(read(status, "kanske")).toBe("Ogiltigt värde 'kanske' i 'Kolumn' — ange Öppet eller Stängt");
    expect([read({ kind: "day" }, "2026-09-01"), read({ kind: "day" }, "20260901")]).toEqual(["2026-09-01", "2026-09-01"]);
    expect(read({ kind: "day" }, "2026-02-30")).toContain("ÅÅÅÅ-MM-DD");
    expect([read({ kind: "boolean" }, "Ja"), read({ kind: "boolean" }, "inaktiv")]).toEqual([true, false]);
    expect(read({ kind: "boolean" }, "kanske")).toContain("Ja eller Nej");
  });

  it("references by exact code, then without case, never a guess between two", () => {
    const lookups = { r: [{ id: "1", code: "AB" }, { id: "2", code: "ab" }, { id: "3", code: "Cd", alias: "nyckel" }] };
    const one: RegisterCell = { kind: "reference", lookup: "r", missing: "Resursen" };
    expect([read(one, "AB", lookups), read(one, "ab", lookups), read(one, "CD", lookups), read(one, "NYCKEL", lookups)]).toEqual(["1", "2", "3", "3"]);
    expect(read(one, "Ab", lookups)).toBe("Resursen Ab är inte entydig — skriv den exakt som i registret");
    expect(read(one, "X", lookups)).toBe("Resursen X finns inte");
    const many: RegisterCell = { kind: "references", lookup: "r", missing: "Resursen" };
    expect(read(many, "AB, Cd; AB", lookups)).toEqual(["1", "3"]);
    expect(read(many, ", ;", lookups)).toContain("minst ett");
    expect(writeRegisterCell(many, ["3", "1"], lookups)).toBe("AB, Cd");
    // Gone from its register: an empty cell, which changes nothing.
    expect(writeRegisterCell(one, "9", lookups)).toBeNull();
  });
});

describe("a register's rows", () => {
  it("creates, updates the filled cells, and leaves the empty ones alone", async () => {
    await db.insert(deliveryTerms).values({ code: "ZQ1", name: "ZQ Ett", nameEn: "ZQ One", description: "Text" });
    const file = input("deliveryTerms", ["Leveransvillkorskod", "Benämning", "Benämning (engelska)", "Förklaring"], [
      ["zq1", "", "", "Ny text"],
      ["ZQ2", "ZQ Två", "", ""],
      ["ZQ3", "", "", ""],
    ]);
    expect(await imports.commit("deliveryTerms", file)).toMatchObject({ created: 2, updated: 1 });
    const rows = await db.select().from(deliveryTerms).where(like(deliveryTerms.code, "ZQ%")).orderBy(asc(deliveryTerms.code));
    // Found without case, and the code stays as the register has it; a new one without a name is named after its code.
    expect(rows.map((r) => [r.code, r.name, r.nameEn, r.description])).toEqual([
      ["ZQ1", "ZQ Ett", "ZQ One", "Ny text"],
      ["ZQ2", "ZQ Två", null, null],
      ["ZQ3", "ZQ3", null, null],
    ]);
    // Not logged on the page either.
    expect(await audits()).toEqual([]);
  });

  it("Hoppa över leaves the existing ones, and a row without a code or a repeated code is an error", async () => {
    await db.insert(carriers).values({ code: "ZQ1", name: "ZQ Ett" });
    const headers = ["Speditörskod", "Benämning"];
    const skipped = await plan("carriers", headers, [["ZQ1", "Annat"], ["ZQ2", "ZQ Två"]], { skipExisting: true });
    expect(skipped.summary).toMatchObject({ skip: 1, create: 1, update: 0, error: 0 });
    const wrong = await plan("carriers", headers, [["", "Utan kod"], ["ZQ3", "ZQ a"], ["zq3", "ZQ b"], ["Z".repeat(21), "x"]]);
    expect(errorsOf(wrong)).toEqual([
      [2, "Speditörskod saknas"],
      [4, "Speditörskod zq3 står redan på rad 3 i filen"],
      [5, "Fältet 'Speditörskod' är för långt (max 20 tecken)"],
    ]);
  });

  it("two codes that differ only in case are told apart by the exact one", async () => {
    await db.insert(units).values([{ code: "zqM", name: "ZQ Mega" }, { code: "zqm", name: "ZQ Milli" }]);
    expect(errorsOf(await plan("units", ["Enhetskod", "Benämning"], [["zqM", "ZQ A"], ["zqm", "ZQ B"], ["ZQM", "ZQ C"]]))).toEqual([
      [4, "Enhetskod ZQM är inte entydig — skriv den exakt som i registret"],
    ]);
  });

  it("a taken name is an error; two rows may trade names", async () => {
    await db.insert(carriers).values([{ code: "ZQ1", name: "ZQ Ett" }, { code: "ZQ2", name: "ZQ Två" }, { code: "ZQ3", name: "ZQ Tre" }]);
    const headers = ["Speditörskod", "Benämning"];
    expect(errorsOf(await plan("carriers", headers, [["ZQ1", "ZQ Tre"], ["ZQ4", "ZQ Två"], ["ZQ5", "ZQ Ny"], ["ZQ6", "ZQ Ny"]]))).toEqual([
      [2, "Benämningen 'ZQ Tre' finns redan på ZQ3"],
      [3, "Benämningen 'ZQ Två' finns redan på ZQ2"],
      [4, "Benämningen 'ZQ Ny' finns redan på ZQ6"],
      [5, "Benämningen 'ZQ Ny' finns redan på ZQ5"],
    ]);
    const trade = input("carriers", headers, [["ZQ1", "ZQ Två"], ["ZQ2", "ZQ Tre"], ["ZQ3", "ZQ Ett"], ["ZQ4", "ZQ Fyra"]]);
    expect(await imports.commit("carriers", trade)).toMatchObject({ created: 1, updated: 3 });
    expect((await db.select().from(carriers).where(like(carriers.code, "ZQ%")).orderBy(asc(carriers.code))).map((r) => r.name)).toEqual(["ZQ Två", "ZQ Tre", "ZQ Ett", "ZQ Fyra"]);
  });

  it("a name taken after the plan is a conflict, and nobody keeps a parked name", async () => {
    const [one, two] = await db.insert(carriers).values([{ code: "ZQ1", name: "ZQ Ett" }, { code: "ZQ2", name: "ZQ Två" }]).returning();
    // ZQ2 is in the file without a name of its own.
    const planned = await plan("carriers", ["Speditörskod", "Benämning"], [["ZQ1", "ZQ Ny"], ["ZQ2", ""]]);
    await db.update(carriers).set({ name: "ZQ Ny" }).where(eq(carriers.id, two!.id));
    await expect(repo.executeRegisterPlan(planned)).rejects.toThrow();
    expect((await db.select().from(carriers).where(like(carriers.code, "ZQ%")).orderBy(asc(carriers.code))).map((r) => r.name)).toEqual([one!.name, "ZQ Ny"]);
    await db.update(carriers).set({ name: "ZQ Två" }).where(eq(carriers.id, two!.id));
    // Through the service the unique index is a 409, not a 500.
    const taken = await whileHeld(
      (tx) => tx.insert(carriers).values({ code: "ZQ9", name: "ZQ Ny" }),
      () => imports.commit("carriers", input("carriers", ["Speditörskod", "Benämning"], [["ZQ1", "ZQ Ny"]]))
    );
    expect(taken).toBeInstanceOf(ImportConflictError);
  });

  it("orsaker: capitals, at most ten letters and digits, and something to apply to", async () => {
    const wrong = await plan("deviationReasons", ["Kvalitetsorsakskod", "Benämning", "Gäller kund", "Gäller kassation"], [
      ["ZQÅ", "a", "Ja", ""],
      ["ZQ12345678901", "b", "Ja", ""],
      ["ZQ1", "ZQ c", "", ""],
      ["zq2", "ZQ d", "Nej", "Ja"],
    ]);
    expect(errorsOf(wrong).map(([row]) => row)).toEqual([2, 3, 4]);
    expect(errorsOf(wrong)[2]![1]).toBe("Orsaken måste gälla minst ett av kund, leverantör, internt och kassation");
    expect(wrong.creates.at(-1)).toMatchObject({ code: "ZQ2", values: { appliesCustomer: false, appliesScrap: true } });
    // Taking away the last one is judged with what the register has.
    await db.insert(deviationReasons).values({ code: "ZQ9", name: "ZQ e", appliesCustomer: true, appliesSupplier: false, appliesInternal: false, appliesScrap: false });
    expect(errorsOf(await plan("deviationReasons", ["Kvalitetsorsakskod", "Gäller kund"], [["ZQ9", "Nej"]])).length).toBe(1);
  });

  it("a rule that breaks between the plan and the write stops the whole file", async () => {
    await db.insert(deviationReasons).values({ code: "ZQ9", name: "ZQ e", appliesCustomer: true, appliesSupplier: true, appliesInternal: false, appliesScrap: false });
    const planned = await plan("deviationReasons", ["Kvalitetsorsakskod", "Gäller kund"], [["ZQ9", "Nej"]]);
    const result = await whileHeld(
      (tx) => tx.update(deviationReasons).set({ appliesSupplier: false }).where(eq(deviationReasons.code, "ZQ9")),
      () => repo.executeRegisterPlan(planned)
    );
    expect(result).toBeInstanceOf(ImportRegisterConflictError);
    expect((await db.select().from(deviationReasons).where(eq(deviationReasons.code, "ZQ9")))[0]!.appliesCustomer).toBe(true);
  });

  it("a row deleted since the plan is a conflict", async () => {
    await db.insert(carriers).values({ code: "ZQ1", name: "ZQ Ett" });
    const planned = await plan("carriers", ["Speditörskod", "Benämning"], [["ZQ1", "ZQ Ny"]]);
    await db.delete(carriers).where(eq(carriers.code, "ZQ1"));
    await expect(repo.executeRegisterPlan(planned)).rejects.toThrow("Speditören ZQ1 finns inte längre");
  });

  it("does not stop what only refers to a row the import holds", async () => {
    // (A changed benämning does: the column is unique, so Postgres takes the
    // stronger lock for the UPDATE itself, as it does for the register's page.)
    const [term] = await db.insert(paymentTerms).values({ code: "ZQ1", name: "ZQ Ett" }).returning();
    const planned = await plan("paymentTerms", ["Betalningsvillkorskod", "Benämning (engelska)"], [["ZQ1", "ZQ New"]]);
    // A new customer with the term, inside the import's transaction's lifetime.
    await db.transaction(async (tx) => {
      await createImportRepository(tx).executeRegisterPlan(planned);
      await db.transaction(async (other) => {
        await other.execute(sql`set local lock_timeout = '2s'`);
        await other.insert(customers).values({ customerNumber: "ZQ-1", name: "Kund", paymentTermId: term!.id });
      });
    });
    expect((await db.select().from(customers)).length).toBe(1);
  });
});

describe("varugrupper", () => {
  const HEADERS = ["Varugruppskod", "Namn", "Momssats (%)", "Nummerserie", "Kostnadsställe", "Generellt påslag (%)", "Materialpåslag (%)"];

  it("writes the series, the kostnadsställe and the påslag, and logs only a changed påslag", async () => {
    const user = await makeUser();
    const [center] = await db.insert(costCenters).values({ code: "ZQ10", name: "ZQ Verkstad" }).returning();
    const [series] = await db.select().from(numberSeries).where(eq(numberSeries.forArticles, true)).limit(1);
    const file = input("articleGroups", HEADERS, [["9801", "ZQ Bänkar", "25", series!.name ?? series!.key, "zq10", "12,5", "0"]]);
    await imports.commit("articleGroups", file, { userId: user.id });
    const [group] = await db.select().from(articleGroups).where(eq(articleGroups.code, "9801"));
    expect(group).toMatchObject({ vatRate: "25.00", numberSeriesKey: series!.key, defaultCostCenterId: center!.id, generalMarkupPercent: "12.50", materialMarkupPercent: "0.00" });
    expect(await audits()).toMatchObject([
      { entityType: "article_group", entityId: group!.id, action: "markups_changed", userId: user.id, detail: { before: { generalMarkupPercent: null }, after: { generalMarkupPercent: 12.5 } } },
    ]);
    await imports.commit("articleGroups", input("articleGroups", HEADERS, [["9801", "ZQ Annat", "", "", "", "12,50", ""]]), { userId: user.id });
    expect((await audits()).length).toBe(1);
  });

  it("an inactive kostnadsställe may stay but not be chosen, now or at the write", async () => {
    const [center] = await db.insert(costCenters).values({ code: "ZQ20", name: "ZQ Gammal", active: false }).returning();
    await db.insert(articleGroups).values([{ code: "9801", name: "ZQ A", defaultCostCenterId: center!.id }, { code: "9802", name: "ZQ B" }]);
    const result = await plan("articleGroups", ["Varugruppskod", "Kostnadsställe"], [["9801", "ZQ20"], ["9802", "ZQ20"], ["98025", ""]]);
    expect(errorsOf(result)).toEqual([
      [3, "Kostnadsstället ZQ20 är inaktivt och kan inte väljas"],
      [4, "Fältet 'Varugruppskod' är för långt (max 4 tecken)"],
    ]);
  });
});

describe("kostnadsställen och projekt", () => {
  it("log what the page logs, with the importing user", async () => {
    const user = await makeUser();
    const [customer] = await db.insert(customers).values({ customerNumber: "5001", name: "Skolan" }).returning();
    await imports.commit("costCenters", input("costCenters", ["Kostnadsställekod", "Namn"], [["ZQ1", "Verkstad"]]), { userId: user.id });
    await imports.commit("costCenters", input("costCenters", ["Kostnadsställekod", "Aktiv"], [["ZQ1", "Nej"]]), { userId: user.id });
    await imports.commit("projects", input("projects", ["Projektkod", "Namn", "Kundnummer", "Status"], [["ZQP", "Kök", "5001", "Öppet"]]), { userId: user.id });
    await imports.commit("projects", input("projects", ["Projektkod", "Status"], [["ZQP", "Stängt"]]), { userId: user.id });
    expect((await audits()).map((row) => [row.entityType, row.entityId, row.action, row.userId])).toEqual([
      ["cost_center", "ZQ1", "created", user.id],
      ["cost_center", "ZQ1", "updated", user.id],
      ["project", "ZQP", "created", user.id],
      ["project", "ZQP", "updated", user.id],
    ]);
    expect((await audits()).at(-1)!.detail).toMatchObject({ before: { status: "open", customerName: "Skolan" }, after: { status: "closed", customerId: customer!.id } });
    // Nothing changed: nothing logged.
    await imports.commit("projects", input("projects", ["Projektkod", "Status"], [["ZQP", "Stängt"]]), { userId: user.id });
    expect((await audits()).length).toBe(4);
  });

  it("the dates are judged together with the stored ones", async () => {
    await db.insert(projects).values({ code: "ZQP", name: "Kök", startDate: "2026-09-01" });
    expect(errorsOf(await plan("projects", ["Projektkod", "Slutdatum", "Kundnummer"], [["ZQP", "2026-08-31", ""], ["ZQN", "", "9999"]]))).toEqual([
      [2, "Slutdatumet 2026-08-31 är före startdatumet 2026-09-01"],
      [3, "Kunden 9999 finns inte"],
    ]);
  });
});

describe("anställda", () => {
  const stationsOf = async (employeeId: string) =>
    (
      await db
        .select({ code: workCenters.code })
        .from(employeeWorkCenters)
        .innerJoin(workCenters, eq(workCenters.id, employeeWorkCenters.workCenterId))
        .where(eq(employeeWorkCenters.employeeId, employeeId))
        .orderBy(asc(workCenters.code))
    ).map((row) => row.code);
  const HEADERS = ["Anställningsnummer", "Namn", "Förvalda stationer", "Lön (kr)", "Veckoarbetstid (timmar)", "Standardveckoschema"];

  it("writes the card's fields and replaces the stations as a set", async () => {
    await db.insert(workCenters).values([{ code: "101", name: "Laser" }, { code: "102", name: "Kantpress" }, { code: "103", name: "Svets" }]);
    const [schedule] = await db.insert(weekSchedules).values({ code: "ZQDAG", name: "ZQ Dag" }).returning();
    await imports.commit("employees", input("employees", HEADERS, [["01", "Kim Exempel", "101; 102", "32 000,50", "38:15", "ZQDAG"], ["02", "Alex Prov", "", "", "", ""]]));
    const [kim, alex] = await db.select().from(employees).orderBy(asc(employees.employeeNumber));
    expect(kim).toMatchObject({ employeeNumber: "01", wage: "32000.50", weeklyHours: "38.25", defaultWeekScheduleId: schedule!.id });
    expect(await stationsOf(kim!.id)).toEqual(["101", "102"]);
    await imports.commit("employees", input("employees", HEADERS, [["01", "", "103", "", "", ""], ["02", "", "", "", "", ""]]));
    expect(await stationsOf(kim!.id)).toEqual(["103"]);
    expect(await stationsOf(alex!.id)).toEqual([]);
    // The stations alone, untouched by a file without them.
    await imports.commit("employees", input("employees", ["Anställningsnummer", "Namn"], [["01", "Kim Nytt"]]));
    expect(await stationsOf(kim!.id)).toEqual(["103"]);
  });

  it("says what is wrong: a new one without a name, an unknown station, an anonymized employee", async () => {
    await db.insert(employees).values({ employeeNumber: "09", name: "Anonymiserad", anonymizedAt: new Date() });
    const result = await plan("employees", HEADERS, [["01", "", "", "", "", ""], ["02", "Alex", "999", "", "", "ZQSAKNAS"], ["09", "Kim", "", "", "", ""]]);
    expect(errorsOf(result)).toEqual([
      [2, "Namn saknas — det krävs för en ny post"],
      [3, "Resursen 999 finns inte | Veckoschemat ZQSAKNAS finns inte — lägg upp det under Tillverkning → Scheman först"],
      [4, "Den anställda är anonymiserad och kan inte ändras"],
    ]);
  });

  it("an employee anonymized while the file waits is not filled in again", async () => {
    const [kim] = await db.insert(employees).values({ employeeNumber: "01", name: "Kim Exempel" }).returning();
    const planned = await plan("employees", ["Anställningsnummer", "Namn", "Telefon"], [["01", "Kim Exempel", "070-000 00 00"]]);
    const result = await whileHeld(
      (tx) => tx.update(employees).set({ name: "Anonymiserad", anonymizedAt: new Date() }).where(eq(employees.id, kim!.id)),
      () => repo.executeRegisterPlan(planned)
    );
    expect(result).toBeInstanceOf(ImportRegisterConflictError);
    expect((await db.select().from(employees))[0]).toMatchObject({ name: "Anonymiserad", phone: null });
  });

  it("a station deleted between the plan and the write is a conflict, not a 500", async () => {
    await db.insert(workCenters).values({ code: "101", name: "Laser" });
    const planned = await plan("employees", ["Anställningsnummer", "Namn", "Förvalda stationer"], [["01", "Kim Exempel", "101"]]);
    await db.delete(workCenters);
    await expect(repo.executeRegisterPlan(planned)).rejects.toThrow("En post som filen pekar på togs bort");
    expect(await db.select().from(employees)).toEqual([]);
  });
});

describe("material", () => {
  const HEADERS = ["Benämning", "Materialnummer", "Andra beteckningar", "Fysisk densitet (kg/dm³)", "Aktiv"];
  const materialPlan = (rows: string[][], extra = {}) => planMaterialImport(input("materials", HEADERS, rows, extra), repo);
  const list = async () => db.select().from(materials).orderBy(asc(materials.name), asc(materials.createdAt), asc(materials.id));

  it("reads and writes the other designations", () => {
    expect(parseDesignationsCell("AISI 304 L; SS 2333\nDIN EN: 1.4301")).toEqual({
      value: [{ standard: "AISI", designation: "304 L" }, { standard: "SS", designation: "2333" }, { standard: "DIN EN", designation: "1.4301" }],
    });
    expect(parseDesignationsCell("304")).toEqual({ error: expect.stringContaining("skriv standarden först") });
    const lists: MaterialDesignation[][] = [
      [{ standard: "AISI", designation: "304" }],
      [{ standard: "DIN EN", designation: "1.4301" }, { standard: "UNS", designation: "S30400" }],
      [{ standard: "GOST", designation: "08X18H10" }],
    ];
    for (const designations of lists) expect(parseDesignationsCell(designationsCell(designations)!)).toEqual({ value: designations });
    expect(designationsCell([])).toBeNull();
    // A text that would not read back is left out: an empty cell changes nothing.
    expect(designationsCell([{ standard: "A:B", designation: "C" }])).toBeNull();
  });

  it("creates, updates by the benämning without case, and logs with the importing user", async () => {
    const user = await makeUser();
    await imports.commit("materials", input("materials", HEADERS, [["ZQ Stål", "1.0ZQ", "SS 9999", "7,85", ""]]), { userId: user.id });
    await imports.commit("materials", input("materials", HEADERS, [["zq  stål", "", "", "7,9", "Nej"], ["ZQ Koppar", "", "", "", ""]]), { userId: user.id });
    expect((await list()).map((m) => [m.name, m.materialNumber, m.physicalDensity, m.active, m.designations.length])).toEqual([
      ["ZQ Koppar", null, null, true, 0],
      ["ZQ Stål", "1.0ZQ", "7.9000", false, 1],
    ]);
    // One transaction's rows share their time: sorted here.
    expect((await audits()).map((row) => [row.entityType, row.entityId, row.action, row.userId].join(" ")).sort()).toEqual([
      `material ZQ Koppar created ${user.id}`,
      `material ZQ Stål created ${user.id}`,
      `material ZQ Stål updated ${user.id}`,
    ]);
    // The same file again changes and logs nothing.
    await imports.commit("materials", input("materials", HEADERS, [["ZQ Stål", "", "", "7,9", "Nej"]]), { userId: user.id });
    expect((await audits()).length).toBe(3);
  });

  it("a material from gawds list keeps what the file changed when the list is fetched again", async () => {
    await db.insert(materials).values({ name: "ZQ Stål", materialNumber: "1.0ZQ", physicalDensity: "7.8500", libraryId: "11111111-1111-4111-8111-111111111111" });
    await imports.commit("materials", input("materials", HEADERS, [["ZQ Stål", "", "", "7,9", ""]]));
    expect((await list())[0]!.editedFields).toEqual(["physicalDensity"]);
  });

  it("a benämning on several rows: the row without a number is the material there is, unless another row is", async () => {
    await db.insert(materials).values({ name: "ZQ Stål", materialNumber: "3.1" });
    const both = await materialPlan([["ZQ Stål", "", "", "7,9", ""], ["ZQ Stål", "3.2", "", "", ""]]);
    expect(errorsOf(both)).toEqual([]);
    expect([both.updates.length, both.creates.map((row) => row.materialNumber)]).toEqual([1, ["3.2"]]);
    const unclear = await materialPlan([["ZQ Stål", "", "", "", ""], ["ZQ Stål", "3.1", "", "", ""]]);
    expect(JSON.stringify(errorsOf(unclear))).toContain("ZQ Stål står på flera rader i filen — ange materialnumret på varje rad");
    expect(JSON.stringify(errorsOf(await materialPlan([["ZQ Stål", "", "", "", ""], ["ZQ Stål", "", "", "", ""]])))).toContain("står på flera rader i filen");
  });

  it("says in Swedish that a designation is too long", () => {
    expect(parseDesignationsCell(`${"A".repeat(21)} 304`)).toEqual({ error: expect.stringMatching(/^Standarden 'A+' .*max 20 tecken\)$/) });
    expect(parseDesignationsCell(`AISI ${"3".repeat(51)}`)).toEqual({ error: expect.stringMatching(/^Beteckningen '3+' .*max 50 tecken\)$/) });
  });

  it("two materials with one benämning are told apart by the number", async () => {
    await db.insert(materials).values([{ name: "ZQ Stål", materialNumber: "1.1" }, { name: "ZQ Stål", materialNumber: "1.2" }, { name: "ZQ Guld" }, { name: "ZQ Guld" }]);
    const result = await materialPlan([
      ["ZQ Stål", "1.2", "", "8", ""],
      ["ZQ Stål", "", "", "8", ""],
      ["ZQ Stål", "1.3", "", "8", ""],
      ["ZQ Guld", "", "", "19", ""],
      ["ZQ Guld", "", "", "", ""],
      ["ZQ Annat", "1.1", "", "", ""],
      ["ZQ Annat", "1.1", "", "", ""],
      ["", "", "", "", ""],
    ]);
    expect(result.rows.map((r) => r.action)).toEqual(["update", "create", "create", "create", "update", "create", "create", "create"]);
    expect(errorsOf(result)).toEqual([
      [3, "Flera material heter ZQ Stål — ange materialnumret"],
      [5, "Flera material heter ZQ Guld och har samma materialnummer — ändra dem på materialkortet"],
      [8, "Materialet ZQ Annat står redan på rad 7 i filen"],
      [9, "Benämning saknas"],
    ]);
    expect(result.updates[0]!.patch).toEqual({ materialNumber: "1.2", physicalDensity: 8 });
    expect(result.rows[5]!.warnings).toEqual(["Materialnummer 1.1 finns också på ZQ Stål"]);
  });

  it("a renumbered material in a file of its own is the same material", async () => {
    await db.insert(materials).values({ name: "ZQ Stål", materialNumber: "1.1" });
    await imports.commit("materials", input("materials", HEADERS, [["ZQ Stål", "1.9", "", "", ""]]));
    expect((await list()).map((m) => m.materialNumber)).toEqual(["1.9"]);
  });

  it("a material deleted since the plan is a conflict; a row error writes nothing", async () => {
    await db.insert(materials).values({ name: "ZQ Stål" });
    const planned = await materialPlan([["ZQ Stål", "1.1", "", "", ""]]);
    await db.delete(materials);
    await expect(repo.executeMaterialPlan(planned)).rejects.toThrow("Materialet ZQ Stål finns inte längre");
    await expect(imports.commit("materials", input("materials", HEADERS, [["ZQ A", "", "", "", ""], ["ZQ B", "", "", "0", ""]]))).rejects.toThrow(ImportValidationError);
    expect(await list()).toEqual([]);
  });
});

describe("the files together", () => {
  it("a review sees the registers the earlier files create, and keeps nothing", async () => {
    const files = [
      { entity: "costCenters" as const, ...input("costCenters", ["Kostnadsställekod", "Namn"], [["ZQ1", "Verkstad"]]) },
      { entity: "articleGroups" as const, ...input("articleGroups", ["Varugruppskod", "Kostnadsställe"], [["9801", "ZQ1"]]) },
      { entity: "customers" as const, ...input("customers", ["Kundnummer", "Namn"], [["5001", "Skolan"]]) },
      { entity: "projects" as const, ...input("projects", ["Projektkod", "Kundnummer"], [["ZQP", "5001"]]) },
    ];
    const result = await imports.previewBatch(files);
    expect(result.files.map((file) => (file.status === "previewed" ? file.changeSummary : file))).toEqual(files.map(() => ({ created: 1, changed: 0, removed: 0, unchanged: 0 })));
    expect(await db.select().from(projects)).toEqual([]);
    expect(await audits()).toEqual([]);
  });
});

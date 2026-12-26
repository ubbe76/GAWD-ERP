import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq, like, sql } from "drizzle-orm";
import {
  articleCodes, articles, auditLog, carriers, costCenters, db, deliveryTerms, deviationReasons, employees, importLog,
  packageTypes, paymentTerms, quoteLossReasons, units, users,
} from "@navet/db";
import {
  IMPORT_CHANGES_MAX,
  importCommitSchema,
  importEntitySchema,
  type ImportChange,
  type ImportCommitInput,
  type ImportEntity,
} from "@navet/shared";
import { createImportRepository } from "../src/modules/import/repository/import.repository.js";
import { createImportRunners } from "../src/modules/import/repository/import-run.js";
import {
  ImportConflictError,
  ImportMappingError,
  ImportValidationError,
  createImportService,
} from "../src/modules/import/service/import.service.js";
import {
  IMPORT_CHANGE_KEYS,
  changeCellText,
  diffImportRecords,
  importFileScope,
  rowsInScope,
} from "../src/modules/import/service/import-changes.js";
import { IMPORT_FIELD_HELP } from "../src/modules/import/service/field-help.js";
import { isArticleBoundExport } from "../src/modules/import/service/import-export.service.js";
import { parsed } from "./helpers/parsed.js";

// Gammalt → nytt (steg 2.1): what a file changes is read from the entity's
// export before and after the run. The pure comparison first, then every
// entity through the service as app.ts wires it — the batch preview and the
// commit must say the same — and the log row the commit writes with it.

const ENTITIES = importEntitySchema.options;

describe("IMPORT_CHANGE_KEYS", () => {
  it("names fields the entity's import file has, and requires the scope columns", () => {
    for (const entity of ENTITIES) {
      const fields = new Map(IMPORT_FIELD_HELP[entity].map((f) => [f.field, f]));
      const { scope, key } = IMPORT_CHANGE_KEYS[entity];
      expect(scope.length, entity).toBeGreaterThan(0);
      for (const field of [...scope, ...key]) expect(fields.has(field), `${entity}.${field}`).toBe(true);
      // Without its scope columns a file names no records at all.
      for (const field of scope) expect(fields.get(field)!.required, `${entity}.${field} required`).toBe(true);
      // The key starts with the scope, so a row never matches one of another record.
      expect(key.slice(0, scope.length), entity).toEqual([...scope]);
    }
  });

  it("reads the article-bound entities by the file's articles", () => {
    for (const entity of ENTITIES) {
      if (isArticleBoundExport(entity)) expect(IMPORT_CHANGE_KEYS[entity].scope, entity).toContain("articleNumber");
    }
  });
});

describe("diffImportRecords", () => {
  const row = (articleNumber: string, name: string | null, standardCost: number | null = null) => ({
    articleNumber,
    name,
    standardCost,
  });

  it("tells new, changed, removed and unchanged rows apart", () => {
    const before = [row("A-1", "Fläns", 10), row("A-2", "Bricka", 2.5), row("A-3", "Axel")];
    const after = [row("A-1", "Fläns", 12.25), row("A-2", "Bricka", 2.5), row("A-4", "Nav", 7)];
    const { changes, changeSummary } = diffImportRecords("articles", before, after);
    expect(changeSummary).toEqual({ created: 1, changed: 1, removed: 1, unchanged: 1 });
    // Changed first, then removed, then new; values as the export writes them.
    expect(changes).toEqual([
      {
        kind: "changed",
        key: ["A-1"],
        fields: [{ field: "standardCost", label: "Standardpris", before: "10", after: "12,25" }],
      },
      {
        kind: "removed",
        key: ["A-3"],
        fields: [
          { field: "articleNumber", label: "Artikelnummer", before: "A-3", after: null },
          { field: "name", label: "Benämning", before: "Axel", after: null },
        ],
      },
      {
        kind: "created",
        key: ["A-4"],
        fields: [
          { field: "articleNumber", label: "Artikelnummer", before: null, after: "A-4" },
          { field: "name", label: "Benämning", before: null, after: "Nav" },
          { field: "standardCost", label: "Standardpris", before: null, after: "7" },
        ],
      },
    ]);
  });

  it("reads an empty cell, null and a missing field as the same nothing", () => {
    expect(changeCellText("")).toBeNull();
    expect(changeCellText(undefined)).toBeNull();
    expect(changeCellText(0)).toBe("0");
    const { changes, changeSummary } = diffImportRecords(
      "articles",
      [{ articleNumber: "A-1", name: "", colour: null }],
      [{ articleNumber: "A-1", name: null }]
    );
    expect(changes).toEqual([]);
    expect(changeSummary.unchanged).toBe(1);
  });

  it("numbers rows that share a key in the export's order", () => {
    const step = (breakQuantity: number | null, breakPrice: number | null, price: number | null = null) => ({
      articleNumber: "K-1",
      supplierNumber: "9001",
      price,
      breakQuantity,
      breakPrice,
    });
    // The catalogue row with the first step, then one row per further step.
    const before = [step(10, 9, 12), step(50, 8), step(100, 7)];
    const after = [step(10, 9, 12), step(50, 7.5)];
    const { changes, changeSummary } = diffImportRecords("supplierPrices", before, after);
    expect(changeSummary).toEqual({ created: 0, changed: 1, removed: 1, unchanged: 1 });
    expect(changes.map((c) => [c.kind, c.fields.map((f) => `${f.label}: ${f.before} → ${f.after}`)])).toEqual([
      ["changed", ["Staffel: pris: 8 → 7,5"]],
      ["removed", ["Artikelnummer: K-1 → null", "Leverantörsnummer: 9001 → null", "Staffel: från antal: 100 → null", "Staffel: pris: 7 → null"]],
    ]);
  });

  it("caps the list — the changed rows first — and never the counts", () => {
    const before = Array.from({ length: 30 }, (_, i) => row(`A-${i}`, "Gammal"));
    const after = [
      ...before.map((r, i) => (i < 20 ? { ...r, name: "Ny" } : r)).slice(0, 25),
      ...Array.from({ length: 40 }, (_, i) => row(`B-${i}`, "Tillagd")),
    ];
    const { changes, changeSummary } = diffImportRecords("articles", before, after, 30);
    expect(changeSummary).toEqual({ created: 40, changed: 20, removed: 5, unchanged: 5 });
    expect(changes.length).toBe(30);
    expect(changes.map((c) => c.kind)).toEqual([
      ...Array(20).fill("changed"),
      ...Array(5).fill("removed"),
      ...Array(5).fill("created"),
    ]);
    expect(IMPORT_CHANGES_MAX).toBe(1000);
  });
});

describe("importFileScope", () => {
  it("is the file's keys: other records are never compared", () => {
    const scope = importFileScope(
      "customerPrices",
      { Art: "articleNumber", Namn: null, Kund: "customerNumber", Pris: "price" },
      [
        [" A-1 ", "x", "5001", "10"],
        ["A-1", "x", "5002", "11"],
        ["", "x", "5001", "12"],
      ]
    );
    expect(scope.articleNumbers).toEqual(["A-1"]);
    const rows = [
      { articleNumber: "A-1", customerNumber: "5001", price: 1 },
      { articleNumber: "A-1", customerNumber: "5003", price: 2 },
      { articleNumber: "A-2", customerNumber: "5001", price: 3 },
      { articleNumber: "a-1", customerNumber: "5002", price: 4 },
    ];
    expect(rowsInScope(rows, scope).map((r) => r.price)).toEqual([1, 4]);
  });

  it("is empty when the file does not map a scope column", () => {
    const scope = importFileScope("articles", { Namn: "name" }, [["Fläns"]]);
    expect(scope.tuples.size).toBe(0);
  });
});

// --- through the service --------------------------------------------------------

const imports = createImportService(createImportRepository(db), createImportRunners(db));

const TRUNCATE = sql`TRUNCATE import_log, audit_log, stock_count_sessions, stock_transactions, stock_locations, warehouses,
  customer_article_numbers, customer_prices, customer_contacts, customer_delivery_addresses, customers,
  article_supplier_price_breaks, article_suppliers, bom_components, routing_operations, work_centers, production_groups,
  article_units, articles, article_groups, materials, measuring_instruments, employees, projects, supplier_contacts, supplier_delivery_addresses, suppliers, users CASCADE`;

async function clean() {
  await db.execute(TRUNCATE);
  // The shared registers keep their seeded rows.
  await db.delete(units).where(like(units.code, "zy%"));
  for (const table of [articleCodes, packageTypes, deliveryTerms, paymentTerms, carriers, quoteLossReasons, deviationReasons, costCenters]) {
    await db.delete(table).where(like(table.code, "ZY%"));
  }
}
beforeEach(clean);
afterAll(clean);

// A file whose headings are the import fields themselves.
function file(fields: string[], rows: string[][], extra: Partial<ImportCommitInput> = {}): ImportCommitInput {
  return parsed(importCommitSchema, { mapping: Object.fromEntries(fields.map((f) => [f, f])), rows, ...extra });
}

// "Label: before → after" per change, for readable expectations.
const shown = (changes: ImportChange[] | undefined) =>
  (changes ?? []).map((c) => `${c.kind} ${c.key.join("/")}: ${c.fields.map((f) => `${f.label} ${f.before ?? "–"} → ${f.after ?? "–"}`).join(", ")}`);
const changedOnly = (changes: ImportChange[] | undefined) => shown((changes ?? []).filter((c) => c.kind === "changed"));

// The batch preview first, then the commit: both must report the same
// changes, and the commit's are returned.
async function run(entity: ImportEntity, input: ImportCommitInput) {
  const preview = await imports.previewBatch([{ entity, ...input }]);
  const previewed = preview.files[0]!;
  expect(previewed.status, `${entity}: ${"error" in previewed ? previewed.error : ""}`).toBe("previewed");
  const committed = await imports.commit(entity, input);
  if (previewed.status === "previewed") {
    expect(committed.changes).toEqual(previewed.changes);
    expect(committed.changeSummary).toEqual(previewed.changeSummary);
  }
  return committed;
}

async function seedPartners() {
  await imports.commit("suppliers", file(["supplierNumber", "name"], [["9001", "Stålgrossisten"], ["9002", "Ytbehandlarna"]]));
  await imports.commit("customers", file(["customerNumber", "name"], [["5001", "Verkstadskunden"], ["5002", "Båtbyggarna"]]));
}

async function seedArticles() {
  await imports.commit(
    "articles",
    file(
      ["articleNumber", "name", "type", "unitCode", "standardCost"],
      [
        ["T-100", "Svetsad ram", "Tillverkad", "st", "400"],
        ["K-200", "Plattstång", "Köpt", "st", "25"],
        ["K-201", "Bult M8", "Köpt", "st", "1,5"],
      ]
    )
  );
}

async function seedResources() {
  await imports.commit("productionGroups", file(["code", "name"], [["SV", "Svets"]]));
  await imports.commit("workCenters", file(["code", "name", "type", "hourlyRate"], [["110", "Svetsrobot", "Maskin", "650"], ["120", "Montering", "Personal", "480"]]));
}

describe("gammalt → nytt per importtyp (granskning = commit)", () => {
  it("articles: new, changed, unchanged", async () => {
    const first = await run(
      "articles",
      file(["articleNumber", "name", "type", "unitCode", "standardCost"], [["T-100", "Svetsad ram", "Tillverkad", "st", "400"], ["K-200", "Plattstång", "Köpt", "st", "25"]])
    );
    expect(first.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });
    // Within a kind the rows come in the export's order (article number).
    expect(first.changes!.map((c) => [c.kind, c.key])).toEqual([["created", ["K-200"]], ["created", ["T-100"]]]);

    const second = await run(
      "articles",
      file(["articleNumber", "name", "standardCost"], [["T-100", "Svetsad ram", "425,5"], ["K-200", "Plattstång", "25"], ["K-201", "Bult M8", "1,5"]], {
        defaults: { articleType: "purchased" },
      })
    );
    expect(second.changeSummary).toEqual({ created: 1, changed: 1, removed: 0, unchanged: 1 });
    expect(changedOnly(second.changes)).toEqual(["changed T-100: Standardpris 400 → 425,5"]);
    // The planner says "update" for the untouched row; the changes do not.
    expect(second.updated).toBe(2);
  });

  it("articles: an article outside the file never shows, whatever happens to it meanwhile", async () => {
    await seedArticles();
    // Somebody else's change to another article, committed before the import reads "after".
    await db.update(articles).set({ name: "Ändrad av någon annan" }).where(eq(articles.articleNumber, "K-201"));
    const result = await run("articles", file(["articleNumber", "name"], [["K-200", "Plattstång 40x8"]]));
    expect(result.changeSummary).toEqual({ created: 0, changed: 1, removed: 0, unchanged: 0 });
    expect(shown(result.changes)).toEqual(["changed K-200: Benämning Plattstång → Plattstång 40x8"]);
  });

  it("articleUnits: new, changed, unchanged", async () => {
    await seedArticles();
    const first = await run("articleUnits", file(["articleNumber", "unitCode", "factor"], [["K-200", "m", "2"], ["K-201", "ask", "100"]]));
    // Each article gets its base unit's row and the new unit's.
    expect(first.changeSummary).toEqual({ created: 4, changed: 0, removed: 0, unchanged: 0 });
    const second = await run("articleUnits", file(["articleNumber", "unitCode", "factor"], [["K-200", "m", "2,5"], ["K-201", "ask", "100"]]));
    expect(second.changeSummary).toEqual({ created: 0, changed: 1, removed: 0, unchanged: 3 });
    expect(changedOnly(second.changes)).toEqual(["changed K-200/m: Omräkningsfaktor 2 → 2,5"]);
  });

  it("routing: new, then changed with Uppdatera befintliga", async () => {
    await seedArticles();
    await seedResources();
    const fields = ["articleNumber", "sequenceNo", "workCenterCode", "setupTime", "runTimePerUnit"];
    const first = await run("routing", file(fields, [["T-100", "10", "110", "30", "4"], ["T-100", "20", "120", "0", "12"]]));
    expect(first.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });
    const second = await run("routing", file(fields, [["T-100", "10", "110", "30", "4"], ["T-100", "20", "120", "5", "12"], ["T-100", "30", "120", "0", "2"]], { updateExisting: true }));
    expect(second.changeSummary).toEqual({ created: 1, changed: 1, removed: 0, unchanged: 1 });
    expect(changedOnly(second.changes)).toEqual(["changed T-100/20: Ställtid 0 → 5"]);
  });

  it("bom: new, changed, and a repeated component row by row", async () => {
    await seedArticles();
    const fields = ["articleNumber", "componentNumber", "quantity", "position"];
    const first = await run("bom", file(fields, [["T-100", "K-200", "2", "1"], ["T-100", "K-201", "8", "2"], ["T-100", "K-201", "4", "3"]]));
    expect(first.changeSummary).toEqual({ created: 3, changed: 0, removed: 0, unchanged: 0 });
    const second = await run("bom", file(fields, [["T-100", "K-200", "2", "1"], ["T-100", "K-201", "8", "2"], ["T-100", "K-201", "6", "3"]], { updateExisting: true }));
    expect(second.changeSummary).toEqual({ created: 0, changed: 1, removed: 0, unchanged: 2 });
    expect(changedOnly(second.changes)).toEqual(["changed T-100/K-201: Antal 4 → 6"]);
  });

  it("supplierPrices: steps are replaced, and the supplier that stops being the primary one shows", async () => {
    await seedPartners();
    await seedArticles();
    const fields = ["articleNumber", "supplierNumber", "price", "isPrimary", "breakQuantity", "breakPrice"];
    const first = await run("supplierPrices", file(fields, [["K-200", "9001", "24", "Ja", "10", "22"], ["K-200", "9001", "", "", "50", "20"]]));
    expect(first.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });

    // Another supplier becomes the primary one: the file names only 9002,
    // but 9001's row loses the flag — a side effect on the same article.
    const second = await run("supplierPrices", file(["articleNumber", "supplierNumber", "price", "isPrimary"], [["K-200", "9002", "23", "Ja"]]));
    expect(second.changeSummary).toEqual({ created: 1, changed: 1, removed: 0, unchanged: 1 });
    expect(changedOnly(second.changes)).toEqual(["changed K-200/9001: Huvudleverantör Ja → Nej"]);

    // The pair's steps are a set: the step the file leaves out is removed.
    const third = await run("supplierPrices", file(fields, [["K-200", "9001", "24", "", "10", "21"]]));
    expect(third.changeSummary).toEqual({ created: 0, changed: 1, removed: 1, unchanged: 1 });
    expect(shown(third.changes)).toEqual([
      "changed K-200/9001: Staffel: pris 22 → 21",
      "removed K-200/9001: Artikelnummer K-200 → –, Leverantörsnummer 9001 → –, Staffel: från antal 50 → –, Staffel: pris 20 → –",
    ]);
  });

  it("customerPrices: only the file's pairs — another customer's price for the same article is not counted", async () => {
    await seedPartners();
    await seedArticles();
    const fields = ["articleNumber", "customerNumber", "price", "breakQuantity", "breakPrice"];
    await imports.commit("customerPrices", file(fields, [["T-100", "5002", "610", "", ""]]));
    const first = await run("customerPrices", file(fields, [["T-100", "5001", "600", "10", "560"], ["T-100", "5001", "", "25", "540"]]));
    expect(first.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });
    const second = await run("customerPrices", file(fields, [["T-100", "5001", "615", "10", "560"]]));
    expect(second.changeSummary).toEqual({ created: 0, changed: 1, removed: 1, unchanged: 0 });
    expect(changedOnly(second.changes)).toEqual(["changed T-100/5001: Pris 600 → 615"]);
  });

  it("stockBalances: booked, corrected, emptied", async () => {
    await seedArticles();
    const fields = ["articleNumber", "warehouseName", "locationName", "quantity"];
    const first = await run("stockBalances", file(fields, [["K-200", "Huvudlager", "A1", "120"], ["K-201", "Huvudlager", "A2", "1000"]]));
    expect(first.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });
    const second = await run("stockBalances", file(fields, [["K-200", "Huvudlager", "A1", "100"], ["K-201", "Huvudlager", "A2", "1000"]]));
    expect(second.changeSummary).toEqual({ created: 0, changed: 1, removed: 0, unchanged: 1 });
    expect(shown(second.changes)).toEqual(["changed K-200/Huvudlager/A1//: Antal 120 → 100"]);
    // Antal 0 empties the place: the export no longer has the row.
    const third = await run("stockBalances", file(fields, [["K-200", "Huvudlager", "A1", "0"]]));
    expect(third.changeSummary).toEqual({ created: 0, changed: 0, removed: 1, unchanged: 0 });
  });

  it.each([
    ["customers", "customerNumber", "5001"],
    ["suppliers", "supplierNumber", "9001"],
  ] as const)("%s: new, changed, unchanged", async (entity, numberField, number) => {
    const first = await run(entity, file([numberField, "name", "city"], [[number, "Första namnet", "Motala"], ["77", "Orörd", "Mjölby"]]));
    expect(first.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });
    const second = await run(entity, file([numberField, "name", "city"], [[number, "Andra namnet", "Motala"], ["77", "Orörd", ""], ["78", "Ny", "Vadstena"]]));
    expect(second.changeSummary).toEqual({ created: 1, changed: 1, removed: 0, unchanged: 1 });
    expect(changedOnly(second.changes)).toEqual([`changed ${number}: Namn Första namnet → Andra namnet`]);
  });

  it.each([
    ["customerContacts", "customerNumber", "5001"],
    ["supplierContacts", "supplierNumber", "9001"],
  ] as const)("%s: new, and an existing contact is left alone", async (entity, numberField, number) => {
    await seedPartners();
    const fields = [numberField, "name", "phone"];
    const first = await run(entity, file(fields, [[number, "Kim Exempel", "070-000 00 01"]]));
    expect(first.changeSummary).toEqual({ created: 1, changed: 0, removed: 0, unchanged: 0 });
    const second = await run(entity, file(fields, [[number, "Kim Exempel", "070-000 00 99"], [number, "Alex Prov", "070-000 00 02"]]));
    expect(second.changeSummary).toEqual({ created: 1, changed: 0, removed: 0, unchanged: 1 });
    expect(second.skipped).toBe(1);
  });

  it.each([
    ["customerDeliveryAddresses", "customerNumber", "5001"],
    ["supplierDeliveryAddresses", "supplierNumber", "9001"],
  ] as const)("%s: new, and an existing address is left alone", async (entity, numberField, number) => {
    await seedPartners();
    const fields = [numberField, "label", "address", "postalCode", "city"];
    const first = await run(entity, file(fields, [[number, "Lagret", "Hamngatan 1", "59130", "Motala"]]));
    expect(first.changeSummary).toEqual({ created: 1, changed: 0, removed: 0, unchanged: 0 });
    const second = await run(entity, file(fields, [[number, "Lagret", "Hamngatan 1", "59130", "Motala"], [number, "Verkstaden", "Fabriksvägen 2", "59131", "Motala"]]));
    expect(second.changeSummary).toEqual({ created: 1, changed: 0, removed: 0, unchanged: 1 });
  });

  it("productionGroups, workCenters and legoWorkCenters: new, changed, unchanged", async () => {
    await seedPartners();
    const groups = await run("productionGroups", file(["code", "name"], [["SV", "Svets"], ["MO", "Montering"]]));
    expect(groups.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });
    const groupsAgain = await run("productionGroups", file(["code", "name"], [["SV", "Svetsning"], ["MO", "Montering"]]));
    expect(groupsAgain.changeSummary).toEqual({ created: 0, changed: 1, removed: 0, unchanged: 1 });
    expect(shown(groupsAgain.changes)).toEqual(["changed SV: Namn Svets → Svetsning"]);

    const fields = ["code", "name", "type", "hourlyRate"];
    const resources = await run("workCenters", file(fields, [["110", "Svetsrobot", "Maskin", "650"], ["120", "Montering", "Personal", "480"]]));
    expect(resources.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });
    const resourcesAgain = await run("workCenters", file(fields, [["110", "Svetsrobot", "Maskin", "675"], ["120", "Montering", "Personal", "480"], ["130", "Kap", "Maskin", "500"]]));
    expect(resourcesAgain.changeSummary).toEqual({ created: 1, changed: 1, removed: 0, unchanged: 1 });
    expect(changedOnly(resourcesAgain.changes)).toEqual(["changed 110: Timkostnad 650 → 675"]);

    const lego = await run("legoWorkCenters", file(["code", "name", "supplierNumber", "leadTimeDays"], [["910", "Extern lackering", "9002", "5"]]));
    expect(lego.changeSummary).toEqual({ created: 1, changed: 0, removed: 0, unchanged: 0 });
    const legoAgain = await run("legoWorkCenters", file(["code", "name", "supplierNumber", "leadTimeDays"], [["910", "Extern lackering", "9002", "7"]]));
    expect(legoAgain.changeSummary).toEqual({ created: 0, changed: 1, removed: 0, unchanged: 0 });
    expect(shown(legoAgain.changes)).toEqual(["changed 910: Ledtid (dagar) 5 → 7"]);
  });

  it("stockLocations: new, blocked, unchanged — with and without Lager in the file", async () => {
    const fields = ["warehouseName", "locationName", "fixed", "blocked", "blockedNote"];
    const first = await run("stockLocations", file(fields, [["Huvudlager", "A1", "Ja", "Nej", ""], ["Huvudlager", "A2", "Ja", "Nej", ""]]));
    expect(first.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });
    const second = await run("stockLocations", file(fields, [["Huvudlager", "A1", "Ja", "Ja", "Väntar på kontroll"], ["Huvudlager", "A2", "Ja", "Nej", ""]]));
    expect(second.changeSummary).toEqual({ created: 0, changed: 1, removed: 0, unchanged: 1 });
    expect(shown(second.changes)).toEqual(["changed A1/Huvudlager: Spärrad Nej → Ja, Spärranteckning – → Väntar på kontroll"]);
    const third = await run("stockLocations", file(["locationName", "fixed"], [["A2", "Nej"]]));
    expect(shown(third.changes)).toEqual(["changed A2/Huvudlager: Fast Ja → Nej"]);
  });

  it("articleLocations: the order is part of what changes, and a shorter list removes", async () => {
    await seedArticles();
    await imports.commit("stockLocations", file(["warehouseName", "locationName"], [["Huvudlager", "A1"], ["Huvudlager", "A2"], ["Huvudlager", "A3"]]));
    const fields = ["articleNumber", "warehouseName", "locationName"];
    const first = await run("articleLocations", file(fields, [["K-200", "Huvudlager", "A1"], ["K-200", "Huvudlager", "A2"]]));
    expect(first.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });
    const swapped = await run("articleLocations", file(fields, [["K-200", "Huvudlager", "A2"], ["K-200", "Huvudlager", "A1"]]));
    expect(swapped.changeSummary).toEqual({ created: 0, changed: 2, removed: 0, unchanged: 0 });
    const shorter = await run("articleLocations", file(fields, [["K-200", "Huvudlager", "A2"]]));
    expect(shorter.changeSummary).toEqual({ created: 0, changed: 0, removed: 1, unchanged: 1 });
  });

  it("priceListPrices: new list, changed price, a step left out — also when the file names the list by its name", async () => {
    await seedArticles();
    const fields = ["priceListCode", "priceListName", "currency", "articleNumber", "fromQuantity", "price"];
    const first = await run("priceListPrices", file(fields, [["ÅF", "Återförsäljare", "SEK", "T-100", "1", "600"], ["ÅF", "Återförsäljare", "SEK", "T-100", "10", "560"]]));
    expect(first.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 0 });
    const second = await run("priceListPrices", file(["priceListCode", "articleNumber", "fromQuantity", "price"], [["Återförsäljare", "T-100", "1", "615"]]));
    expect(second.changeSummary).toEqual({ created: 0, changed: 1, removed: 1, unchanged: 0 });
    expect(changedOnly(second.changes)).toEqual(["changed T-100/ÅF/1: Pris 600 → 615"]);
  });

  it("supplierPayments: the preview's changes are those of a commit that approves them all", async () => {
    await seedPartners();
    const input = file(["supplierNumber", "bankgiro"], [["9001", "5050-1055"], ["9002", ""]]);
    const approvals = (await imports.preview("supplierPayments", input)).rows.flatMap((row) => (row.approval ? [row.approval.fingerprint] : []));
    const result = await run("supplierPayments", { ...input, approvals });
    expect(result.changeSummary).toEqual({ created: 0, changed: 1, removed: 0, unchanged: 1 });
    expect(shown(result.changes)).toEqual(["changed 9001: Betalningssätt – → Bankgiro, Bankgiro – → 50501055"]);
  });

  // The registers of steg 3 share one shape: a row that differs, a new one
  // and one that is already so.
  const GRUNDDATA: [ImportEntity, string[], [string, string][], string[], string[]][] = [
    ["units", ["code", "codeEn"], [["zy1", "a"], ["zy2", "b"]], ["zy3", "c"], ["Kod (engelska) a → ny", "zy3"]],
    ["articleCodes", ["code", "description"], [["ZY1", "a"], ["ZY2", "b"]], ["ZY3", "c"], ["Beskrivning a → ny", "ZY3"]],
    ["packageTypes", ["code", "lengthMm"], [["ZY1", "10"], ["ZY2", "20"]], ["ZY3", "30"], ["Längd (mm) 10 → 12,5", "ZY3"]],
    ["deliveryTerms", ["code", "nameEn"], [["ZY1", "a"], ["ZY2", "b"]], ["ZY3", "c"], ["Benämning (engelska) a → ny", "ZY3"]],
    ["paymentTerms", ["code", "nameEn"], [["ZY1", "a"], ["ZY2", "b"]], ["ZY3", "c"], ["Benämning (engelska) a → ny", "ZY3"]],
    ["carriers", ["code", "name"], [["ZY1", "ZY a"], ["ZY2", "ZY b"]], ["ZY3", "ZY c"], ["Benämning ZY a → ZY ny", "ZY3"]],
    ["quoteLossReasons", ["code", "active"], [["ZY1", "Ja"], ["ZY2", "Ja"]], ["ZY3", "Ja"], ["Aktiv Ja → Nej", "ZY3"]],
    ["deviationReasons", ["code", "appliesCustomer"], [["ZY1", "Ja"], ["ZY2", "Ja"]], ["ZY3", "Ja"], ["", "ZY3"]],
    ["articleGroups", ["code", "generalMarkupPercent"], [["9101", "10"], ["9102", "20"]], ["9103", "30"], ["Generellt påslag (%) 10 → 12,5", "9103"]],
    ["materials", ["name", "category"], [["ZY1", "a"], ["ZY2", "b"]], ["ZY3", "c"], ["Kategori a → ny", "ZY3"]],
    ["employees", ["employeeNumber", "name", "phone"], [["ZY1", "070"], ["ZY2", "071"]], ["ZY3", "072"], ["Telefon 070 → 073", "ZY3"]],
    ["costCenters", ["code", "name"], [["ZY1", "a"], ["ZY2", "b"]], ["ZY3", "c"], ["Namn a → ny", "ZY3"]],
    ["projects", ["code", "startDate"], [["ZY1", "2026-01-01"], ["ZY2", "2026-01-02"]], ["ZY3", "2026-01-03"], ["Startdatum 2026-01-01 → 2026-02-01", "ZY3"]],
  ];
  const NEW_VALUE: Partial<Record<ImportEntity, string>> = {
    packageTypes: "12,5", carriers: "ZY ny", quoteLossReasons: "Nej", articleGroups: "12,5", employees: "073", projects: "2026-02-01",
  };
  it.each(GRUNDDATA)("%s", async (entity, fields, existing, created, [changed]) => {
    // An employee's file names the employee as well.
    const cells = (row: string[]) => (entity === "employees" ? [row[0]!, `Namn ${row[0]}`, row[1]!] : row);
    await run(entity, file(fields, existing.map(cells)));
    // Nothing to change on a kvalitetsorsak that must apply to something.
    if (entity === "deviationReasons") {
      const result = await run(entity, file(["code", "nameEn"], [[existing[0]![0], "ny"], [existing[1]![0], ""]]));
      expect(result.changeSummary).toEqual({ created: 0, changed: 1, removed: 0, unchanged: 1 });
      expect(shown(result.changes)).toEqual(["changed ZY1: Benämning (engelska) – → ny"]);
      return;
    }
    const result = await run(entity, file(fields, [[existing[0]![0], NEW_VALUE[entity] ?? "ny"], existing[1]!, created].map(cells)));
    expect(result.changeSummary).toEqual({ created: 1, changed: 1, removed: 0, unchanged: 1 });
    expect(changedOnly(result.changes)).toEqual([`changed ${existing[0]![0]}: ${changed}`]);
    expect((result.changes ?? []).filter((c) => c.kind === "created").map((c) => c.key[0])).toEqual([created[0]]);
  });

  it("measuringInstruments: the calibration and the holder show as the columns they are", async () => {
    await run("employees", file(["employeeNumber", "name"], [["ZY1", "Kim Exempel"], ["ZY2", "Alex Prov"]]));
    const fields = ["number", "name", "calibrationIntervalMonths", "lastCalibratedOn", "employeeNumber"];
    await run("measuringInstruments", file(fields, [["ZY1", "ZY Skjutmått", "12", "2025-03-01", "ZY1"], ["ZY2", "ZY Tolk", "", "", ""]]));
    const result = await run(
      "measuringInstruments",
      file(fields, [["ZY1", "", "", "2026-03-01", "ZY2"], ["ZY2", "ZY Tolk", "", "", ""], ["ZY3", "ZY Ny", "", "", ""]])
    );
    expect(result.changeSummary).toEqual({ created: 1, changed: 1, removed: 0, unchanged: 1 });
    expect(changedOnly(result.changes)).toEqual([
      "changed ZY1: Senast kalibrerad 2025-03-01 → 2026-03-01, Nästa kalibrering 2026-03-01 → 2027-03-01, Innehavare (anställningsnummer) ZY1 → ZY2",
    ]);
  });

  it("a material that gets another materialnummer is changed, not removed and new", async () => {
    await run("materials", file(["name", "materialNumber"], [["ZY1", ""], ["ZY2", "1.1"]]));
    const result = await run("materials", file(["name", "materialNumber"], [["ZY1", "3.1"], ["ZY2", "3.2"]]));
    expect(result.changeSummary).toEqual({ created: 0, changed: 2, removed: 0, unchanged: 0 });
    expect(shown(result.changes)).toEqual(["changed ZY1: Materialnummer – → 3.1", "changed ZY2: Materialnummer 1.1 → 3.2"]);
  });

  it("an employee's personal details are in the answer, never in the log", async () => {
    const fields = ["employeeNumber", "name", "active", "personalIdentityNumber", "wage", "address", "phone", "email"];
    const secret = ["19900101-0000", "32000", "Hemvägen 1", "070-0000000", "kim@example.com"];
    const result = await run("employees", file(fields, [["ZY1", "Kim Exempel", "Ja", ...secret]]));
    const [row] = await db.select().from(importLog).where(eq(importLog.entity, "employees"));
    const events = await db.select().from(auditLog);
    for (const text of [JSON.stringify(row), JSON.stringify(events)]) {
      for (const value of secret) expect(text).not.toContain(value);
    }
    expect(JSON.stringify(row!.changes)).toContain("•••");
    expect(JSON.stringify(result.changes)).toContain(secret[0]);
    expect((await db.select().from(employees))[0]).toMatchObject({ personalIdentityNumber: secret[0], wage: "32000.00" });
  });

  it("covers every import entity in this file", () => {
    // A new entity needs a case above (and its IMPORT_CHANGE_KEYS entry).
    const covered: ImportEntity[] = [
      "articles", "articleUnits", "routing", "bom", "supplierPrices", "customerPrices", "stockBalances",
      "customers", "customerContacts", "customerDeliveryAddresses", "suppliers", "supplierContacts",
      "supplierDeliveryAddresses", "workCenters", "legoWorkCenters", "productionGroups",
      "stockLocations", "articleLocations", "priceListPrices", "supplierPayments", "measuringInstruments",
      ...GRUNDDATA.map(([entity]) => entity),
    ];
    expect([...covered].sort()).toEqual([...ENTITIES].sort());
  });
});

describe("the batch preview's changes", () => {
  it("previews each file against what the earlier ones leave behind, and keeps nothing", async () => {
    const result = await imports.previewBatch([
      { entity: "customers", ...file(["customerNumber", "name"], [["5001", "Verkstadskunden"]]) },
      { entity: "customers", ...file(["customerNumber", "name", "city"], [["5001", "Verkstadskunden AB", "Motala"]]) },
      { entity: "customerContacts", ...file(["customerNumber", "name"], [["5001", "Kim Exempel"]]) },
    ]);
    expect(result.files.map((f) => (f.status === "previewed" ? f.changeSummary : f.status))).toEqual([
      { created: 1, changed: 0, removed: 0, unchanged: 0 },
      { created: 0, changed: 1, removed: 0, unchanged: 0 },
      { created: 1, changed: 0, removed: 0, unchanged: 0 },
    ]);
    const second = result.files[1]!;
    expect(shown(second.status === "previewed" ? second.changes : [])).toEqual([
      "changed 5001: Namn Verkstadskunden → Verkstadskunden AB, Postort – → Motala",
    ]);
    // Nothing is kept: no customer, no log row, no event.
    expect((await db.execute(sql`SELECT count(*)::int AS n FROM customers`))[0]).toEqual({ n: 0 });
    expect(await db.select().from(importLog)).toEqual([]);
    expect(await db.select().from(auditLog)).toEqual([]);
  });

  it("a failed or blocked file carries no changes, and the existing fields are as before", async () => {
    const result = await imports.previewBatch([
      { entity: "customerContacts", ...file(["customerNumber", "name"], [["4711", "Kim Exempel"]]) },
      { entity: "customers", ...file(["customerNumber", "name"], [["5001", "Verkstadskunden"]]) },
    ]);
    expect(result.files.map((f) => f.status)).toEqual(["failed", "blocked"]);
    expect(result.files[0]).not.toHaveProperty("changes");
    expect(result.files[0]).not.toHaveProperty("changeSummary");
    expect(Object.keys(result.files[0]!).sort()).toEqual(["error", "rows", "status", "summary", "willCreate"]);
  });

  it("/imports/:entity/preview is unchanged: no changes there", async () => {
    const preview = await imports.preview("customers", file(["customerNumber", "name"], [["5001", "Verkstadskunden"]]));
    expect(Object.keys(preview).sort()).toEqual(["rows", "summary", "willCreate"]);
  });
});

describe("importloggen skrivs i importens transaktion", () => {
  async function makeUser() {
    const [user] = await db
      .insert(users)
      .values({ email: `imp-${crypto.randomUUID()}@example.com`, passwordHash: "x", name: "Importör Exempel", role: "admin" })
      .returning();
    return user!;
  }

  it("writes one row and one event per committed file, with the counts, the file name and the settings", async () => {
    const user = await makeUser();
    await imports.commit("customers", file(["customerNumber", "name"], [["5001", "Verkstadskunden"], ["5002", "Båtbyggarna"]]));
    const result = await imports.commit(
      "customers",
      file(["customerNumber", "name"], [["5001", "Verkstadskunden AB"], ["5002", "Hoppas över"], ["5003", "Ny kund"]], {
        fileName: "  kunder 2026.xlsx ",
        skipExisting: false,
      }),
      { userId: user.id }
    );
    expect(result).toMatchObject({ created: 1, updated: 2, skipped: 0 });
    expect(result.changeSummary).toEqual({ created: 1, changed: 2, removed: 0, unchanged: 0 });

    const rows = await db.select().from(importLog).orderBy(importLog.createdAt, importLog.fileName);
    expect(rows.length).toBe(2);
    const row = rows.find((r) => r.id === result.logId)!;
    expect(row).toMatchObject({
      createdBy: user.id,
      entity: "customers",
      fileName: "kunder 2026.xlsx",
      rowCount: 3,
      createdCount: 1,
      changedCount: 2,
      removedCount: 0,
      unchangedCount: 0,
      skippedCount: 0,
      options: { skipExisting: false },
    });
    expect(row.changes).toEqual(result.changes);
    // A call without a file name or a user is logged too.
    expect(rows.find((r) => r.id !== result.logId)).toMatchObject({ fileName: null, createdBy: null, rowCount: 2, createdCount: 2 });

    // The event carries the counts — never the changed values.
    const events = await db.select().from(auditLog).where(eq(auditLog.entityId, row.id));
    expect(events.length).toBe(1);
    expect(events[0]).toMatchObject({
      entityType: "import",
      action: "committed",
      userId: user.id,
      detail: { entity: "customers", fileName: "kunder 2026.xlsx", rowCount: 3, created: 1, changed: 2, removed: 0, unchanged: 0, skipped: 0 },
    });
    expect(JSON.stringify(events[0]!.detail)).not.toContain("Verkstadskunden");
  });

  it("counts the skipped rows of Hoppa över befintliga", async () => {
    await imports.commit("customers", file(["customerNumber", "name"], [["5001", "Verkstadskunden"]]));
    const result = await imports.commit("customers", file(["customerNumber", "name"], [["5001", "Annat namn"], ["5002", "Ny"]], { skipExisting: true }));
    expect(result.changeSummary).toEqual({ created: 1, changed: 0, removed: 0, unchanged: 1 });
    const [row] = await db.select().from(importLog).where(eq(importLog.id, result.logId!));
    expect(row).toMatchObject({ skippedCount: 1, createdCount: 1, unchangedCount: 1, options: { skipExisting: true } });
  });

  it("a file with a row error writes nothing — no rows, no log row, no event — and answers with the whole preview", async () => {
    await seedPartners();
    await db.execute(sql`TRUNCATE import_log, audit_log`);
    const input = file(["customerNumber", "name"], [["5001", "Kim Exempel"], ["4711", "Okänd kunds kontakt"]]);
    const err = await imports.commit("customerContacts", input).catch((e) => e);
    expect(err).toBeInstanceOf(ImportValidationError);
    expect((err as ImportValidationError).payload.summary).toMatchObject({ error: 1, create: 1 });
    expect((err as ImportValidationError).payload.rows.length).toBe(2);
    expect((await db.execute(sql`SELECT count(*)::int AS n FROM customer_contacts`))[0]).toEqual({ n: 0 });
    expect(await db.select().from(importLog)).toEqual([]);
    expect(await db.select().from(auditLog)).toEqual([]);
  });

  it("a mapping error is still a mapping error, and leaves no log row", async () => {
    await expect(imports.commit("customers", file(["name"], [["Utan nummer"]]))).rejects.toBeInstanceOf(ImportMappingError);
    await expect(
      imports.commit("routing", file(["articleNumber", "sequenceNo", "workCenterCode"], [], { updateExisting: true, skipExisting: true }))
    ).rejects.toBeInstanceOf(ImportMappingError);
    expect(await db.select().from(importLog)).toEqual([]);
  });

  it("a write that fails inside the transaction rolls the rows AND the log row back", async () => {
    // The log write itself fails (a user id that does not exist): everything
    // the file wrote before it is gone too.
    const input = file(["customerNumber", "name"], [["5001", "Verkstadskunden"]]);
    await expect(imports.commit("customers", input, { userId: "11111111-1111-4111-8111-111111111111" })).rejects.toThrow();
    expect((await db.execute(sql`SELECT count(*)::int AS n FROM customers`))[0]).toEqual({ n: 0 });
    expect(await db.select().from(importLog)).toEqual([]);
    expect(await db.select().from(auditLog)).toEqual([]);
  });

  it("a number taken by somebody else between the plan and the write is a conflict, with nothing kept", async () => {
    // The plan sees no customer 5001; a concurrent create commits it before
    // the import's insert — the unique index refuses the import's row.
    const repo = createImportRepository(db);
    const runners = createImportRunners(db);
    const racing = createImportService(repo, {
      ...runners,
      transaction: (fn) =>
        runners.transaction(async (txRepo, tools) =>
          fn(
            {
              ...txRepo,
              executeCustomerPlan: async (plan) => {
                // Outside the import's transaction, as another session would.
                await db.execute(sql`INSERT INTO customers (customer_number, name) VALUES ('5001', 'Hann före')`);
                return txRepo.executeCustomerPlan(plan);
              },
            },
            tools
          )
        ),
    });
    await expect(racing.commit("customers", file(["customerNumber", "name"], [["5001", "Verkstadskunden"], ["5002", "Båtbyggarna"]]))).rejects.toBeInstanceOf(
      ImportConflictError
    );
    expect(await db.execute(sql`SELECT customer_number, name FROM customers ORDER BY 1`)).toEqual([{ customer_number: "5001", name: "Hann före" }]);
    expect(await db.select().from(importLog)).toEqual([]);
    expect(await db.select().from(auditLog)).toEqual([]);
  });

  it("a service without the run's transaction commits as before: no changes, no log row", async () => {
    const bare = createImportService(createImportRepository(db));
    const result = await bare.commit("customers", file(["customerNumber", "name"], [["5001", "Verkstadskunden"]]));
    expect(result).toMatchObject({ created: 1, updated: 0, skipped: 0, skippedRows: [] });
    expect(result).not.toHaveProperty("changes");
    expect(result).not.toHaveProperty("logId");
    expect(await db.select().from(importLog)).toEqual([]);
  });
});

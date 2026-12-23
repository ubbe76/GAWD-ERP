import { describe, expect, it } from "vitest";
import { ARTICLE_BOUND_EXPORT_ENTITIES as SHARED_ARTICLE_BOUND, IMPORT_COMMIT_ORDER as SHARED_COMMIT_ORDER, MAX_IMPORT_BATCH_FILES, importEntitySchema } from "@navet/shared";
import { IMPORT_TEMPLATES } from "../src/modules/import/service/import-template.js";
import { IMPORT_CATALOG, importConfig, importOrderOf, importTypeLabel, isImportType } from "../../web/lib/importCatalog.js";
import { ARTICLE_BOUND_EXPORT_ENTITIES, IMPORT_COMMIT_ORDER, IMPORT_TEMPLATE_FILES } from "../../web/lib/importEntities.js";
import { contentDisposition } from "../src/modules/system/service/content-disposition.js";
import { MAX_IMPORT_TEXT_BYTES, assertImportPartsFit } from "../src/modules/import/service/import-parts.js";
import { importErrorFileName } from "../src/modules/import/service/error-file.js";
import { dispositionFileName } from "../../web/lib/downloadResponse.js";
import {
  IMPORT_MAX_FILES,
  IMPORT_MAX_TEXT_BYTES,
  approvalGroups,
  approvalHeadline,
  mappingProblem,
  changesNothing,
  correctsFile,
  replacesFile,
  reviewCounts,
  reviewFilters,
  resultHeadline,
  reviewHeadline,
  rowCountText,
  textBytes,
  unreadColumns,
  validApprovals,
  type ReviewRow,
  type DroppedFile,
} from "../../web/lib/importReview.js";

// The page Importera och exportera (/system/import): its catalogue of file
// types and the rules of the step Kontrollera.

const listed = IMPORT_CATALOG.flatMap((group) => group.types);

describe("the catalogue", () => {
  it("lists every import type exactly once, with its columns, template and place in the order", () => {
    expect(listed.map((type) => type.entity).sort()).toEqual([...importEntitySchema.options].sort());
    for (const { entity } of listed) {
      expect(importConfig(entity)?.fields.length, entity).toBeGreaterThan(0);
      expect(IMPORT_TEMPLATE_FILES[entity], entity).toBeDefined();
      expect(importOrderOf(entity), entity).toBeLessThan(listed.length);
    }
  });

  it("gives every type a name of its own", () => {
    const labels = listed.map((type) => type.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(importTypeLabel("customerContacts")).toBe("Kundkontakter");
    expect(importTypeLabel(null)).toBe("Okänd typ");
  });

  it("runs what others refer to first", () => {
    const before = (a: string, b: string) => expect(importOrderOf(a), `${a} före ${b}`).toBeLessThan(importOrderOf(b));
    before("suppliers", "articles");
    before("suppliers", "legoWorkCenters");
    before("workCenters", "routing");
    before("articles", "bom");
    before("routing", "bom");
    before("customers", "customerPrices");
    before("articles", "stockBalances");
  });

  it("mirrors shared's order and article-bound types, and rejects unknown ones", () => {
    expect(IMPORT_COMMIT_ORDER).toEqual([...SHARED_COMMIT_ORDER]);
    expect([...ARTICLE_BOUND_EXPORT_ENTITIES].sort()).toEqual([...SHARED_ARTICLE_BOUND].sort());
    expect(isImportType("annat")).toBe(false);
    expect(isImportType(undefined)).toBe(false);
  });
});

const row = (rowNumber: number, over: Partial<ReviewRow> = {}): ReviewRow => ({
  rowNumber,
  action: "update",
  errors: [],
  warnings: [],
  values: {},
  ...over,
});

describe("the generated chapter Importmallar", () => {
  it("calls every file type what the page calls it", () => {
    for (const template of IMPORT_TEMPLATES) expect(template.typeLabel, template.entity).toBe(importTypeLabel(template.entity));
  });
});

describe("the review", () => {
  const fields = [
    { field: "articleNumber", label: "Artikelnummer", required: true },
    { field: "name", label: "Benämning", required: false },
  ] as Parameters<typeof mappingProblem>[1];

  it("asks for a required column and for two columns read as the same field", () => {
    expect(mappingProblem({ A: "name" }, fields)).toBe("Välj vilken kolumn som är Artikelnummer.");
    expect(mappingProblem({ A: "articleNumber", B: "name", C: "name" }, fields)).toBe("Två kolumner läses som Benämning. Välj en av dem.");
    expect(mappingProblem({ A: "articleNumber", B: "name", C: null }, fields)).toBeNull();
  });

  it("names the columns that are not read, in the file's order", () => {
    expect(unreadColumns(["B", "A", "C"], { A: null, B: "name" })).toEqual(["A", "C"]);
  });

  it("counts rows once: a row with an error is not also a warning", () => {
    const rows = [
      row(2, { errors: ["fel"], warnings: ["obs"] }),
      row(3, { warnings: ["obs"] }),
      row(4, { action: "skip" }),
      row(5),
    ];
    const summary = { created: 1, changed: 2, removed: 0, unchanged: 480 };
    const counts = reviewCounts(rows, summary);
    expect(counts).toEqual({ error: 1, changed: 2, created: 1, removed: 0, warning: 1, skipped: 1 });
    expect(reviewFilters(counts)).toEqual(["error", "changed", "created", "warning", "skipped"]);
    expect(reviewHeadline(counts, summary)).toBe("1 ny · 2 ändras · 480 oförändrade · 1 hoppas över · 1 fel · 1 varning");
  });

  it("says when nothing changes, and does not claim it before the changes are known", () => {
    const same = { created: 0, changed: 0, removed: 0, unchanged: 3 };
    expect(reviewHeadline(reviewCounts([row(2)], same), same)).toBe("Inget ändras · 3 oförändrade");
    expect(reviewHeadline(reviewCounts([row(2, { errors: ["fel"] })], null), null)).toBe("1 fel");
  });

  it("says the same in the past tense once it is done, and counts rows in words", () => {
    expect(resultHeadline({ created: 2, changed: 1, removed: 1, unchanged: 0 }, 3)).toBe("2 nya · 1 ändrad · 1 borttagen · 3 överhoppade");
    expect(resultHeadline({ created: 0, changed: 0, removed: 0, unchanged: 1 }, 0)).toBe("Inget ändrades · 1 oförändrad");
    expect([rowCountText(1), rowCountText(4)]).toEqual(["1 rad", "4 rader"]);
  });
});

describe("the files where nothing changes, shown as one line", () => {
  it("are only those with nothing at all to look at", () => {
    const same = { created: 0, changed: 0, removed: 0, unchanged: 3 };
    expect(changesNothing([row(2), row(3, { action: "skip" })], same)).toBe(true);
    expect(changesNothing([], { ...same, unchanged: 0 })).toBe(true);
    for (const key of ["created", "changed", "removed"] as const) expect(changesNothing([row(2)], { ...same, [key]: 1 })).toBe(false);
    expect(changesNothing([row(2, { warnings: ["obs"] })], same)).toBe(false);
    expect(changesNothing([row(2, { errors: ["fel"] })], same)).toBe(false);
    // Not known yet, and betaluppgifter that wait for a tick.
    expect(changesNothing([row(2)], null)).toBe(false);
    expect(changesNothing([row(2, { approval: { fingerprint: "a", replaces: false, fields: [] } })], same)).toBe(false);
  });
});

describe("dropping a file again", () => {
  const file = (name: string, detected: string | null, extra: Partial<DroppedFile> = {}): DroppedFile => ({
    name, detected, source: name, parts: 1, errorFileName: null, ...extra,
  });
  const before = file("påslag.csv", "articles");

  it("replaces the file of the same name and the same kind, never another kind's", () => {
    expect(replacesFile(file("påslag.csv", "articles"), before)).toBe(true);
    // The customers' and the suppliers' files share their names.
    expect(replacesFile(file("Övrigt.xlsx", "suppliers"), file("Övrigt.xlsx", "customers"))).toBe(false);
    expect(replacesFile(file("annan.csv", "articles"), before)).toBe(false);
  });

  it("replaces the file its error file was made of, whatever the download was renamed to", () => {
    // The name goes the whole way: the API's header, the browser, the page.
    const saved = dispositionFileName(contentDisposition(importErrorFileName(before.name)))!;
    expect(saved).toBe("påslag-fel.xlsx");
    const downloaded = { ...before, errorFileName: saved };
    expect(replacesFile(file("påslag-fel.xlsx", "articles"), downloaded)).toBe(true);
    expect(replacesFile(file("påslag-fel (1).xlsx", null), downloaded)).toBe(true);
    // Not downloaded here: a file of its own.
    expect(replacesFile(file("påslag-fel.xlsx", "articles"), before)).toBe(false);
  });

  it("replaces every part of the same workbook or zip, but corrects only the part it is", () => {
    const book = { source: "allt.xlsx", parts: 2 };
    const customers = file("allt – Kunder.xlsx", "customers", book);
    const articles = file("allt – Artiklar.xlsx", "articles", book);
    expect(replacesFile(articles, customers)).toBe(true);
    expect(correctsFile(articles, customers)).toBe(false);
    // The book now has one sheet: the other's part goes too.
    expect(replacesFile(file("allt.xlsx", "articles"), customers)).toBe(true);
    // Two uploads never touch each other, and neither do two kinds of one name.
    expect(replacesFile(file("allt – Kunder.xlsx", "customers", { source: "annan.xlsx", parts: 2 }), articles)).toBe(false);
  });

  it("reads the name without filename*, and none at all", () => {
    expect(dispositionFileName('attachment; filename="export.zip"')).toBe("export.zip");
    expect(dispositionFileName("attachment; filename=\"a.csv\"; filename*=UTF-8''%E0%A4%A")).toBe("a.csv");
    expect(dispositionFileName("")).toBeNull();
  });

  it("takes as many files as the API reviews at once", () => {
    expect(IMPORT_MAX_FILES).toBe(MAX_IMPORT_BATCH_FILES);
  });
});

describe("files dropped together", () => {
  it("are held to what the API takes, counted as the API counts it", () => {
    expect(IMPORT_MAX_TEXT_BYTES).toBe(MAX_IMPORT_TEXT_BYTES);
    const table = { headers: ["Benämning"], rows: [["Fläns höger"], ["5 €"], [""], ["🙂"]] };
    const bytes = textBytes([table]);
    expect(bytes).toBe([...table.headers, ...table.rows.flat()].reduce((sum, cell) => sum + Buffer.byteLength(cell) + 3, 0));
    expect(() => assertImportPartsFit([table], bytes)).not.toThrow();
    expect(() => assertImportPartsFit([table], bytes - 1)).toThrow();
  });
});

describe("Betaluppgifter: the rows that wait for a tick", () => {
  it("counts what is approved, not what the review would change", () => {
    const waiting = (rowNumber: number, fingerprint: string): ReviewRow => ({
      rowNumber, action: "update", errors: [], warnings: [], values: {}, approval: { fingerprint, replaces: false, fields: [] },
    });
    const rows: ReviewRow[] = [waiting(2, "a"), waiting(3, "b"), { rowNumber: 4, action: "skip", errors: [], warnings: [], values: {} }];
    const summary = { created: 0, changed: 2, removed: 0, unchanged: 1 };
    expect(approvalHeadline(rows, new Set(), summary)).toBe("0 av 2 godkända · 1 oförändrad · 1 hoppas över");
    expect(approvalHeadline(rows, new Set(["b", "gammal"]), summary)).toBe("1 av 2 godkända · 1 oförändrad · 1 hoppas över");
  });

  const row = (rowNumber: number, approval?: ReviewRow["approval"]): ReviewRow => ({
    rowNumber,
    action: "update",
    errors: [],
    warnings: rowNumber === 3 ? ["heter något annat"] : [],
    values: { supplierNumber: `500${rowNumber}`, name: "Exempel AB" },
    ...(approval ? { approval } : {}),
  });
  const fields = [{ field: "bankgiro", label: "Bankgiro", before: null, after: "50501055" }];
  const rows = [row(2, { fingerprint: "a", replaces: false, fields }), row(3, { fingerprint: "b", replaces: true, fields }), row(4)];

  it("keeps a supplier without details apart from one whose details change", () => {
    const { added, replaced } = approvalGroups(rows);
    expect(added.map((r) => [r.supplierNumber, r.fingerprint])).toEqual([["5002", "a"]]);
    expect(replaced).toEqual([{ rowNumber: 3, fingerprint: "b", supplierNumber: "5003", name: "Exempel AB", fields, warnings: ["heter något annat"] }]);
  });

  it("a new review keeps only the ticks that still show the same change", () => {
    expect([...validApprovals(rows, new Set(["a", "gammal"]))]).toEqual(["a"]);
    expect(validApprovals([], new Set(["a"])).size).toBe(0);
  });
});

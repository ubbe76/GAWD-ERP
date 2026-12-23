import { describe, expect, it } from "vitest";
import { ARTICLE_BOUND_EXPORT_ENTITIES as SHARED_ARTICLE_BOUND, IMPORT_COMMIT_ORDER as SHARED_COMMIT_ORDER, importEntitySchema } from "@navet/shared";
import { IMPORT_TEMPLATES } from "../src/modules/import/service/import-template.js";
import { IMPORT_CATALOG, importConfig, importOrderOf, importTypeLabel, isImportType } from "../../web/lib/importCatalog.js";
import { ARTICLE_BOUND_EXPORT_ENTITIES, IMPORT_COMMIT_ORDER, IMPORT_TEMPLATE_FILES } from "../../web/lib/importEntities.js";
import {
  approvalGroups,
  mappingProblem,
  reviewCounts,
  reviewFilters,
  resultHeadline,
  reviewHeadline,
  rowCountText,
  unreadColumns,
  validApprovals,
  type ReviewRow,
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

describe("Betaluppgifter: the rows that wait for a tick", () => {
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

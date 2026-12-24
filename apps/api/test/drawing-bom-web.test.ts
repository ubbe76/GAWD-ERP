import { describe, expect, it } from "vitest";
import {
  addedText,
  asExisting,
  asNew,
  draftBody,
  draftRows,
  draftSummary,
  existingRows,
  partsListFiles,
  proposedQuantity,
  readText,
  rowNotes,
  rowProblem,
  rowStatus,
  statusSummary,
  submitLabel,
  withArticle,
  withLoadedUnits,
  type DrawingBomArticle,
  type DrawingBomRow,
} from "../../web/lib/drawingBom.js";
import { addBomRowsSchema } from "@navet/shared";

// Läs in från ritning, the list the user reviews (the web's pure rules): what
// a row starts as, the proposed quantity, what a row lacks and what is sent.
// All data made up.

const unit = (code: string, factor = 1, unitId = factor === 1 ? "" : `u-${code}`) => ({ unitId, code, factor });
const article = (articleNumber: string, units = [unit("st")], facts: Partial<DrawingBomArticle> = {}): DrawingBomArticle => ({
  id: `id-${articleNumber}`,
  articleNumber,
  name: `Artikel ${articleNumber}`,
  type: "purchased",
  active: true,
  units,
  ...facts,
});
const printed = (facts: Partial<DrawingBomRow> = {}): DrawingBomRow => ({
  position: "1",
  articleNumber: "7001",
  name: "Benram",
  quantity: 2,
  unit: null,
  lengthMm: null,
  material: null,
  uncertain: false,
  article: null,
  suggestion: null,
  self: false,
  partOf: null,
  ...facts,
});
const structureRow = (componentArticleId: string, position: string | null, quantity = "2") => ({ id: `b-${componentArticleId}-${position}`, componentArticleId, position, quantity, unitFactor: null, unitCode: "st" });
const draft = (facts: Partial<DrawingBomRow> = {}) => draftRows([printed(facts)], [], [])[0]!;

describe("the proposed quantity", () => {
  const propose = (row: Partial<DrawingBomRow>, units: ReturnType<typeof unit>[]) => proposedQuantity(printed(row), units);

  it("is the printed one for an article counted in pieces", () => {
    expect(propose({ quantity: 4 }, [unit("st")])).toEqual({ quantity: "4", unitId: "", note: null, warn: false });
    expect(propose({ quantity: 4, unit: "st" }, [unit("Styck")])).toMatchObject({ quantity: "4", note: null });
    // A length column on a part counted in pieces changes nothing.
    expect(propose({ quantity: 4, lengthMm: 1250 }, [unit("st")])).toMatchObject({ quantity: "4", note: null });
    // Pieces is one of the article's other units.
    expect(propose({ quantity: 4, lengthMm: 1250 }, [unit("m"), unit("st", 0.16)])).toMatchObject({ quantity: "4", unitId: "u-st" });
  });

  it("follows the printed unit, and converts lengths and weights", () => {
    expect(propose({ quantity: 2.5, unit: "m" }, [unit("st"), unit("m", 6)])).toMatchObject({ quantity: "2.5", unitId: "u-m", note: null });
    expect(propose({ quantity: 1250, unit: "mm" }, [unit("m")])).toEqual({ quantity: "1.25", unitId: "", note: "1\u00a0250 mm på ritningen", warn: false });
    expect(propose({ quantity: 300, unit: "g" }, [unit("kg")])).toMatchObject({ quantity: "0.3", warn: false });
    // 0.01 mm of a metre article would round to nothing: left as printed, and said.
    expect(propose({ quantity: 0.01, unit: "mm" }, [unit("m")])).toMatchObject({ quantity: "0.01", warn: true });
  });

  it("makes metres of cut lengths", () => {
    expect(propose({ quantity: 4, lengthMm: 1250 }, [unit("m")])).toEqual({ quantity: "5", unitId: "", note: "4 st × 1\u00a0250 mm", warn: false });
    expect(propose({ quantity: 3, unit: "st", lengthMm: 333 }, [unit("m")])).toMatchObject({ quantity: "0.999" });
  });

  it("warns when the figure is in another unit than the article", () => {
    expect(propose({ quantity: 4 }, [unit("kg")])).toEqual({ quantity: "4", unitId: "", note: "Ritningen anger 4 st, artikelns enhet är kg. Kontrollera antalet.", warn: true });
    expect(propose({ quantity: 4, unit: "l" }, [unit("st")])).toMatchObject({ quantity: "4", warn: true });
    expect(propose({ quantity: null }, [unit("kg")])).toEqual({ quantity: "", unitId: "", note: null, warn: false });
  });
});

describe("what a row starts as", () => {
  it("is linked and ticked, new and ticked, or waits for the user's choice", () => {
    const rows = draftRows(
      [
        printed({ article: article("7001") }),
        printed({ position: "2", articleNumber: "7003" }),
        printed({ position: "3", articleNumber: "R-1", suggestion: { article: article("8001"), via: "drawing" } }),
        printed({ position: "4", articleNumber: "7000", self: true }),
        printed({ position: "1.1", partOf: "1" }),
      ],
      [],
      []
    );
    expect(rows.map((row) => [row.kind, row.include])).toEqual([
      ["article", true],
      ["new", true],
      ["undecided", true],
      ["new", false],
      ["new", false],
    ]);
    expect(rows.map(rowProblem)).toEqual([null, null, { field: "article", text: "Välj artikel, eller skapa en ny." }, null, null]);
    expect(readText(rows)).toBe("5 rader lästa:");
    expect(statusSummary(rows, new Map()).map((item) => item.label)).toEqual(["1 finns i registret", "2 nya artiklar", "1 att välja artikel för"]);
    expect(rowNotes(rows[4]!)).toEqual([{ text: "Ingår i pos. 1, som redan är med på listan.", warn: false }]);
  });

  it("gives a new article the drawing's number and name, and a known unit", () => {
    const [metre] = draftRows([printed({ unit: "m" })], [], [{ id: "unit-m", code: "M" }]);
    expect(metre).toMatchObject({ newNumber: "7001", newName: "Benram", newType: "purchased", newUnitId: "unit-m", quantity: "2" });
    expect(draft({ articleNumber: null, name: "Skruv M8" })).toMatchObject({ newNumber: "", newName: "Skruv M8" });
    expect(draft({ name: null })).toMatchObject({ newName: "7001" });
    expect(rowNotes(draft({ unit: "l" }))).toEqual([{ text: "Ritningen anger enheten l.", warn: true }]);
  });

  it("leaves out what the structure already has, one row for one", () => {
    const linked = (position: string) => printed({ position, article: article("7001") });
    const once = draftRows([linked("1"), linked("5")], [structureRow("id-7001", "5")], []);
    // The same Pos. is the one that is there; the other is added.
    expect(once.map((row) => row.include)).toEqual([true, false]);
    // Said by the row's mark, not once more as a note.
    expect(rowNotes(once[1]!)).toEqual([]);
    expect(draftRows([linked("1")], [structureRow("id-7001", null)], [])[0]!.include).toBe(false);
    expect(draftRows([linked("1"), linked("5")], [structureRow("id-7001", null), structureRow("id-7001", null)], []).map((r) => r.include)).toEqual([false, false]);
  });
});

describe("the same drawing read again", () => {
  it("knows a part that came in through a suggestion by its Pos.", () => {
    const suggested = (position: string | null) => printed({ position, articleNumber: "R-1", suggestion: { article: article("8001"), via: "drawing" } });
    const again = draftRows([suggested("3")], [structureRow("id-8001", "3")], [])[0]!;
    expect(again).toMatchObject({ kind: "undecided", include: false });
    expect(rowProblem(again)).toBeNull();
    // On another Pos., or without one, it is still a choice to make.
    expect(draftRows([suggested("4")], [structureRow("id-8001", "3")], [])[0]!.include).toBe(true);
    expect(draftRows([suggested(null)], [structureRow("id-8001", null)], [])[0]!.include).toBe(true);
  });
});

// Användaren 2026-12-24: see at a glance which articles are in the structure
// already, which are in the register and which are new.
describe("where the row's article stands", () => {
  const linked = draft({ article: article("8001") });
  const suggested = draft({ suggestion: { article: article("8001"), via: "drawing" } });

  it("is one of four marks, filled only where something should be looked at", () => {
    expect(rowStatus(linked, undefined)).toEqual({ kind: "register", label: "Finns i registret", tone: "running", quiet: true });
    expect(rowStatus(draft(), undefined)).toEqual({ kind: "new", label: "Ny artikel", tone: "done", quiet: false });
    expect(rowStatus(suggested, undefined)).toEqual({ kind: "choose", label: "Välj artikel", tone: "stopped", quiet: false });
    // An emptied choice is still to be made.
    expect(rowStatus(asExisting(draft()), undefined).kind).toBe("choose");
  });

  it("puts the structure first, with its quantity, and warns when the row is added once more", () => {
    const row = { ...linked, include: false };
    expect(rowStatus(row, structureRow("id-8001", "1", "4"))).toEqual({ kind: "structure", label: "Redan i strukturen med 4 st", tone: "draft", quiet: true });
    expect(rowStatus({ ...row, include: true }, structureRow("id-8001", "1", "4"))).toMatchObject({ kind: "structure", tone: "delayed", quiet: false });
  });

  it("goes quiet on a row that is not ticked, and follows the row when it changes", () => {
    expect(rowStatus({ ...draft(), include: false }, undefined)).toMatchObject({ label: "Ny artikel", quiet: true });
    expect(rowStatus({ ...suggested, include: false }, undefined)).toMatchObject({ label: "Välj artikel", quiet: true });
    expect(rowStatus(withArticle(suggested, article("8001")), undefined).kind).toBe("register");
    expect(rowStatus(asNew(suggested), undefined).kind).toBe("new");
  });

  it("is counted above the list in the same words, one mark per kind", () => {
    const rows = [linked, draft(), suggested].map((row, index) => ({ ...row, id: String(index) }));
    expect(statusSummary(rows, new Map())).toEqual([
      { kind: "register", label: "1 finns i registret", tone: "running", quiet: true },
      { kind: "new", label: "1 ny artikel", tone: "done", quiet: false },
      { kind: "choose", label: "1 att välja artikel för", tone: "stopped", quiet: false },
    ]);
  });
});

describe("changing a row", () => {
  it("keeps a typed quantity when the article changes, and works out an untouched one again", () => {
    const row = draft({ quantity: 4, lengthMm: 500 });
    expect(row.quantity).toBe("4");
    expect(withArticle(row, article("8001", [unit("m")]))).toMatchObject({ kind: "article", include: true, quantity: "2" });
    const typed = { ...row, quantity: "7", quantityTouched: true };
    expect(withArticle(typed, article("8001", [unit("m")])).quantity).toBe("7");
    expect(asNew(withArticle(row, article("8001", [unit("m")])))).toMatchObject({ kind: "new", article: null, quantity: "4" });
    expect(asNew(typed).quantity).toBe("7");
  });

  it("goes back from a new article to what the drawing gave", () => {
    const suggestion = { article: article("8001"), via: "name" as const };
    expect(asExisting(asNew(draft({ suggestion })))).toMatchObject({ kind: "undecided", article: null });
    expect(asExisting(asNew(draft({ article: article("7001") })))).toMatchObject({ kind: "article", article: { articleNumber: "7001" } });
    expect(rowProblem(asExisting(draft()))).toEqual({ field: "article", text: "Välj artikel." });
  });

  it("takes in the article's other units without undoing the user", () => {
    const picked = withArticle(draft({ quantity: 2, unit: "m" }), article("8001"));
    expect(rowNotes(picked)[0]).toMatchObject({ warn: true });
    const loaded = withLoadedUnits(picked, "id-8001", [unit("m", 6)]);
    expect(loaded).toMatchObject({ unitId: "u-m", quantity: "2" });
    expect(rowNotes(loaded)).toEqual([]);
    expect(withLoadedUnits({ ...picked, include: false }, "id-8001", [unit("m", 6)]).include).toBe(false);
    expect(withLoadedUnits({ ...picked, quantity: "9", quantityTouched: true }, "id-8001", [unit("m", 6)])).toMatchObject({ quantity: "9", unitId: "" });
    // The user has gone on to another article.
    expect(withLoadedUnits(picked, "id-9999", [unit("m", 6)])).toBe(picked);
  });

  it("says what a ticked row lacks", () => {
    expect(rowProblem(draft({ quantity: null }))).toEqual({ field: "quantity", text: "Fyll i antal." });
    expect(rowProblem({ ...draft(), quantity: "0" })?.field).toBe("quantity");
    expect(rowProblem({ ...draft(), newName: " " })).toEqual({ field: "article", text: "Fyll i benämning." });
    expect(rowProblem({ ...draft(), kind: "article", article: null })).toEqual({ field: "article", text: "Välj artikel." });
    expect(rowProblem({ ...draft({ quantity: null }), include: false })).toBeNull();
    expect(rowNotes(withArticle(draft({ uncertain: true }), article("8001", [unit("st")], { active: false }))).map((n) => n.text)).toEqual([
      "Artikeln är inaktiv.",
      "Osäker läsning. Jämför med ritningen.",
    ]);
  });
});

describe("what is sent and said", () => {
  it("sends the ticked rows only, in a form the API takes", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const rows = draftRows(
      [printed({ article: article("7001", [unit("st")], { id }) }), printed({ position: null, articleNumber: null, name: "Skruv M8", quantity: 12 }), printed({ position: "3", articleNumber: "7009" })],
      [],
      []
    );
    rows[2]!.include = false;
    const body = draftBody(rows);
    expect(body).toEqual({
      rows: [
        { componentArticleId: id, unitId: null, quantity: 2, position: "1" },
        { newArticle: { articleNumber: null, name: "Skruv M8", type: "purchased", unitId: null }, quantity: 12, position: "" },
      ],
    });
    expect(addBomRowsSchema.safeParse(body).success).toBe(true);
  });

  it("counts the same new number once", () => {
    const rows = draftRows([printed(), printed({ position: "2" }), printed({ position: "3", articleNumber: null }), printed({ position: "4", article: article("8001") })], [], []);
    const summary = draftSummary(rows);
    expect(summary).toEqual({ rows: 4, newArticles: 2, problems: 0 });
    expect(submitLabel(summary)).toBe("Lägg till 4 rader och skapa 2 nya artiklar");
    expect(submitLabel({ rows: 1, newArticles: 0 })).toBe("Lägg till 1 rad");
    expect(submitLabel({ rows: 0, newArticles: 0 })).toBe("Lägg till");
    expect(statusSummary(rows, new Map()).map((item) => item.label)).toEqual(["1 finns i registret", "3 nya artiklar"]);
    expect(addedText(1, [])).toBe("1 rad lades till från ritningen.");
    expect(addedText(4, ["7001", "1042"])).toBe("4 rader lades till från ritningen. 2 nya artiklar skapades: 7001, 1042.");
    // A row the structure already has is counted there, and only there.
    expect(statusSummary(rows, existingRows(rows, [structureRow("id-8001", "4")])).map((item) => item.label)).toEqual(["1 redan i strukturen", "3 nya artiklar"]);
  });

  it("offers the active drawings first, then loose files, never a DXF or an old revision", () => {
    const file = (id: string, facts: object) => ({ id, contentType: "application/pdf", drawingRevisionId: null, revisionActive: null, createdAt: "2026-12-01T10:00:00Z", ...facts });
    const files = [
      file("loose-old", {}),
      file("loose-new", { createdAt: "2026-12-02T10:00:00Z" }),
      file("dxf", { contentType: "application/dxf" }),
      file("old-revision", { drawingRevisionId: "r1", revisionActive: false }),
      file("photo", { contentType: "image/jpeg", drawingRevisionId: "r2", revisionActive: true }),
      file("active", { drawingRevisionId: "r3", revisionActive: true }),
    ];
    expect(partsListFiles(files).map((f) => f.id)).toEqual(["active", "photo", "loose-new", "loose-old"]);
  });
});

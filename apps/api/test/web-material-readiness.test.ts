import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { materialRowReadiness, materialSummary, operationsSummary, type Readiness } from "../../web/lib/materialReadiness.js";
import type { CoverageAllocation, CoverageMaterial } from "../../web/lib/types.js";

// Materialets läge på TO-kortet (2026-12-18): the row labels and the group
// summaries read off the card's coverage with the API's materialStateOf rule.

const row = (over: Partial<{ quantityPlanned: string; quantityConsumed: string; unitFactor: string | null; unitCode: string }> = {}) => ({
  quantityPlanned: "10",
  quantityConsumed: "0",
  unitFactor: null,
  unitCode: "st",
  ...over,
});

const alloc = (over: Partial<CoverageAllocation> = {}): CoverageAllocation => ({
  kind: "stock",
  documentId: null,
  documentNumber: null,
  quantity: 10,
  readyDate: "2030-03-04",
  late: false,
  undated: false,
  daysLate: 0,
  isDraft: false,
  ...over,
});

const material = (allocations: CoverageAllocation[], over: Partial<CoverageMaterial> = {}): CoverageMaterial => ({
  rowId: "mat:1",
  kind: "mo_material",
  articleId: "a1",
  articleNumber: "1000",
  articleName: "Plåt",
  articleType: "purchased",
  needDate: "2030-03-08",
  quantity: 10,
  allocations,
  uncovered: 0,
  ...over,
});

const io = (over: Partial<CoverageAllocation> = {}) => alloc({ kind: "purchase_order", documentId: "p1", documentNumber: "IO-1", ...over });
const to = (over: Partial<CoverageAllocation> = {}) => alloc({ kind: "manufacturing_order", documentId: "m1", documentNumber: "TO-1", ...over });

describe("materialRowReadiness", () => {
  it("is Förbrukat when everything is drawn, even without coverage (the coverage no longer lists the row)", () => {
    expect(materialRowReadiness(row({ quantityConsumed: "10" }), null)).toEqual({ kind: "consumed", tone: "ok", label: "Förbrukat" });
    expect(materialRowReadiness(row({ quantityConsumed: "12" }), material([]))).toMatchObject({ kind: "consumed" });
  });

  it("is null without coverage, for a service and for a row planned at 0", () => {
    expect(materialRowReadiness(row(), null)).toBeNull();
    expect(materialRowReadiness(row(), material([alloc()], { articleType: "service", uncovered: 5 }))).toBeNull();
    expect(materialRowReadiness(row({ quantityPlanned: "0" }), null)).toBeNull();
  });

  it("is I lager when only the shelf covers it", () => {
    expect(materialRowReadiness(row(), material([alloc()]))).toEqual({ kind: "stock", tone: "ok", label: "I lager" });
  });

  it("is Kommer with the last order's day when orders cover it in time", () => {
    const m = material([alloc({ quantity: 2 }), io({ readyDate: "2030-03-05" }), to({ readyDate: "2030-03-07" })]);
    expect(materialRowReadiness(row(), m)).toEqual({ kind: "coming", tone: "wait", label: "Kommer 7 mar" });
  });

  it("is Datum saknas when an order has no date — never late", () => {
    expect(materialRowReadiness(row(), material([io({ readyDate: null, undated: true })]))).toEqual({
      kind: "undated",
      tone: "wait",
      label: "Datum saknas",
    });
    expect(materialRowReadiness(row(), material([io({ readyDate: null })]))).toMatchObject({ kind: "undated" });
  });

  it("is Sent when any allocation is late, purchase or TO alike", () => {
    expect(materialRowReadiness(row(), material([io({ late: true, daysLate: 2 })]))).toEqual({ kind: "late", tone: "late", label: "Sent" });
    expect(materialRowReadiness(row(), material([alloc(), to({ late: true })]))).toMatchObject({ kind: "late" });
    // Late wins over undated.
    expect(materialRowReadiness(row(), material([io({ readyDate: null, undated: true }), to({ late: true })]))).toMatchObject({ kind: "late" });
  });

  it("is Saknas with the uncovered quantity in the row's own unit — before late", () => {
    expect(materialRowReadiness(row({ unitCode: "m" }), material([io({ late: true })], { uncovered: 456.4 }))).toEqual({
      kind: "missing",
      tone: "bad",
      label: "Saknas 456,4 m",
    });
    // The coverage counts in the base unit; the row shows its own (factor 0.5 per base unit).
    expect(materialRowReadiness(row({ unitFactor: "0.5", unitCode: "kg" }), material([], { uncovered: 9 }))).toMatchObject({
      label: "Saknas 4,5 kg",
    });
  });

  it("follows the API's rule: missing = uncovered > 0, late = an allocation's late flag, a service is never judged", () => {
    const api = readFileSync(fileURLToPath(new URL("../src/modules/planning/service/planning.service.ts", import.meta.url)), "utf8");
    expect(api).toMatch(/if \(world\.overviews\.get\(articleId\)\?\.article\.type === "service"\) continue;/);
    expect(api).toContain("if (demand.uncovered > 0) state.materialMissing = true;");
    expect(api).toContain("if (!a.late) continue;");
  });
});

const r = (kind: Readiness["kind"], tone: Readiness["tone"]): Readiness => ({ kind, tone, label: kind });

describe("materialSummary", () => {
  it("is null when no row has a label", () => {
    expect(materialSummary([])).toBeNull();
    expect(materialSummary([null, null])).toBeNull();
  });

  it("lets the worst row decide and counts only the labelled rows", () => {
    expect(materialSummary([r("stock", "ok"), r("late", "late"), r("missing", "bad"), null])).toEqual({ tone: "bad", text: "1 av 3 saknas" });
    expect(materialSummary([r("stock", "ok"), r("late", "late"), r("coming", "wait"), r("stock", "ok")])).toEqual({
      tone: "late",
      text: "1 av 4 kommer sent",
    });
    expect(materialSummary([r("stock", "ok"), r("coming", "wait"), r("undated", "wait")])).toEqual({ tone: "wait", text: "1 av 3 finns · 2 kommer" });
  });

  it("is green when everything is there, and says förbrukat only when all of it is", () => {
    expect(materialSummary([r("stock", "ok"), r("consumed", "ok")])).toEqual({ tone: "ok", text: "Allt material finns" });
    expect(materialSummary([r("consumed", "ok"), null])).toEqual({ tone: "ok", text: "Allt material förbrukat" });
  });
});

describe("operationsSummary", () => {
  it("counts the done operations: no colour before one is done, blue while some are, green when all are", () => {
    expect(operationsSummary([])).toBeNull();
    expect(operationsSummary([{ status: "pending" }, { status: "in_progress" }])).toEqual({ tone: null, text: "0 av 2 klara" });
    expect(operationsSummary([{ status: "done" }, { status: "pending" }])).toEqual({ tone: "wait", text: "1 av 2 klara" });
    expect(operationsSummary([{ status: "done" }, { status: "done" }])).toEqual({ tone: "ok", text: "2 av 2 klara" });
  });
});

describe("the TO card", () => {
  const web = (path: string) => readFileSync(fileURLToPath(new URL(`../../web/${path}`, import.meta.url)), "utf8");
  const card = web("components/manufacturing/ManufacturingOrderDetail.tsx");

  it("frames its groups with CardSection, colours Material and Operationer and shows the shortcut row", () => {
    expect(card).toContain("<SectionNav />");
    expect(card).toMatch(/<CardSection\s+id="material"\s+title="Material"\s+tone=\{materialState\?\.tone \?\? null\}\s+summary=\{materialState\?\.text \?\? null\}/);
    expect(card).toMatch(/<CardSection\s+id="operationer"\s+title="Operationer"\s+tone=\{operationState\?\.tone \?\? null\}\s+summary=\{operationState\?\.text \?\? null\}/);
    expect(card).toContain("rowTone={(row) => readiness.get(row.id)?.tone ?? null}");
  });

  it("keeps Operationer narrow enough for the list beside it: status as the row's label, Kasserat under Antal OK", () => {
    expect(card).toContain('rowTone={(row) => (row.status === "done" ? "ok" : null)}');
    expect(card).toContain('<ToneBadge tone={row.status === "done" ? "ok" : null}>{row.status === "done" ? "Klar" : "Väntar"}</ToneBadge>');
    expect(card).toContain("{formatQuantity(row.quantityScrapped)} kasserat");
    expect(card).not.toMatch(/key: "status", label: "Status"/);
    expect(card).not.toMatch(/key: "quantityScrapped"/);
  });

  it("the page wraps the card and Avvikelser in one SectionNavProvider", () => {
    const page = web("app/tillverkning/ordrar/[id]/page.tsx");
    expect(page).toMatch(/<SectionNavProvider>[\s\S]*<ManufacturingOrderDetail[\s\S]*<DeviationsSection[^>]*framed[\s\S]*<\/SectionNavProvider>/);
  });

  it("the frames and the row edge take the status line colours; the badge is filled only for late and missing", () => {
    const css = web("components/ui/CardSection.module.css");
    for (const [tone, token] of [["ok", "running"], ["wait", "done"], ["late", "delayed"], ["bad", "stopped"]]) {
      expect(css).toContain(`.section[data-tone="${tone}"]`);
      expect(css).toContain(`var(--status-${token})`);
      const filled = tone === "late" || tone === "bad";
      expect(css.includes(`var(--status-${token}-bg)`)).toBe(filled);
      expect(css.includes(`var(--status-${token}-text)`)).toBe(filled);
      if (!filled) expect(css).toMatch(new RegExp(`\\.badge\\[data-tone="${tone}"\\]::before \\{\\s*background: var\\(--status-${token}\\);`));
    }
    const table = web("components/ui/Table.module.css");
    expect(table).toContain('.row[data-tone="bad"]');
  });
});

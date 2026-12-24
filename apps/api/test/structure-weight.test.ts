import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { articles, db, units } from "@navet/db";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import {
  structureWeightRows,
  type StructureWeightBomRow,
  type StructureWeightComponent,
} from "../src/modules/article/service/structure-weight.js";
import { missingWeightText, structureWeightResult, type StructureWeightRow } from "../../web/lib/structureWeight.js";

// Räkna ut ur strukturen (Allmänt, Vikt & mått): what each part of the
// structure weighs (the API) and the sum of the parts the user keeps (the
// web). All data made up.

const NONE: ReadonlySet<string> = new Set();

function component(articleId: string, facts: Partial<StructureWeightComponent> = {}): StructureWeightComponent {
  return {
    articleId,
    articleNumber: articleId,
    name: `Del ${articleId}`,
    isService: false,
    weight: null,
    weightPerMeter: null,
    profile: null,
    baseUnitCode: "st",
    physicalDensity: null,
    tradeDensity: null,
    ...facts,
  };
}

function bomRow(parent: string, child: string, quantity: number, unit: { code: string; factor: string } | null = null): StructureWeightBomRow {
  return {
    id: `${parent}-${child}`,
    parentArticleId: parent,
    componentArticleId: child,
    quantity,
    unitCode: unit?.code ?? null,
    unitFactor: unit?.factor ?? null,
  };
}

describe("what a part weighs", () => {
  it("takes the part's own Vikt (kg) before its form and its structure", () => {
    const rows = structureWeightRows(
      "root",
      [bomRow("root", "a", 2), bomRow("a", "b", 10)],
      [
        component("a", { weight: 1.5, profile: { shape: "sheet_part", thickness: 2, area: 30000 }, physicalDensity: 7.9 }),
        component("b", { weight: 9 }),
      ]
    );
    expect(rows).toMatchObject([{ articleId: "a", source: "own", weight: 3, children: [] }]);
  });

  it("weighs a part without Vikt (kg) by its material and form with the fysisk densitet", () => {
    // 2 mm × 30 000 mm² × 7,9 = 0,474 kg (the trade density would give 0,48).
    const [row] = structureWeightRows(
      "root",
      [bomRow("root", "a", 4)],
      [component("a", { profile: { shape: "sheet_part", thickness: 2, area: 30000 }, physicalDensity: 7.9, tradeDensity: 8 })]
    );
    expect(row).toMatchObject({ source: "form" });
    expect(row!.weight).toBeCloseTo(4 * 0.474, 10);
  });

  it("goes down in the structure of a part nobody has weighed", () => {
    const rows = structureWeightRows(
      "root",
      [bomRow("root", "a", 2), bomRow("a", "b", 3), bomRow("a", "c", 1)],
      [component("a"), component("b", { weight: 0.25 }), component("c")]
    );
    expect(rows).toMatchObject([
      {
        articleId: "a",
        source: "structure",
        weight: null,
        children: [
          { articleId: "b", source: "own", weight: 0.75 },
          { articleId: "c", source: null, weight: null },
        ],
      },
    ]);
  });

  it("reads a quantity in kg, g or t as the weight, whatever Vikt (kg) says", () => {
    const rows = structureWeightRows(
      "root",
      [
        bomRow("root", "kg", 2.4),
        bomRow("root", "gram", 250),
        // 0,1 of a plate of 24 kg, typed as 2,4 kg.
        bomRow("root", "plate", 0.1, { code: "kg", factor: "24" }),
        // Stocked in kg, typed as 2 st of 1,2 kg.
        bomRow("root", "bar", 2.4, { code: "st", factor: "0.833333" }),
      ],
      [
        component("kg", { baseUnitCode: "kg", weight: 24 }),
        component("gram", { baseUnitCode: "g" }),
        component("plate"),
        component("bar", { baseUnitCode: "kg" }),
      ]
    );
    expect(rows.map((r) => r.source)).toEqual(["quantity", "quantity", "quantity", "quantity"]);
    expect(rows.map((r) => Number(r.weight!.toFixed(6)))).toEqual([2.4, 0.25, 2.4, 2.4]);
    expect(rows[2]).toMatchObject({ quantity: 2.4, unitCode: "kg", baseQuantity: 0.1 });
    expect(rows[3]).toMatchObject({ quantity: 2, unitCode: "st" });
  });

  it("counts a stored 0 as no weight and leaves tjänster out", () => {
    const rows = structureWeightRows(
      "root",
      [bomRow("root", "zero", 1), bomRow("root", "service", 1), bomRow("root", "sub", 1), bomRow("sub", "service", 1)],
      [component("zero", { weight: 0 }), component("service", { isService: true, weight: 5 }), component("sub")]
    );
    // sub holds nothing but a tjänst: it is the one that lacks a weight.
    expect(rows).toMatchObject([
      { articleId: "zero", source: null },
      { articleId: "sub", source: null, children: [] },
    ]);
  });
});

describe("the list and its sum (web)", () => {
  const leaf = (id: string, facts: Partial<StructureWeightRow>): StructureWeightRow => ({
    bomRowId: id,
    articleId: `art-${id}`,
    articleNumber: id,
    name: `Del ${id}`,
    quantity: 1,
    unitCode: "st",
    baseQuantity: 1,
    source: "own",
    weight: null,
    children: [],
    ...facts,
  });
  const plate = leaf("plate", { quantity: 3, unitCode: "kg", baseQuantity: 3, source: "quantity", weight: 3 });
  const screw = leaf("screw", { quantity: 4, baseQuantity: 4, weight: 0.0404 });
  const nameless = leaf("nameless", { source: null });
  const bracket = leaf("bracket", { quantity: 2, baseQuantity: 2, source: "structure", children: [plate, screw, nameless] });
  const frame = leaf("frame", { weight: 10 });

  it("adds up every level per one of the article and names the parts without a weight once", () => {
    const result = structureWeightResult([frame, bracket, { ...nameless, bomRowId: "again" }], NONE);
    // 10 + 2 × (3 + 0,0404) = 16,0808 → three decimals.
    expect(result.weight).toBe(16.081);
    expect(result.missing.map((r) => r.articleNumber)).toEqual(["nameless"]);
    expect(result.lines.map((l) => [l.id, l.depth, l.quantity])).toEqual([
      ["frame", 0, 1],
      ["bracket", 0, 2],
      ["bracket/plate", 1, 6],
      ["bracket/screw", 1, 8],
      ["bracket/nameless", 1, 2],
      ["again", 0, 1],
    ]);
    expect(result.lines[2]!.weight).toBe(6);
  });

  it("leaves an unticked part out, also inside a subassembly, and warns no more about it", () => {
    const result = structureWeightResult([frame, bracket], new Set(["bracket/plate", "bracket/nameless"]));
    expect(result.weight).toBe(10.081);
    expect(result.missing).toEqual([]);
    // The unticked line keeps its figure, so the user sees what was left out.
    expect(result.lines.find((l) => l.id === "bracket/plate")).toMatchObject({ included: false, locked: false, weight: 6 });
  });

  it("an unticked subassembly takes its parts with it", () => {
    const result = structureWeightResult([frame, bracket], new Set(["bracket"]));
    expect(result.weight).toBe(10);
    expect(result.missing).toEqual([]);
    expect(result.lines.filter((l) => l.depth === 1).every((l) => !l.included && l.locked)).toBe(true);
  });

  it("warns about a subassembly whose own parts are all unticked", () => {
    const made = leaf("made", { source: "structure", children: [plate] });
    const result = structureWeightResult([frame, made], new Set(["made/plate"]));
    expect(result.weight).toBe(10);
    expect(result.missing.map((r) => r.articleNumber)).toEqual(["made"]);
    expect(result.lines.map((l) => [l.id, l.missing, l.parentNumber])).toEqual([
      ["frame", false, null],
      ["made", true, null],
      ["made/plate", false, "made"],
    ]);
    // Unticked itself it is no longer asked about.
    expect(structureWeightResult([frame, made], new Set(["made", "made/plate"])).missing).toEqual([]);
  });

  it("has no weight when nothing ticked weighs anything", () => {
    expect(structureWeightResult([nameless], NONE).weight).toBeNull();
    expect(structureWeightResult([frame], new Set(["frame"])).weight).toBeNull();
    expect(structureWeightResult([], NONE)).toEqual({ lines: [], weight: null, missing: [] });
  });

  it("counts in the warning", () => {
    expect(missingWeightText(1)).toBe("1 del saknar vikt och är inte med i summan:");
    expect(missingWeightText(3)).toBe("3 delar saknar vikt och är inte med i summan:");
  });
});

describe("GET /articles/:id/structure-weight", () => {
  const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
  const PASSWORD = "correcthorsebattery";
  const TABLES = sql`TRUNCATE bom_components, article_units, articles, materials, audit_log, user_settings, users CASCADE`;
  let app: ReturnType<typeof buildApp>;
  let cookie: string;

  beforeAll(async () => {
    app = buildApp(db);
    await app.ready();
  });
  beforeEach(async () => {
    await db.execute(TABLES);
    const email = `vikt-${crypto.randomUUID()}@example.com`;
    await authService.createUser({ email, password: PASSWORD, name: "Beredaren", role: "admin" });
    const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
    expect(res.statusCode).toBe(200);
    cookie = `session=${res.cookies.find((c) => c.name === "session")!.value}`;
  });
  afterAll(async () => {
    await app.close();
    await db.execute(TABLES);
  });

  function call(method: "GET" | "POST" | "PATCH", url: string, payload?: object) {
    return app.inject({ method, url: `/api/v1${url}`, headers: { cookie, origin: "http://localhost" }, ...(payload ? { payload } : {}) });
  }
  async function created(url: string, payload: object): Promise<{ id: string }> {
    const res = await call("POST", url, payload);
    expect(res.statusCode, res.body).toBe(201);
    return res.json() as { id: string };
  }
  async function unitId(code: string): Promise<string> {
    await db.insert(units).values({ code, name: code }).onConflictDoNothing();
    const [row] = await db.select().from(units).where(eq(units.code, code));
    return row!.id;
  }

  it("reads the whole structure in its order, without Kalkyl rows, and writes nothing", async () => {
    const [st, kg] = [await unitId("st"), await unitId("kg")];
    const article = (name: string, facts: object = {}) =>
      created("/articles", { name, type: "purchased", unitId: st, standardCost: 1, ...facts });
    const top = await article("Bänk", { type: "manufactured" });
    const bracket = await article("Konsol", { type: "manufactured" });
    const sheet = await article("Plåt", { unitId: kg });
    const screw = await article("Skruv", { weight: 0.012 });
    const washer = await article("Bricka");
    const crate = await article("Emballage", { weight: 7 });
    await created(`/articles/${top.id}/bom`, { componentArticleId: screw.id, quantity: 8 });
    await created(`/articles/${top.id}/bom`, { componentArticleId: bracket.id, quantity: 2 });
    await created(`/articles/${top.id}/bom`, { componentArticleId: crate.id, quantity: 1, costingOnly: true });
    await created(`/articles/${bracket.id}/bom`, { componentArticleId: sheet.id, quantity: 1.5 });
    await created(`/articles/${bracket.id}/bom`, { componentArticleId: washer.id, quantity: 4 });

    const res = await call("GET", `/articles/${top.id}/structure-weight`);
    expect(res.statusCode, res.body).toBe(200);
    const view = res.json() as { unitCode: string; rows: StructureWeightRow[] };
    expect(view.unitCode).toBe("st");
    expect(view.rows).toMatchObject([
      { name: "Skruv", quantity: 8, unitCode: "st", source: "own" },
      {
        name: "Konsol",
        source: "structure",
        children: [
          { name: "Plåt", quantity: 1.5, unitCode: "kg", source: "quantity", weight: 1.5 },
          { name: "Bricka", source: null, weight: null },
        ],
      },
    ]);
    const result = structureWeightResult(view.rows, NONE);
    expect(result.weight).toBe(3.096);
    expect(result.missing.map((r) => r.name)).toEqual(["Bricka"]);

    const [stored] = await db.select({ weight: articles.weight }).from(articles).where(eq(articles.id, top.id));
    expect(stored!.weight).toBeNull();

    // Konsol gets a Vikt (kg) of its own: it counts instead of its structure.
    expect((await call("PATCH", `/articles/${bracket.id}`, { weight: 1.2 })).statusCode).toBe(200);
    const again = (await call("GET", `/articles/${top.id}/structure-weight`)).json() as { rows: StructureWeightRow[] };
    expect(structureWeightResult(again.rows, NONE)).toMatchObject({ weight: 2.496, missing: [] });
  });

  it("answers with no rows without a structure, and 404 for an unknown article", async () => {
    const alone = await created("/articles", { name: "Ensam", type: "manufactured", unitId: await unitId("st"), standardCost: 1 });
    expect((await call("GET", `/articles/${alone.id}/structure-weight`)).json()).toEqual({ unitCode: "st", rows: [] });
    expect((await call("GET", `/articles/${crypto.randomUUID()}/structure-weight`)).statusCode).toBe(404);
  });
});

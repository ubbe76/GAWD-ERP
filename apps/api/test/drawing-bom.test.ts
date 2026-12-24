import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asc, eq, like, sql } from "drizzle-orm";
import { articleDrawings, articles, articleSuppliers, articleUnits, bomComponents, customerArticleNumbers, customers, db, permissionGroups, suppliers, systemSettings, units } from "@navet/db";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { createClaudeInterpreter, DRAWING_BOM_WIRE_JSON_SCHEMA, salvageDrawingBomRows } from "../src/modules/purchase/service/invoice-scan/claude-interpreter.js";
import { createFakeInvoiceInterpreter, InvoiceInterpreterError } from "./helpers/fake-invoice-interpreter.js";
import { drawingPdf, STANDARD_COLUMNS, STANDARD_ROWS } from "./helpers/drawing-pdf.js";
import { jpegImage } from "./helpers/invoice-pdf.js";

// Läs in från ritning (Beredning) through the real app: the proposal for one
// of the article's files, which article a row becomes, Tolka med AI behind
// its own mode, and the reviewed list written in one go. All data made up.

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const PASSWORD = "correcthorsebattery";
const TRUNCATE = sql`TRUNCATE customer_article_numbers, customers, article_suppliers, suppliers, bom_components, article_files, article_drawings,
  stock_transactions, articles, user_settings, users, audit_log CASCADE`;
const fake = createFakeInvoiceInterpreter();
let app: ReturnType<typeof buildApp>;
let cookie: string;

async function login(user?: { permissions: string[]; readOnly?: boolean }) {
  const email = `ritning-${crypto.randomUUID()}@example.com`;
  const group = user
    ? (await db.insert(permissionGroups).values({ code: `RIT${crypto.randomUUID().slice(0, 6)}`, name: "Ritning", permissions: user.permissions }).returning())[0]!
    : null;
  await authService.createUser({
    email,
    password: PASSWORD,
    name: "Beredaren",
    ...(group ? { role: "user" as const, permissionGroupId: group.id, readOnly: user!.readOnly ?? false } : { role: "admin" as const }),
  });
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  return `session=${res.cookies.find((c) => c.name === "session")!.value}`;
}
function call(method: "GET" | "POST" | "PATCH", url: string, payload?: unknown, as = cookie) {
  return app.inject({ method, url: `/api/v1${url}`, headers: { cookie: as, origin: "http://localhost" }, ...(payload !== undefined ? { payload: payload as object } : {}) });
}
async function upload(articleId: string, data: Buffer, contentType = "application/pdf", filename = "ritning.pdf"): Promise<string> {
  const boundary = "----ritningstest";
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`),
    data,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const res = await app.inject({
    method: "POST",
    url: `/api/v1/articles/${articleId}/files`,
    payload,
    headers: { "content-type": `multipart/form-data; boundary=${boundary}`, cookie, origin: "http://localhost" },
  });
  expect(res.statusCode).toBe(201);
  return res.json().id;
}
async function article(articleNumber: string, name = `Artikel ${articleNumber}`, type = "purchased"): Promise<string> {
  const res = await call("POST", "/articles", { articleNumber, name, type, active: true });
  expect(res.statusCode).toBe(201);
  return res.json().id;
}
const propose = (articleId: string, fileId: string, engine?: "rules" | "ai", as?: string) =>
  call("POST", `/articles/${articleId}/files/${fileId}/structure-proposal`, engine ? { engine } : {}, as);
const setSetting = (key: string, value: string) =>
  db.insert(systemSettings).values({ key, value }).onConflictDoUpdate({ target: systemSettings.key, set: { value } });
const listPdf = (rows: string[][]) => drawingPdf({ columns: STANDARD_COLUMNS, rows, upwards: true });

beforeAll(async () => {
  app = buildApp(db, { invoiceInterpreters: fake.factory });
  await app.ready();
});
const clean = async () => {
  await db.execute(TRUNCATE);
  await db.delete(systemSettings).where(like(systemSettings.key, "invoice\\_scan\\_%"));
};
beforeEach(async () => {
  await clean();
  fake.state.error = null;
  fake.state.truncated = false;
  fake.state.drawingBomRows = [];
  fake.drawingBomCalls.length = 0;
  cookie = await login();
});
afterAll(async () => {
  await app.close();
  await clean();
});

describe("the proposal", () => {
  it("links the articles whose number is the printed one and stores nothing", async () => {
    const parent = await article("7000", "Provstativ 900", "manufactured");
    const frame = await article("7001", "Benram");
    const shelf = await article("7002-b", "Hyllplan");
    const file = await upload(parent, await listPdf(STANDARD_ROWS));

    const res = await propose(parent, file);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ engine: "rules", outcome: "rows", aiAvailable: false, aiError: null });
    expect(res.json().rows).toMatchObject([
      { position: "1", articleNumber: "7001", name: "Benram svetsad", quantity: 2, unit: null, article: { id: frame, name: "Benram", units: [{ unitId: "", code: "st", factor: 1 }] }, self: false, partOf: null },
      { position: "2", articleNumber: "7002-B", quantity: 3, article: { id: shelf } },
      { position: "3", articleNumber: "7003", quantity: 4, unit: "st", article: null, suggestion: null },
      { position: "4", articleNumber: null, name: "Skruv MC6S M8x20", quantity: 12, article: null, suggestion: null },
    ]);
    expect(await db.select().from(bomComponents)).toEqual([]);
    expect(fake.drawingBomCalls).toHaveLength(0);
  });

  it("only suggests an article found another way", async () => {
    const parent = await article("7000", "Provstativ 900", "manufactured");
    const byFormat = await article("70 01", "Benram");
    const byDrawing = await article("8002", "Hyllplan");
    await db.insert(articleDrawings).values({ articleId: byDrawing, drawingNumber: "R-7002" });
    const bySupplier = await article("8003", "Ställfot");
    const [supplier] = await db.insert(suppliers).values({ supplierNumber: "L-R1", name: "Påhittad Leverantör AB" }).returning();
    await db.insert(articleSuppliers).values({ articleId: bySupplier, supplierId: supplier!.id, supplierArticleNumber: "SF-10", isPrimary: true });
    const byCustomer = await article("8004", "Bricka");
    const [customer] = await db.insert(customers).values({ customerNumber: "K-R1", name: "Påhittad Kund AB" }).returning();
    await db.insert(customerArticleNumbers).values({ articleId: byCustomer, customerId: customer!.id, customerArticleNumber: "KB-4" });
    const byName = await article("8005", "Skruv M8x20");
    // Two articles with the same name say nothing.
    await article("8006", "Mutter M8");
    await article("8007", "Mutter M8");
    const file = await upload(
      parent,
      await listPdf([
        ["1", "7001", "Ram", "1"],
        ["2", "R-7002 rev B", "Plan", "1"],
        ["3", "SF-10", "Fot", "4"],
        ["4", "KB-4", "Bricka", "4"],
        ["5", "", "skruv m8x20", "4"],
        ["6", "", "Mutter M8", "4"],
      ])
    );
    const { rows } = (await propose(parent, file)).json();
    expect(rows.map((r: { article: unknown }) => r.article)).toEqual([null, null, null, null, null, null]);
    expect(rows.map((r: { suggestion: { article: { id: string }; via: string } | null }) => r.suggestion && [r.suggestion.article.id, r.suggestion.via])).toEqual([
      [byFormat, "format"],
      [byDrawing, "drawing"],
      [bySupplier, "supplier"],
      [byCustomer, "customer"],
      [byName, "name"],
      null,
    ]);
  });

  it("marks the article itself, the parts of another row and an inactive article", async () => {
    const parent = await article("7000", "Provstativ 900", "manufactured");
    await article("7001", "Benram", "manufactured");
    const old = await article("7005", "Gammal fot");
    await db.update(articles).set({ active: false }).where(eq(articles.id, old));
    const file = await upload(
      parent,
      await listPdf([
        ["1", "7001", "Benram", "2"],
        ["1.1", "7003", "Rör", "4"],
        ["2", "7005", "Fot", "4"],
        ["3", "7000", "Provstativ", "1"],
      ])
    );
    const { rows } = (await propose(parent, file)).json();
    expect(rows).toMatchObject([
      { partOf: null, self: false },
      { partOf: "1", self: false },
      { article: { id: old, active: false } },
      { self: true, article: null, suggestion: null },
    ]);
  });

  it("says why there are no rows", async () => {
    const parent = await article("7000", "Provstativ 900", "manufactured");
    const outcome = async (file: string) => (await propose(parent, file)).json();
    expect(await outcome(await upload(parent, jpegImage(), "image/jpeg", "foto.jpg"))).toMatchObject({ outcome: "image", rows: [] });
    expect(await outcome(await upload(parent, Buffer.from("%PDF-1.7 trasig")))).toMatchObject({ outcome: "unreadable", rows: [] });
    const other = await drawingPdf({ columns: [{ heading: "Rev", width: 30 }, { heading: "Beskrivning", width: 160 }], rows: [["A", "Första utgåva"]] });
    expect(await outcome(await upload(parent, other))).toMatchObject({ outcome: "no_table", rows: [] });
    const empty = await drawingPdf({ columns: [{ heading: "", width: 30 }], rows: [], titleBlock: false });
    expect(await outcome(await upload(parent, empty))).toMatchObject({ outcome: "no_text", rows: [] });
    // A DXF is a flat pattern, never a parts list.
    const dxf = await upload(parent, Buffer.from("  0\nSECTION\n  2\nHEADER\n  0\nENDSEC\n  0\nEOF\n"), "application/octet-stream", "plat.dxf");
    expect((await propose(parent, dxf)).statusCode).toBe(400);
    expect((await propose(parent, crypto.randomUUID())).statusCode).toBe(404);
    // Another article's file is not this one's.
    const neighbour = await article("7100");
    expect((await propose(neighbour, dxf)).statusCode).toBe(404);
  });
});

describe("Tolka med AI", () => {
  const aiRow = { position: "1", articleNumber: "7001", name: "Benram", quantity: 2, unit: "pcs", lengthMm: null, material: null, confidence: "high" as const };

  it("is refused until its own mode is chosen, whatever the invoices' mode is", async () => {
    const parent = await article("7000", "Provstativ 900", "manufactured");
    const file = await upload(parent, jpegImage(), "image/jpeg", "foto.jpg");
    await setSetting("invoice_scan_ai_mode", "manual");
    await setSetting("invoice_scan_ai_api_key", "sk-test");
    const off = await propose(parent, file, "ai");
    expect(off.statusCode).toBe(409);
    expect(off.json().code).toBe("drawing-bom-ai-not-configured");
    expect((await propose(parent, file)).json().aiAvailable).toBe(false);
    expect(fake.drawingBomCalls).toHaveLength(0);

    expect((await call("PATCH", "/settings/invoice-scan", { drawingAiMode: "manual" })).json().drawingAiMode).toBe("manual");
    expect((await call("PATCH", "/settings/invoice-scan", { drawingAiMode: "fallback" })).statusCode).toBe(400);
    const frame = await article("7001", "Benram");
    fake.state.drawingBomRows = [aiRow, { ...aiRow, position: "2", articleNumber: "7009", quantity: null, unit: null, confidence: "low" }];
    // The rules never ask the AI by themselves.
    expect((await propose(parent, file)).json()).toMatchObject({ outcome: "image", aiAvailable: true });
    expect(fake.drawingBomCalls).toHaveLength(0);
    const res = (await propose(parent, file, "ai")).json();
    expect(res).toMatchObject({ engine: "ai", outcome: "rows", aiError: null });
    expect(res.rows).toMatchObject([
      { article: { id: frame }, quantity: 2, unit: "st", uncertain: false },
      { article: null, quantity: null, uncertain: true },
    ]);
    expect(fake.drawingBomCalls).toHaveLength(1);
    expect(fake.drawingBomCalls[0]!.config).toMatchObject({ apiKey: "sk-test" });
  });

  it("gives a failure as a text and never as an error", async () => {
    const parent = await article("7000", "Provstativ 900", "manufactured");
    const file = await upload(parent, await listPdf(STANDARD_ROWS));
    await setSetting("invoice_scan_drawing_ai_mode", "manual");
    await setSetting("invoice_scan_ai_api_key", "sk-test");
    expect((await propose(parent, file, "ai")).json()).toMatchObject({ outcome: "no_table", aiError: "AI-tjänsten hittade ingen stycklista på ritningen" });
    fake.state.error = new InvoiceInterpreterError("unauthorized");
    const failed = await propose(parent, file, "ai");
    expect(failed.statusCode).toBe(200);
    expect(failed.json()).toMatchObject({ rows: [], aiError: "API-nyckeln godkändes inte" });
    fake.state.error = null;
    fake.state.truncated = true;
    fake.state.drawingBomRows = [aiRow];
    expect((await propose(parent, file, "ai")).json()).toMatchObject({ outcome: "rows", aiError: expect.stringContaining("kan sakna rader") });
  });

  it("sends only the file, with the parts list's format, and keeps the whole rows of a cut-off answer", async () => {
    const wire = { rows: [1, 2, 3].map((n) => ({ position: String(n), articleNumber: `700${n}`, name: "Del", quantity: n, unit: "", lengthMm: 0, material: "", confidence: "high" })) };
    const requests: Record<string, unknown>[] = [];
    const answer = (text: string, stop: string) =>
      (async (_url: RequestInfo | URL, init?: RequestInit) => {
        requests.push(JSON.parse(String(init?.body)));
        return new Response(
          JSON.stringify({ id: "msg", type: "message", role: "assistant", model: "claude-opus-5-5", content: [{ type: "text", text }], stop_reason: stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }) as typeof fetch;
    const file = { contentType: "application/pdf" as const, data: Buffer.from("%PDF-1.7") };
    const full = await createClaudeInterpreter({ apiKey: "sk-test", model: "claude-opus-5-5" }, { fetch: answer(JSON.stringify(wire), "end_turn") }).interpretDrawingBom(file);
    expect(full.truncated).toBe(false);
    expect(full.rows[0]).toEqual({ position: "1", articleNumber: "7001", name: "Del", quantity: 1, unit: null, lengthMm: null, material: null, confidence: "high" });
    expect(requests[0]).toMatchObject({ output_config: { format: { schema: DRAWING_BOM_WIRE_JSON_SCHEMA } } });
    const content = (requests[0]!.messages as { content: { type: string; text?: string }[] }[])[0]!.content;
    expect(content.map((b) => b.type)).toEqual(["document", "text"]);
    expect(content[1]!.text).toBe("Read the parts list on the attached drawing.");

    const cut = JSON.stringify(wire).slice(0, -60);
    const short = await createClaudeInterpreter({ apiKey: "sk-test", model: "claude-opus-5-5" }, { fetch: answer(cut, "max_tokens") }).interpretDrawingBom(file);
    expect(short).toMatchObject({ truncated: true, rows: [{ position: "1" }, { position: "2" }] });
    expect(salvageDrawingBomRows('{"rows":[{"posi')).toBeNull();
    expect(JSON.stringify(DRAWING_BOM_WIRE_JSON_SCHEMA)).not.toContain('"null"');
  });
});

describe("POST /articles/:id/bom/batch", () => {
  const structure = (parent: string) =>
    db
      .select({ number: articles.articleNumber, quantity: bomComponents.quantity, position: bomComponents.position, unitFactor: bomComponents.unitFactor })
      .from(bomComponents)
      .innerJoin(articles, eq(articles.id, bomComponents.componentArticleId))
      .where(eq(bomComponents.parentArticleId, parent))
      .orderBy(asc(bomComponents.createdAt), asc(bomComponents.id));

  it("writes the rows in the list's order and creates the new articles", async () => {
    const parent = await article("7000", "Provstativ 900", "manufactured");
    const frame = await article("7001", "Benram");
    const tube = await article("7010", "Rör");
    const [kg] = await db.insert(units).values({ code: `kg-${crypto.randomUUID().slice(0, 6)}`, name: "Kilo" }).returning();
    await db.insert(articleUnits).values({ articleId: tube, unitId: kg!.id, quantityPerBase: "4" });
    const res = await call("POST", `/articles/${parent}/bom/batch`, {
      rows: [
        { newArticle: { articleNumber: "7020", name: "Fot", type: "manufactured" }, quantity: 4, position: "1" },
        { componentArticleId: tube, quantity: 10, unitId: kg!.id, position: "2" },
        { componentArticleId: frame, quantity: 2, position: "3" },
        // The same new number on two positions is one article.
        { newArticle: { articleNumber: "7020", name: "Fot", type: "manufactured" }, quantity: 1, position: "4" },
        { newArticle: { articleNumber: null, name: "Skruv M8", type: "purchased", unitId: kg!.id }, quantity: 12, position: "" },
      ],
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ added: 5, created: [{ articleNumber: "7020" }, { articleNumber: expect.stringMatching(/^\d+$/) }] });
    const rows = await structure(parent);
    const screw = res.json().created[1].articleNumber;
    expect(rows.map((r) => [r.number, Number(r.quantity), r.position])).toEqual([
      ["7020", 4, "1"],
      ["7010", 2.5, "2"],
      ["7001", 2, "3"],
      ["7020", 1, "4"],
      [screw, 12, null],
    ]);
    const created = (await call("GET", `/articles/${res.json().created[0].id}`)).json();
    expect(created).toMatchObject({ name: "Fot", type: "manufactured", unit: "st", active: true });
    expect(created.defaultLocationId).toBeTruthy();
    expect((await call("GET", `/articles/${res.json().created[1].id}`)).json().unit).toBe(kg!.code);
  });

  it("does not take a number from the series that is written on another row", async () => {
    const parent = await article("7000", "Provstativ 900", "manufactured");
    const next = (await call("GET", "/article-number-series")).json().find((s: { key: string }) => s.key === "article").nextArticleNumber as string;
    const res = await call("POST", `/articles/${parent}/bom/batch`, {
      rows: [
        { newArticle: { articleNumber: null, name: "Skruv", type: "purchased" }, quantity: 1 },
        { newArticle: { articleNumber: next, name: "Mutter", type: "purchased" }, quantity: 1 },
      ],
    });
    expect(res.statusCode).toBe(201);
    const [screw, nut] = res.json().created as { articleNumber: string }[];
    expect(nut!.articleNumber).toBe(next);
    expect(Number(screw!.articleNumber)).toBeGreaterThan(Number(next));
  });

  it("writes nothing when a row is refused, and says which", async () => {
    const parent = await article("7000", "Provstativ 900", "manufactured");
    const inner = await article("7001", "Benram", "manufactured");
    const top = await article("7900", "Paket", "manufactured");
    await db.insert(bomComponents).values({ parentArticleId: top, componentArticleId: parent, quantity: "1" });
    const fresh = { newArticle: { articleNumber: "7030", name: "Ny", type: "purchased" }, quantity: 1 };
    const before = (await db.select().from(articles)).length;
    const batch = (rows: unknown[]) => call("POST", `/articles/${parent}/bom/batch`, { rows });

    const cycle = await batch([fresh, { componentArticleId: inner, quantity: 1 }, { componentArticleId: top, quantity: 1 }]);
    expect(cycle.statusCode).toBe(409);
    expect(cycle.json()).toMatchObject({ code: "bom-cycle", articleNumber: "7900" });
    const self = await batch([fresh, { componentArticleId: parent, quantity: 1 }]);
    expect(self.json()).toMatchObject({ code: "bom-cycle", articleNumber: "7000" });
    const taken = await batch([fresh, { newArticle: { articleNumber: "7001", name: "Benram", type: "purchased" }, quantity: 1 }]);
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toMatchObject({ code: "duplicate-article-number", articleNumber: "7001" });
    expect((await batch([fresh, { componentArticleId: crypto.randomUUID(), quantity: 1 }])).statusCode).toBe(404);
    expect((await batch([fresh, { componentArticleId: inner, quantity: 1, unitId: crypto.randomUUID() }])).statusCode).toBe(400);
    expect((await batch([fresh, { ...fresh, newArticle: { ...fresh.newArticle, articleNumber: "7031", unitId: crypto.randomUUID() } }])).statusCode).toBe(400);
    expect((await call("POST", `/articles/${crypto.randomUUID()}/bom/batch`, { rows: [fresh] })).statusCode).toBe(404);

    // Malformed rows never reach the service.
    for (const row of [{ quantity: 1 }, { ...fresh, componentArticleId: inner }, { ...fresh, quantity: "" }, { ...fresh, quantity: 0 }, { ...fresh, unitId: crypto.randomUUID() }]) {
      expect((await batch([row])).statusCode).toBe(400);
    }
    expect((await batch([])).statusCode).toBe(400);
    expect(await structure(parent)).toEqual([]);
    expect(await db.select().from(articles)).toHaveLength(before);
  });

  it("needs Artiklar, and is closed to a read-only account", async () => {
    const parent = await article("7000", "Provstativ 900", "manufactured");
    const inner = await article("7001");
    const file = await upload(parent, await listPdf(STANDARD_ROWS));
    const rows = { rows: [{ componentArticleId: inner, quantity: 1 }] };
    const inkop = await login({ permissions: ["inkop"] });
    expect((await call("POST", `/articles/${parent}/bom/batch`, rows, inkop)).statusCode).toBe(403);
    expect((await propose(parent, file, "rules", inkop)).statusCode).toBe(403);
    const reader = await login({ permissions: ["artiklar"], readOnly: true });
    for (const res of [await propose(parent, file, "rules", reader), await call("POST", `/articles/${parent}/bom/batch`, rows, reader)]) {
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe("read-only-account");
    }
    const artiklar = await login({ permissions: ["artiklar"] });
    expect((await propose(parent, file, "rules", artiklar)).statusCode).toBe(200);
    expect((await call("POST", `/articles/${parent}/bom/batch`, rows, artiklar)).statusCode).toBe(201);
    expect(await structure(parent)).toHaveLength(1);
  });
});

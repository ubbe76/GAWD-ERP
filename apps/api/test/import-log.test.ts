import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, importLog, permissionGroups } from "@navet/db";
import { IMPORT_ERROR_COLUMN, IMPORT_LOG_CHANGES_MONTHS, importEntitySchema, importErrorFileSchema } from "@navet/shared";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { createImportRepository } from "../src/modules/import/repository/import.repository.js";
import { createImportService } from "../src/modules/import/service/import.service.js";
import { buildImportErrorFile, importErrorFileName, stripImportErrorColumn } from "../src/modules/import/service/error-file.js";
import { createImportLogService, importChangeRows, importLogPurgeLimit } from "../src/modules/import/service/import-log.service.js";
import { parseImportFile } from "../src/modules/import/service/parse-file.js";
import { IMPORT_FIELD_HELP } from "../src/modules/import/service/field-help.js";
import { multipartFile } from "./helpers/banking.js";
import { parsed } from "./helpers/parsed.js";

// Importloggen over HTTP (GET /imports/log, /:id, /:id/changes), the
// retention of the lists of changes, and the error file (POST
// /imports/error-file) with its way back through parse and detect.

const PASSWORD = "correcthorsebattery";
const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const logService = createImportLogService(db);

const TRUNCATE = sql`TRUNCATE import_log, audit_log, customer_contacts, customers, suppliers, articles, user_settings, users CASCADE`;

let app: ReturnType<typeof buildApp>;

beforeAll(async () => {
  app = buildApp(db);
  await app.ready();
});

beforeEach(async () => {
  await db.execute(TRUNCATE);
  await db.delete(permissionGroups).where(sql`${permissionGroups.code} LIKE 'ZXLOG%'`);
});

afterAll(async () => {
  await app.close();
  await db.execute(TRUNCATE);
  await db.delete(permissionGroups).where(sql`${permissionGroups.code} LIKE 'ZXLOG%'`);
});

async function session(role: "admin" | "user", extra: Record<string, unknown> = {}) {
  const email = `log-${crypto.randomUUID()}@example.com`;
  const user = await authService.createUser({ email, password: PASSWORD, name: "Importör Exempel", role, ...extra } as never);
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  return { user, cookie: `session=${res.cookies.find((c) => c.name === "session")!.value}` };
}

const file = (fields: string[], rows: string[][], extra: Record<string, unknown> = {}) => ({
  mapping: Object.fromEntries(fields.map((f) => [f, f])),
  rows,
  ...extra,
});

describe("the import routes' new names", () => {
  it("never meet an import entity", () => {
    // /imports/log, /imports/export and /imports/error-file are static
    // segments beside /imports/:entity/…
    for (const name of ["log", "export", "template", "error-file", "detect", "batch-preview"]) {
      expect(importEntitySchema.options).not.toContain(name);
    }
  });
});

describe("POST /imports/:entity/commit and the log", () => {
  it("answers with the changes and the log row's id; the batch preview says the same without writing", async () => {
    const { cookie, user } = await session("admin");
    const post = (url: string, payload: unknown) => app.inject({ method: "POST", url: `/api/v1/imports/${url}`, headers: { cookie }, payload: payload as never });
    const input = file(["customerNumber", "name"], [["5001", "Verkstadskunden"], ["5002", "Båtbyggarna"]]);

    const preview = await post("batch-preview", { files: [{ entity: "customers", ...input, fileName: "kunder.csv" }] });
    expect(preview.statusCode).toBe(200);
    const previewed = preview.json().files[0];
    expect(previewed).toMatchObject({ status: "previewed", changeSummary: { created: 2, changed: 0, removed: 0, unchanged: 0 } });
    expect(await db.select().from(importLog)).toEqual([]);

    const commit = await post("customers/commit", { ...input, fileName: "kunder.csv" });
    expect(commit.statusCode).toBe(200);
    const body = commit.json();
    // The fields the wizard has always read are all there.
    expect(body).toMatchObject({ created: 2, updated: 0, skipped: 0, skippedRows: [], registersCreated: expect.any(Object) });
    expect(body.changes).toEqual(previewed.changes);
    expect(body.changeSummary).toEqual(previewed.changeSummary);
    const [row] = await db.select().from(importLog);
    expect(row).toMatchObject({ id: body.logId, createdBy: user.id, fileName: "kunder.csv", entity: "customers" });

    // A file name over 255 characters is refused; nothing more is logged.
    expect((await post("customers/commit", { ...input, fileName: "x".repeat(256) })).statusCode).toBe(400);
    expect((await db.select().from(importLog)).length).toBe(1);
  });

  it("a file with row errors is a 400 with the whole preview, and no log row", async () => {
    const { cookie } = await session("admin");
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/imports/customerContacts/commit",
      headers: { cookie },
      payload: file(["customerNumber", "name"], [["4711", "Kim Exempel"]]),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: "import-validation", summary: { error: 1 }, rows: [{ rowNumber: 2 }] });
    expect(res.json().rows[0].errors.length).toBe(1);
    expect(await db.select().from(importLog)).toEqual([]);
  });
});

describe("GET /imports/log", () => {
  async function seedLog(cookie: string) {
    const commit = (entity: string, payload: unknown) =>
      app.inject({ method: "POST", url: `/api/v1/imports/${entity}/commit`, headers: { cookie }, payload: payload as never });
    const a = await commit("customers", file(["customerNumber", "name"], [["5001", "Verkstadskunden"]], { fileName: "Kunder mars.xlsx" }));
    const b = await commit("suppliers", file(["supplierNumber", "name"], [["9001", "Stålgrossisten"]], { fileName: "leverantörer.csv" }));
    const c = await commit("customers", file(["customerNumber", "name"], [["5001", "Verkstadskunden AB"], ["5002", "Båtbyggarna"]], { fileName: "kunder april.xlsx" }));
    for (const res of [a, b, c]) expect(res.statusCode).toBe(200);
    // Distinct times, oldest first, so the order below is the log's own.
    const ids = [a, b, c].map((res) => res.json().logId as string);
    for (const [index, id] of ids.entries()) {
      await db.update(importLog).set({ createdAt: new Date(Date.UTC(2026, 10, 1 + index, 12)) }).where(eq(importLog.id, id));
    }
    return ids;
  }

  it("lists the files newest first, with search on the file name, the entity filter and paging", async () => {
    const { cookie, user } = await session("admin");
    const [first, second, third] = await seedLog(cookie);
    const get = (query = "") => app.inject({ method: "GET", url: `/api/v1/imports/log${query}`, headers: { cookie } });

    const all = (await get()).json();
    expect(all.total).toBe(3);
    expect(all.rows.map((r: { id: string }) => r.id)).toEqual([third, second, first]);
    expect(all.rows[0]).toEqual({
      id: third,
      createdAt: "2026-11-03T12:00:00.000Z",
      createdBy: user.id,
      createdByName: "Importör Exempel",
      entity: "customers",
      fileName: "kunder april.xlsx",
      rowCount: 2,
      createdCount: 1,
      changedCount: 1,
      removedCount: 0,
      unchangedCount: 0,
      skippedCount: 0,
      options: {},
      hasChanges: true,
    });
    // The list never carries the changes themselves.
    expect(all.rows[0]).not.toHaveProperty("changes");

    expect((await get("?search=KUNDER")).json().rows.map((r: { id: string }) => r.id)).toEqual([third, first]);
    expect((await get("?entity=suppliers")).json()).toMatchObject({ total: 1, rows: [{ id: second }] });
    expect((await get("?limit=1&offset=1")).json()).toMatchObject({ total: 3, rows: [{ id: second }] });
    expect((await get("?entity=orders")).statusCode).toBe(400);
  });

  it("opens one file with its changes, and serves them as CSV and Excel", async () => {
    const { cookie } = await session("admin");
    const [, , third] = await seedLog(cookie);
    const get = (path: string) => app.inject({ method: "GET", url: `/api/v1/imports/log/${path}`, headers: { cookie } });

    const one = (await get(third!)).json();
    expect(one).toMatchObject({ id: third, fileName: "kunder april.xlsx", createdByName: "Importör Exempel", hasChanges: true });
    expect(one.changes.map((c: { kind: string; key: string[] }) => [c.kind, c.key])).toEqual([
      ["changed", ["5001"]],
      ["created", ["5002"]],
    ]);

    const csv = await get(`${third}/changes?format=csv`);
    expect(csv.statusCode).toBe(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.headers["content-disposition"]).toContain("import-andringar-2026-11-03.csv");
    const table = await parseImportFile(csv.rawPayload);
    expect(table.headers).toEqual(["Ändring", "Post", "Fält", "Före", "Efter"]);
    expect(table.rows[0]).toEqual(["Ändrad", "5001", "Namn", "Verkstadskunden", "Verkstadskunden AB"]);
    expect(table.rows.filter((row) => row[0] === "Ny").map((row) => [row[1], row[2], row[4]])).toContainEqual(["5002", "Namn", "Båtbyggarna"]);

    // Excel is the default.
    const xlsx = await get(`${third}/changes`);
    expect(xlsx.headers["content-type"]).toContain("spreadsheetml");
    expect((await parseImportFile(xlsx.rawPayload)).rows).toEqual(table.rows);

    expect((await get("11111111-1111-4111-8111-111111111111")).statusCode).toBe(404);
    expect((await get("11111111-1111-4111-8111-111111111111/changes")).json()).toMatchObject({ code: "import-log-not-found" });
    expect((await get("inte-ett-id")).statusCode).toBe(400);
    expect((await get(`${third}/changes?format=pdf`)).statusCode).toBe(400);
  });

  it("is admin only, like the import", async () => {
    const admin = await session("admin");
    const [id] = await seedLog(admin.cookie);
    const [group] = await db
      .insert(permissionGroups)
      .values({ code: `ZXLOG${crypto.randomUUID().slice(0, 6)}`, name: `Logg ${crypto.randomUUID().slice(0, 6)}`, permissions: ["artiklar", "inkop", "forsaljning"] })
      .returning();
    const office = await session("user", { permissionGroupId: group!.id });
    for (const path of ["log", `log/${id}`, `log/${id}/changes`]) {
      expect((await app.inject({ method: "GET", url: `/api/v1/imports/${path}` })).statusCode, path).toBe(401);
      expect((await app.inject({ method: "GET", url: `/api/v1/imports/${path}`, headers: { cookie: office.cookie } })).statusCode, path).toBe(403);
    }
    const errorFile = { headers: ["Kundnummer"], rows: [["5001"]], errors: [] };
    expect((await app.inject({ method: "POST", url: "/api/v1/imports/error-file", payload: errorFile })).statusCode).toBe(401);
    expect(
      (await app.inject({ method: "POST", url: "/api/v1/imports/error-file", headers: { cookie: office.cookie }, payload: errorFile })).statusCode
    ).toBe(403);
  });
});

describe("gallringen av ändringslistan", () => {
  it("removes the lists older than twelve months and keeps the rows with their counts", async () => {
    const { cookie } = await session("admin");
    const commit = (name: string, number: string) =>
      app.inject({
        method: "POST",
        url: "/api/v1/imports/customers/commit",
        headers: { cookie },
        payload: file(["customerNumber", "name"], [[number, "Kund"]], { fileName: name }),
      });
    const old = (await commit("gammal.csv", "5001")).json().logId as string;
    const edge = (await commit("precis innanför.csv", "5002")).json().logId as string;
    const fresh = (await commit("ny.csv", "5003")).json().logId as string;
    const now = new Date("2026-12-22T10:00:00Z");
    await db.update(importLog).set({ createdAt: new Date("2025-12-22T09:59:59Z") }).where(eq(importLog.id, old));
    await db.update(importLog).set({ createdAt: new Date("2025-12-22T10:00:01Z") }).where(eq(importLog.id, edge));

    expect(IMPORT_LOG_CHANGES_MONTHS).toBe(12);
    expect(importLogPurgeLimit(now).toISOString()).toBe("2025-12-22T10:00:00.000Z");
    expect(await logService.purgeOldChanges(now)).toBe(1);
    // Running it again finds nothing more.
    expect(await logService.purgeOldChanges(now)).toBe(0);

    const rows = new Map((await db.select().from(importLog)).map((row) => [row.id, row]));
    expect(rows.get(old)).toMatchObject({ changes: null, createdCount: 1, rowCount: 1, fileName: "gammal.csv" });
    expect(rows.get(edge)!.changes).not.toBeNull();
    expect(rows.get(fresh)!.changes).not.toBeNull();

    const get = (path: string) => app.inject({ method: "GET", url: `/api/v1/imports/log/${path}`, headers: { cookie } });
    expect((await get(old)).json()).toMatchObject({ hasChanges: false, changes: null, createdCount: 1 });
    const gone = await get(`${old}/changes?format=csv`);
    expect(gone.statusCode).toBe(410);
    expect(gone.json()).toMatchObject({ code: "import-log-changes-purged" });
    const list = (await app.inject({ method: "GET", url: "/api/v1/imports/log", headers: { cookie } })).json().rows as { id: string; hasChanges: boolean }[];
    expect(list.find((row) => row.id === old)!.hasChanges).toBe(false);
    expect(list.find((row) => row.id === fresh)!.hasChanges).toBe(true);
  });

  it("is a job of the server process, wired on the app", () => {
    expect(typeof app.importLog.purgeOldChanges).toBe("function");
  });
});

describe("importChangeRows", () => {
  it("writes one row per field, the key joined", () => {
    expect(
      importChangeRows([
        { kind: "changed", key: ["T-100", "20"], fields: [{ field: "setupTime", label: "Ställtid", before: "0", after: "5" }] },
        { kind: "removed", key: ["K-200", "Huvudlager", "A1", "", ""], fields: [{ field: "quantity", label: "Antal", before: "3", after: null }] },
      ])
    ).toEqual([
      { kind: "Ändrad", key: "T-100 · 20", label: "Ställtid", before: "0", after: "5" },
      { kind: "Borttagen", key: "K-200 · Huvudlager · A1", label: "Antal", before: "3", after: null },
    ]);
  });
});

describe("felfilen", () => {
  const HEADERS = ["Artikelnummer", "Benämning", "Standardpris"];
  const ROWS = [
    ["00123", "Fläns", "12,50"],
    ["-100", "Bricka", "abc"],
    ["A-3", "", "7"],
  ];
  const input = (extra: Record<string, unknown> = {}) =>
    parsed(importErrorFileSchema, {
      fileName: "artiklar mars.csv",
      headers: HEADERS,
      rows: ROWS,
      errors: [
        { rowNumber: 3, messages: ["Standardpris är inte ett tal"] },
        { rowNumber: 4, messages: ["Benämning saknas", " Okänd enhet "] },
      ],
      ...extra,
    });

  it("is the file's own columns with Fel i gawd first, every row in file order", async () => {
    const built = buildImportErrorFile(input());
    expect(built.filename).toBe("artiklar mars-fel.xlsx");
    // Read without the import's own stripping: the raw workbook.
    const raw = await parseImportFile(built.content);
    expect(raw.format).toBe("xlsx");
    expect(raw.sheetName).toBe("Import");
    expect(raw.headers).toEqual([IMPORT_ERROR_COLUMN, ...HEADERS]);
    expect(IMPORT_ERROR_COLUMN).toBe("Fel i gawd");
    expect(raw.rows).toEqual([
      ["", "00123", "Fläns", "12,50"],
      ["Standardpris är inte ett tal", "-100", "Bricka", "abc"],
      ["Benämning saknas; Okänd enhet", "A-3", "", "7"],
    ]);
  });

  it("names the file after the one it came from", () => {
    expect(importErrorFileName("Kunder.2026.xlsx")).toBe("Kunder.2026-fel.xlsx");
    expect(importErrorFileName("mapp/fil.csv")).toBe("mapp-fil-fel.xlsx");
    expect(importErrorFileName(undefined)).toBe("importfel.xlsx");
    expect(importErrorFileName("  ")).toBe("importfel.xlsx");
  });

  it("drops the column again wherever it stands, and leaves any other file alone", () => {
    const file = { headers: ["Kundnummer", "fel i GAWD", "Namn"], rows: [["5001", "Namn saknas", ""], ["5002"]], format: "csv" };
    expect(stripImportErrorColumn(file)).toEqual({ headers: ["Kundnummer", "Namn"], rows: [["5001", ""], ["5002"]], format: "csv" });
    const plain = { headers: ["Kundnummer", "Fel"], rows: [["5001", "x"]] };
    expect(stripImportErrorColumn(plain)).toBe(plain);
    // Downloaded twice: still one column.
    const twice = buildImportErrorFile(input({ headers: [IMPORT_ERROR_COLUMN, ...HEADERS], rows: ROWS.map((row) => ["gammalt fel", ...row]) }));
    return parseImportFile(twice.content).then((raw) => {
      expect(raw.headers).toEqual([IMPORT_ERROR_COLUMN, ...HEADERS]);
      expect(raw.rows[1]).toEqual(["Standardpris är inte ett tal", "-100", "Bricka", "abc"]);
    });
  });

  it("goes straight back in: parse and detect read the file without the column", async () => {
    const imports = createImportService(createImportRepository(db));
    const headers = IMPORT_FIELD_HELP.customers.map((f) => f.header).slice(0, 3);
    const built = buildImportErrorFile(
      parsed(importErrorFileSchema, {
        headers,
        rows: [["5001", "Verkstadskunden", "556000-0000"], ["5002", "", ""]],
        errors: [{ rowNumber: 3, messages: ["Namn saknas"] }],
      })
    );
    const parsedFile = await imports.parse("customers", built.content);
    expect(parsedFile.headers).toEqual(headers);
    expect(parsedFile.rows).toEqual([["5001", "Verkstadskunden", "556000-0000"], ["5002", "", ""]]);
    expect(Object.keys(parsedFile.suggestedMapping)).toEqual(headers);
    expect(parsedFile.meta.rowCount).toBe(2);

    const upload = await imports.detect(built.content, "kunder-fel.xlsx");
    expect(upload.files.map((part) => part.name)).toEqual(["kunder-fel.xlsx"]);
    const detected = upload.files[0]!;
    expect(detected.detectedEntity).toBe("customers");
    expect(detected.headers).toEqual(headers);
    expect(detected.suggestedMapping).toEqual(parsedFile.suggestedMapping);
  });

  it("POST /imports/error-file answers with the workbook, and the upload of it is the file again", async () => {
    const { cookie } = await session("admin");
    const res = await app.inject({ method: "POST", url: "/api/v1/imports/error-file", headers: { cookie }, payload: input() });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("spreadsheetml");
    expect(res.headers["content-disposition"]).toContain("artiklar mars-fel.xlsx");

    const upload = multipartFile("artiklar mars-fel.xlsx", res.rawPayload);
    const detect = await app.inject({ method: "POST", url: "/api/v1/imports/detect", headers: { cookie, ...upload.headers }, payload: upload.payload });
    expect(detect.statusCode).toBe(200);
    expect(detect.json()).toMatchObject({ files: [{ name: "artiklar mars-fel.xlsx", detectedEntity: "articles", headers: HEADERS, rows: ROWS }], ignored: [] });
    const parse = await app.inject({ method: "POST", url: "/api/v1/imports/articles/parse", headers: { cookie, ...upload.headers }, payload: upload.payload });
    expect(parse.json()).toMatchObject({ headers: HEADERS, rows: ROWS });

    // Nothing is written by it.
    expect(await db.select().from(importLog)).toEqual([]);
    // Bad input: no columns, a row number that is the heading row.
    const post = (payload: unknown) => app.inject({ method: "POST", url: "/api/v1/imports/error-file", headers: { cookie }, payload: payload as never });
    expect((await post({ headers: [], rows: [], errors: [] })).statusCode).toBe(400);
    expect((await post({ headers: ["A"], rows: [["1"]], errors: [{ rowNumber: 1, messages: ["x"] }] })).statusCode).toBe(400);
  });
});

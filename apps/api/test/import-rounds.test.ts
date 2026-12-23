import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { articles, auditLog, bomComponents, db, importLog } from "@navet/db";
import { IMPORT_MAX_ROWS, importBatchPreviewSchema, importCommitSchema, importErrorFileSchema, importRunSchema } from "@navet/shared";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { createImportRepository } from "../src/modules/import/repository/import.repository.js";
import { createImportRunners } from "../src/modules/import/repository/import-run.js";
import { buildImportErrorFile } from "../src/modules/import/service/error-file.js";
import { mergeDiffs, splitImportInput } from "../src/modules/import/service/import-rounds.js";
import {
  REVIEW_LISTED_ROWS,
  createImportRuns,
  listedReviewRows,
  reviewRowsOf,
  type ImportRunView,
} from "../src/modules/import/service/import-runs.js";
import {
  ImportInterruptedError,
  ImportValidationError,
  createImportService,
  type ImportCommitted,
  type ImportRowResult,
} from "../src/modules/import/service/import.service.js";
import { parsed } from "./helpers/parsed.js";

// A file of more rows than one round takes: split so that rows about the same
// record stay together, reviewed as one, saved part by part — and the runs
// in the background that the page follows (/imports/runs).

const TRUNCATE = sql`TRUNCATE import_log, audit_log, bom_components, articles, user_settings, users CASCADE`;
const ROUND = 4;
const repo = createImportRepository(db);
const small = createImportService(repo, { ...createImportRunners(db), roundRows: ROUND });
const whole = createImportService(repo, createImportRunners(db));

beforeEach(async () => {
  await db.execute(TRUNCATE);
});
afterAll(async () => {
  await db.execute(TRUNCATE);
});

const input = (fields: string[], rows: string[][], extra: Record<string, unknown> = {}) =>
  parsed(importCommitSchema, { mapping: Object.fromEntries(fields.map((f) => [f, f])), rows, ...extra });
const previewFiles = (...files: z.input<typeof importBatchPreviewSchema>["files"]) => parsed(importBatchPreviewSchema, { files }).files;

const ARTICLES = ["articleNumber", "name", "type"];
const articleRows = (from: number, to: number, name = "Provdetalj") =>
  Array.from({ length: to - from + 1 }, (_, i) => [`ZR-${String(from + i).padStart(3, "0")}`, `${name} ${from + i}`, "Tillverkad"]);

describe("splitImportInput", () => {
  const rowsOf = (parts: { rows: string[][] }[]) => parts.map((part) => part.rows.map((row) => row.join("/")));

  it("leaves a file that fits one round as it is", () => {
    const file = input(ARTICLES, articleRows(1, 4));
    expect(splitImportInput("articles", file, 4)).toEqual([file]);
    expect(splitImportInput("articles", file, 4)[0]).toBe(file);
  });

  it("keeps one article's rows together, wherever they stand, in the file's order and with the file's row numbers", () => {
    const file = input(["articleNumber", "componentNumber", "quantity"], [
      ["A", "K1", "1"],
      ["B", "K1", "1"],
      ["C", "K1", "1"],
      ["A", "K2", "1"],
      ["b ", "K2", "1"],
      ["D", "K1", "1"],
    ]);
    const parts = splitImportInput("bom", file, 4);
    expect(rowsOf(parts)).toEqual([
      ["A/K1/1", "B/K1/1", "A/K2/1", "b /K2/1"],
      ["C/K1/1", "D/K1/1"],
    ]);
    expect(parts.map((part) => part.rowNumbers)).toEqual([
      [2, 3, 5, 6],
      [4, 7],
    ]);
  });

  it("does not split a record of more rows than a round takes", () => {
    const file = input(["articleNumber", "componentNumber"], [["A", "1"], ["B", "1"], ["B", "2"], ["B", "3"], ["C", "1"]]);
    expect(splitImportInput("bom", file, 2).map((part) => part.rows.length)).toEqual([1, 3, 1]);
  });

  it("takes rows without a key one by one", () => {
    const file = input(ARTICLES, Array.from({ length: 5 }, () => ["", "Utan nummer", ""]));
    expect(splitImportInput("articles", file, 2).map((part) => part.rows.length)).toEqual([2, 2, 1]);
  });

  it("groups a customer price by the pair, not by the customer alone", () => {
    const file = input(["customerNumber", "articleNumber", "price"], [["1", "A", "5"], ["1", "B", "5"], ["1", "A", "4"], ["1", "C", "5"]]);
    expect(rowsOf(splitImportInput("customerPrices", file, 2))).toEqual([["1/A/5", "1/A/4"], ["1/B/5", "1/C/5"]]);
  });
});

describe("the lists of several parts as one", () => {
  it("puts the changed records first, caps the list and adds up the counts", () => {
    const change = (kind: "created" | "changed" | "removed", key: string) => ({ kind, key: [key], fields: [] });
    const merged = mergeDiffs(
      [
        { changes: [change("changed", "1"), change("created", "2")], changeSummary: { created: 1, changed: 1, removed: 0, unchanged: 3 } },
        { changes: [change("changed", "3"), change("removed", "4")], changeSummary: { created: 0, changed: 1, removed: 1, unchanged: 2 } },
      ],
      3
    );
    expect(merged.changes.map((c) => c.key[0])).toEqual(["1", "3", "4"]);
    expect(merged.changeSummary).toEqual({ created: 1, changed: 2, removed: 1, unchanged: 5 });
  });
});

describe("a big file's review", () => {
  it("says what the review of the whole file at once says", async () => {
    await whole.commit("articles", input(ARTICLES, articleRows(1, 6)));
    const files = () =>
      previewFiles(
        { entity: "articles", ...input(ARTICLES, [...articleRows(5, 11), ...articleRows(1, 2, "Nytt namn")]) },
        // Refers to articles of the file before it, in all its parts.
        {
          entity: "bom",
          ...input(["articleNumber", "componentNumber", "quantity"], [["ZR-001", "ZR-008", "1"], ["ZR-002", "ZR-009", "1"], ["ZR-003", "ZR-010", "1"], ["ZR-001", "ZR-011", "2"], ["ZR-004", "ZR-011", "2"], ["ZR-005", "ZR-011", "2"]]),
        }
      );
    const inRounds = await small.previewBatch(files());
    expect(inRounds).toEqual(await whole.previewBatch(files()));
    expect(inRounds.files.map((file) => (file.status === "previewed" ? file.changeSummary : file))).toEqual([
      { created: 5, changed: 2, removed: 0, unchanged: 2 },
      { created: 6, changed: 0, removed: 0, unchanged: 0 },
    ]);
    // Nothing is kept.
    expect(await db.$count(articles)).toBe(6);
  });

  it("shows every row that is wrong, in all the parts, by the file's row numbers — and saves nothing", async () => {
    const rows = articleRows(1, 12);
    rows[1]![2] = "Okänd typ";
    rows[10]![2] = "Okänd typ";
    const { files } = await small.previewBatch(previewFiles({ entity: "articles", ...input(ARTICLES, rows) }, { entity: "articles", ...input(ARTICLES, articleRows(20, 21)) }));
    const [first, second] = files;
    expect(first).toMatchObject({ status: "failed", error: "Filen har fel på 2 rader — rätta filen eller ta bort den", summary: { create: 10, error: 2 } });
    expect(first!.status === "failed" && first!.rows!.filter((row) => row.errors.length > 0).map((row) => row.rowNumber)).toEqual([3, 12]);
    expect(first!.status === "failed" && first!.rows!.map((row) => row.rowNumber)).toEqual(rows.map((_, index) => index + 2));
    expect(second).toEqual({ status: "blocked" });
    expect(await db.$count(articles)).toBe(0);
  });

  it("names the file's rows in the text of an error too", async () => {
    const rows = Array.from({ length: 9 }, (_, i) => [`ZR${i}`, `Provenhet ${i}`]);
    rows.push([...rows[6]!]);
    const { files } = await small.previewBatch(previewFiles({ entity: "units", ...input(["code", "name"], rows) }));
    const wrong = (files[0] as { rows: ImportRowResult[] }).rows.filter((row) => row.errors.length > 0);
    expect(wrong.map((row) => row.rowNumber)).toContain(11);
    expect(wrong.flatMap((row) => row.errors).join(" ")).toMatch(/rad 8/);
  });
});

describe("a big file's import", () => {
  it("saves everything, with one row in the log and an event per part", async () => {
    const seen: number[] = [];
    const result = await small.commit("articles", input(ARTICLES, articleRows(1, 10), { fileName: "stor.csv" }), {}, {
      onProgress: ({ rowsDone }) => seen.push(rowsDone),
    });
    expect(seen).toEqual([0, 4, 8, 10]);
    expect(result).toMatchObject({ created: 10, updated: 0, skipped: 0, changeSummary: { created: 10, changed: 0, removed: 0, unchanged: 0 } });
    expect(result.changes).toHaveLength(10);
    expect(await db.$count(articles)).toBe(10);

    const log = await db.select().from(importLog);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ id: result.logId, fileName: "stor.csv", rowCount: 10, createdCount: 10 });
    expect(log[0]!.options).toMatchObject({ round: { done: 3, total: 3, rows: 10, fileRows: 10 } });
    expect(log[0]!.changes).toHaveLength(10);
    const events = await db.select({ detail: auditLog.detail }).from(auditLog).where(eq(auditLog.entityType, "import")).orderBy(asc(auditLog.createdAt));
    expect(events.map((event) => event.detail)).toMatchObject([
      { rowCount: 4, created: 4, part: "1/3" },
      { rowCount: 4, created: 4, part: "2/3" },
      { rowCount: 2, created: 2, part: "3/3" },
    ]);
  });

  it("gives the same skipped rows and counts as the whole file at once", async () => {
    await whole.commit("articles", input(ARTICLES, articleRows(1, 3)));
    const file = () => input(ARTICLES, [...articleRows(1, 3), ...articleRows(8, 10)], { skipExisting: true });
    const plain = ({ logId: _logId, ...rest }: ImportCommitted) => rest;
    const inRounds = plain(await small.commit("articles", file()));
    await db.delete(articles).where(sql`${articles.articleNumber} >= 'ZR-008'`);
    expect(inRounds).toEqual(plain(await whole.commit("articles", file())));
    expect(inRounds.skippedRows.map((row) => row.rowNumber)).toEqual([2, 3, 4]);
  });

  it("keeps a structure whole and in the file's order", async () => {
    await whole.commit("articles", input(ARTICLES, articleRows(1, 9)));
    const rows = [["ZR-001", "ZR-005"], ["ZR-002", "ZR-005"], ["ZR-003", "ZR-006"], ["ZR-001", "ZR-004"], ["ZR-002", "ZR-007"], ["ZR-001", "ZR-009"]].map((row) => [...row, "1"]);
    await small.commit("bom", input(["articleNumber", "componentNumber", "quantity"], rows));
    const component = sql<string>`(SELECT article_number FROM articles c WHERE c.id = ${bomComponents.componentArticleId})`;
    const saved = await db
      .select({ component })
      .from(bomComponents)
      .innerJoin(articles, eq(articles.id, bomComponents.parentArticleId))
      .where(eq(articles.articleNumber, "ZR-001"))
      .orderBy(asc(bomComponents.createdAt), asc(bomComponents.id));
    expect(saved.map((row) => row.component)).toEqual(["ZR-005", "ZR-004", "ZR-009"]);
  });

  it("stopped half-way: says what is saved, and the same file goes on from there", async () => {
    const file = () => input(ARTICLES, articleRows(1, 10), { fileName: "stor.csv" });
    let done = 0;
    const stopped = small.commit("articles", file(), {}, { onProgress: ({ rowsDone }) => (done = rowsDone), stopped: () => done >= 4 });
    // The question is asked before each part, and answered with what is done.
    await expect(stopped).rejects.toBeInstanceOf(ImportInterruptedError);
    await expect(stopped).rejects.toMatchObject({ savedRows: 8, totalRows: 10 });
    expect(await db.$count(articles)).toBe(8);
    const [log] = await db.select().from(importLog);
    expect(log).toMatchObject({ rowCount: 8, createdCount: 8 });
    expect(log!.options).toMatchObject({ round: { done: 2, total: 3, rows: 8, fileRows: 10 } });

    const again = await small.commit("articles", file());
    expect(again.changeSummary).toEqual({ created: 2, changed: 0, removed: 0, unchanged: 8 });
    expect(await db.$count(articles)).toBe(10);
  });

  it("an error in the first part leaves nothing; in a later one the parts before it stay", async () => {
    const wrongAt = (index: number) => {
      const rows = articleRows(1, 6);
      rows[index]![2] = "Okänd typ";
      return input(ARTICLES, rows);
    };
    await expect(small.commit("articles", wrongAt(0))).rejects.toBeInstanceOf(ImportValidationError);
    expect(await db.$count(articles)).toBe(0);
    expect(await db.$count(importLog)).toBe(0);
    const later = await small.commit("articles", wrongAt(5)).catch((err: unknown) => err);
    expect(later).toMatchObject({ savedRows: 4, totalRows: 6, cause: expect.any(ImportValidationError) });
    expect((later as Error).message).toMatch(/^4 av 6 rader är sparade/);
    expect(await db.$count(articles)).toBe(4);
  });
});

describe("what the page gets of the rows", () => {
  const row = (rowNumber: number, extra: Partial<ImportRowResult> = {}): ImportRowResult => ({
    rowNumber,
    action: "create",
    errors: [],
    warnings: [],
    values: { articleNumber: `ZR-${rowNumber}`, name: "Provdetalj", salesPrice: 5 },
    ...extra,
  });

  it("only those with something to say, by what they are known by", () => {
    expect(reviewRowsOf("articles", [row(2), row(3, { warnings: ["Se upp"] })])).toEqual([
      row(3, { warnings: ["Se upp"], values: { articleNumber: "ZR-3", name: "Provdetalj" } }),
    ]);
  });

  it("lists the first ones and counts them all; every error is there", () => {
    const rows = [
      ...Array.from({ length: 3 }, (_, i) => row(i + 2, { errors: ["Fel"] })),
      ...Array.from({ length: 3 }, (_, i) => row(i + 10, { warnings: ["Se upp"] })),
      row(20, { action: "skip", skipReason: "Finns" }),
      row(21, { warnings: ["Se upp"], approval: { fingerprint: "a", replaces: false, fields: [] } }),
    ];
    const { rows: listed, rowCounts } = listedReviewRows(rows, 2);
    expect(rowCounts).toEqual({ error: 3, warning: 4, skipped: 1 });
    expect(listed.map((r) => r.rowNumber)).toEqual([2, 3, 4, 10, 11, 20, 21]);
    expect(listed[2]).toMatchObject({ errors: ["Fel"], values: {} });
    expect(REVIEW_LISTED_ROWS).toBeGreaterThanOrEqual(200);
  });
});

describe("the runs", () => {
  const file = (rows: number) => parsed(importRunSchema, { files: [{ entity: "articles", mapping: { a: "articleNumber" }, rows: Array.from({ length: rows }, (_, i) => [String(i)]) }] }).files;
  const done: ImportCommitted = { created: 1, updated: 0, skipped: 0, skippedRows: [], registersCreated: { units: [], articleGroups: [] } };
  function gate() {
    let open!: () => void;
    const opened = new Promise<void>((resolve) => (open = resolve));
    return { open, opened };
  }

  it("one at a time, in the order they came", async () => {
    const first = gate();
    const order: string[] = [];
    const runs = createImportRuns(
      {
        previewBatch: async () => ({ files: [] }),
        commit: async (_entity, { rows }) => {
          order.push(`start ${rows.length}`);
          if (rows.length === 1) await first.opened;
          order.push(`end ${rows.length}`);
          return done;
        },
      },
      { answerOf: (err) => ({ error: String(err) }) }
    );
    const a = runs.start("commit", "u1", file(1));
    const b = runs.start("commit", "u2", file(2));
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(runs.get("u1", a.id)!.state).toBe("running");
    expect(runs.get("u2", b.id)!.state).toBe("queued");
    first.open();
    await runs.idle();
    expect(order).toEqual(["start 1", "end 1", "start 2", "end 2"]);
    expect(runs.get("u2", b.id)).toMatchObject({ state: "done", commit: [{ status: "imported" }] });
  });

  it("stopped before its turn it does nothing, and a failure does not hold up the next", async () => {
    const first = gate();
    let commits = 0;
    const runs = createImportRuns(
      {
        previewBatch: async () => {
          await first.opened;
          throw new Error("trasigt");
        },
        commit: async () => {
          commits++;
          return done;
        },
      },
      { answerOf: (err) => ({ error: (err as Error).message }) }
    );
    const broken = runs.start("preview", "u1", file(1));
    const stopped = runs.start("commit", "u1", file(1));
    const last = runs.start("commit", "u2", file(1));
    expect(runs.end("u2", stopped.id)).toBe(false);
    expect(runs.end("u1", stopped.id)).toBe(true);
    first.open();
    await runs.idle();
    expect(runs.get("u1", broken.id)).toMatchObject({ state: "failed", error: { error: "trasigt" } });
    expect(runs.get("u1", stopped.id)).toMatchObject({ state: "stopped", commit: [{ status: "blocked" }] });
    expect(runs.get("u2", last.id)!.state).toBe("done");
    expect(commits).toBe(1);
  });

  it("a review nobody asks about any more ends; an import goes on", async () => {
    let now = 0;
    const halfWay = gate();
    const asked: Record<string, boolean | undefined> = {};
    const runs = createImportRuns(
      {
        previewBatch: async (_files, control) => {
          await halfWay.opened;
          asked.preview = control?.stopped?.();
          return { files: [] };
        },
        commit: async (_entity, _input, _context, control) => {
          asked.commit = control?.stopped?.();
          return done;
        },
      },
      { answerOf: () => ({ error: "" }), now: () => now }
    );
    runs.start("preview", "u1", file(1));
    runs.start("commit", "u1", file(1));
    await new Promise((resolve) => setTimeout(resolve, 5));
    now = 2 * 60_000;
    halfWay.open();
    await runs.idle();
    expect(asked).toEqual({ preview: true, commit: false });
  });

  it("is forgotten after a while", async () => {
    let now = 0;
    const runs = createImportRuns({ previewBatch: async () => ({ files: [] }), commit: async () => done }, { answerOf: () => ({ error: "" }), now: () => now });
    const { id } = runs.start("commit", "u1", file(1));
    await runs.idle();
    now = 119 * 60_000;
    expect(runs.current("u1")!.id).toBe(id);
    now = 121 * 60_000;
    expect(runs.get("u1", id)).toBeNull();
    expect(runs.current("u1")).toBeNull();
  });
});

describe("a big file's file with the errors", () => {
  it("is small enough to be dropped on the page again", async () => {
    const rows = Array.from({ length: 40_000 }, (_, i) => [`ZR-${i}`, `Provdetalj ${i} höger`, "Tillverkad", "st", "120,50"]);
    const errors = rows.map((_, i) => ({ rowNumber: i + 2, messages: ["Ogiltig enhet"] }));
    const headers = ["Artikelnummer", "Benämning", "Artikeltyp", "Enhet", "Pris"];
    const { content } = buildImportErrorFile(parsed(importErrorFileSchema, { fileName: "stor.csv", headers, rows, errors }));
    expect(content.length).toBeLessThan(4 * 1024 * 1024);
    const { files } = await whole.detect(content, "stor-fel.xlsx");
    expect(files[0]).toMatchObject({ headers });
    expect(files[0]!.rows).toEqual(rows);
  });
});

describe("a caller of its own (/:entity/parse, then /preview and /commit)", () => {
  it("is told at once when the file is more than one request takes", async () => {
    const csv = (rows: number) => Buffer.from(["Artikelnummer", ...Array.from({ length: rows }, (_, i) => `ZR${i}`)].join("\n"));
    await expect(whole.parse("articles", csv(10_001))).rejects.toThrow(/max 10\s000 rader/);
    expect((await whole.parse("articles", csv(10_000))).rows).toHaveLength(10_000);
  });
});

describe("over HTTP", () => {
  const PASSWORD = "correcthorsebattery";
  const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
  let app: ReturnType<typeof buildApp>;
  beforeAll(async () => {
    app = buildApp(db, { importRoundRows: ROUND });
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
  });

  async function session(role: "admin" | "user" = "admin") {
    const email = `run-${crypto.randomUUID()}@example.com`;
    await authService.createUser({ email, password: PASSWORD, name: "Importör Exempel", role } as never);
    const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
    const cookie = `session=${res.cookies.find((c) => c.name === "session")!.value}`;
    const call = (method: "GET" | "POST" | "DELETE", path: string, payload?: Record<string, unknown>) =>
      app.inject({ method, url: `/api/v1/imports/runs${path}`, headers: { cookie }, ...(payload ? { payload } : {}) });
    const run = async (kind: "preview" | "commit", files: unknown[]) => {
      const started = await call("POST", `/${kind}`, { files });
      expect(started.statusCode).toBe(202);
      await app.importRuns.idle();
      const { id } = started.json<{ id: string }>();
      return (await call("GET", `/${id}`)).json<ImportRunView>();
    };
    return { call, run };
  }
  const articleFile = (rows: string[][], extra: Record<string, unknown> = {}) => ({
    entity: "articles",
    mapping: Object.fromEntries(ARTICLES.map((f) => [f, f])),
    rows,
    fileName: "stor.csv",
    ...extra,
  });

  it("reviews and imports a file of several rounds", async () => {
    const { call, run } = await session();
    const files = [articleFile(articleRows(1, 10))];
    const review = await run("preview", files);
    expect(review).toMatchObject({
      kind: "preview",
      state: "done",
      progress: { file: 0, fileRowsDone: 10, rowsDone: 10, rowsTotal: 10 },
      preview: [{ status: "previewed", rows: [], rowCounts: { error: 0, warning: 0, skipped: 0 }, changeSummary: { created: 10 } }],
    });
    expect(await db.$count(articles)).toBe(0);
    expect((await call("GET", "/current")).json()).toEqual({ run: null });

    const done = await run("commit", files);
    expect(done).toMatchObject({ state: "done", commit: [{ status: "imported", result: { created: 10, changeSummary: { created: 10 } } }] });
    expect(await db.$count(articles)).toBe(10);
    // Opened again, the page finds it — until it has been shown.
    expect((await call("GET", "/current")).json()).toMatchObject({
      run: { id: done.id, files: [{ name: "stor.csv", entity: "articles", rowCount: 10, mapping: { articleNumber: "articleNumber" } }] },
    });
    expect((await call("DELETE", `/${done.id}`)).statusCode).toBe(204);
    expect((await call("GET", "/current")).json()).toEqual({ run: null });
    expect((await call("GET", `/${done.id}`)).statusCode).toBe(200);
  });

  it("stops at the first file with an error: the ones before it are saved, the rest are not started", async () => {
    const { run } = await session();
    const wrong = articleRows(20, 25);
    wrong[5]![2] = "Okänd typ";
    const done = await run("commit", [articleFile(articleRows(1, 2)), articleFile(wrong), articleFile(articleRows(30, 31))]);
    expect(done).toMatchObject({
      state: "failed",
      commit: [
        { status: "imported" },
        {
          status: "failed",
          body: { code: "import-interrupted", savedRows: 4, totalRows: 6, reason: { code: "import-validation" }, rows: [{ rowNumber: 7 }] },
        },
        { status: "blocked" },
      ],
    });
    expect(await db.$count(articles)).toBe(6);
  });

  it("a run is its user's own, and only for administrators", async () => {
    const { call, run } = await session();
    const { id } = await run("commit", [articleFile(articleRows(1, 1))]);
    const other = await session();
    expect((await other.call("GET", `/${id}`)).json()).toMatchObject({ code: "import-run-not-found" });
    expect((await other.call("DELETE", `/${id}`)).statusCode).toBe(404);
    expect((await call("GET", "/inget-id")).statusCode).toBe(400);
    const user = await session("user");
    expect((await user.call("POST", "/commit", { files: [articleFile(articleRows(2, 2))] })).statusCode).toBe(403);
    expect((await user.call("GET", `/${id}`)).statusCode).toBe(403);
    expect(await db.$count(articles)).toBe(1);
  });

  it("refuses more rows than the page takes, before anything starts", async () => {
    const issue = importRunSchema.safeParse({ files: [articleFile(Array.from({ length: IMPORT_MAX_ROWS + 1 }, () => []))] });
    expect(issue.success).toBe(false);
    const { call } = await session();
    expect((await call("POST", "/commit", { files: [] })).statusCode).toBe(400);
  });
});

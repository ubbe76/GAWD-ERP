import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { request as httpRequest, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { articles, companyInfo, createDb, db, employeeTerminalPins, employees, pluginEvents as pluginEventsTable, units, users, type Db } from "@navet/db";
import { FIRST_COMPANY_CODE, firstCompany, type CompanyContext } from "../src/companies/company-context.js";
import { createCompanyFront } from "../src/companies/company-front.js";
import { listCompanies } from "../src/companies/company-list.js";
import { createCompanyRuntime, type CompanyRuntime } from "../src/companies/company-runtime.js";
import { pluginEvents } from "../src/modules/system/service/plugin-events.js";
import { createCompanyDatabase, dropCompanyDatabase, inCompany, TEST_COMPANY_PREFIX, testCompany } from "./helpers/company-databases.js";
import { installFastTruncate } from "./helpers/fast-truncate.js";
import { testPng } from "./helpers/png.js";
import { newPluginApiKey } from "../src/modules/system/service/plugin-webhook.js";
import { insertTestPlugin, removeTestPlugins } from "./helpers/plugins.js";

// Flera företag, etapp 1: the real receiver, the real runtime and two real
// databases. Both companies hold the SAME ids and e-mail addresses — the
// worst case (one was made from a copy of the other) — so a mix-up answers
// with a name from the wrong company instead of a 404.

const MIGRATIONS = fileURLToPath(new URL("../../../packages/db/drizzle", import.meta.url));
const PASSWORD = "ett-tillräckligt-långt-lösenord";
const OTHER_PASSWORD = "ett-helt-annat-långt-lösenord";
const EMAIL = "admin@example.com";
const WEB = "http://localhost:3000";
const TERMINAL = "terminal@example.com";
const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const TERMINAL_ID = "22222222-2222-4222-8222-222222222222";
const EMPLOYEE_ID = "33333333-3333-4333-8333-333333333333";
const ARTICLE_ID = "44444444-4444-4444-8444-444444444444";
const PIN_SET_AT = new Date("2026-12-01T06:00:00Z");
const TRUNCATE = sql`TRUNCATE api_clients, employee_terminal_pins, employees, articles, audit_log, user_settings, users CASCADE`;

const first = firstCompany();
const second = testCompany("bolag");
const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

// The jobs themselves are company-schedulers.test.ts's.
const { startJobs, stopJobs } = vi.hoisted(() => {
  const stopJobs = vi.fn(async (_app: FastifyInstance): Promise<void> => {});
  return { stopJobs, startJobs: vi.fn((app: FastifyInstance, _offsetMs?: number) => ({ stop: () => stopJobs(app) })) };
});
vi.mock("../src/companies/company-schedulers.js", () => ({ startCompanySchedulers: startJobs }));

interface Answer {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  text: string;
  bytes: Buffer;
  json: () => any;
}

// Plain node:http: fetch would normalise the address and hide the cookies.
function call(server: Server, method: string, path: string, opts: { cookie?: string; json?: unknown; headers?: Record<string, string>; body?: Buffer } = {}) {
  const payload = opts.body ?? (opts.json === undefined ? undefined : Buffer.from(JSON.stringify(opts.json)));
  return new Promise<Answer>((resolve, reject) => {
    const req = httpRequest(
      {
        port: (server.address() as AddressInfo).port,
        host: "127.0.0.1",
        method,
        path,
        headers: {
          ...(opts.json === undefined ? {} : { "content-type": "application/json" }),
          ...(payload ? { "content-length": String(payload.length) } : {}),
          ...(opts.cookie ? { cookie: opts.cookie } : {}),
          ...opts.headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => {
          const bytes = Buffer.concat(chunks);
          resolve({ status: res.statusCode!, headers: res.headers, text: bytes.toString(), bytes, json: () => JSON.parse(bytes.toString()) });
        });
        res.on("error", reject);
      }
    );
    req.on("error", reject);
    req.end(payload);
  });
}

const cookieOf = (res: Answer) => (res.headers["set-cookie"] as string[] | undefined)?.[0]?.split(";")[0] ?? "";

async function listening(runtime: CompanyRuntime): Promise<Server> {
  const front = createCompanyFront(runtime, "0.0.0-test", WEB);
  await new Promise<void>((resolve) => front.listen(0, "127.0.0.1", resolve));
  return front;
}

async function seed(database: Db, name: string, password: string) {
  await database.execute(TRUNCATE);
  await database.insert(users).values([
    { id: ADMIN_ID, email: EMAIL, name: `Admin ${name}`, role: "admin", passwordHash: await bcrypt.hash(password, 4) },
    {
      id: TERMINAL_ID,
      email: TERMINAL,
      name: `Terminal ${name}`,
      role: "user",
      passwordHash: await bcrypt.hash(password, 4),
      // The seeded workshop profile (migration 0096).
      permissionGroupId: sql`(select id from permission_groups where code = 'VERKSTAD')`,
    },
  ]);
  await database.insert(employees).values({ id: EMPLOYEE_ID, employeeNumber: "1", name: `Anställd ${name}` });
  await database.insert(employeeTerminalPins).values({ employeeId: EMPLOYEE_ID, pinHash: await bcrypt.hash("4711", 4), setAt: PIN_SET_AT });
  await database.insert(units).values({ code: "st", name: "Styck" }).onConflictDoNothing();
  const [unit] = await database.select({ id: units.id }).from(units).limit(1);
  await database.insert(articles).values({ id: ARTICLE_ID, articleNumber: "A-1", name: `Artikel ${name}`, type: "purchased", unitId: unit!.id });
  await database.update(companyInfo).set({ name: `Företag ${name}` });
}

// Another file in this worker may have emptied the tables the migrations seed.
beforeAll(async () => {
  if ((await db.select().from(companyInfo).limit(1)).length === 0) await db.insert(companyInfo).values({ name: "Företag" });
});

describe("two companies in one installation", () => {
  let runtime: CompanyRuntime;
  let front: Server;
  let other: ReturnType<typeof createDb>;
  let binDir: string;

  beforeAll(async () => {
    await createCompanyDatabase(second);
    other = createDb(second.databaseUrl);
    installFastTruncate(other.db as unknown as Parameters<typeof installFastTruncate>[0]);
    // pg_dump is not in the test environment: this one prints which database
    // it was asked to copy.
    binDir = mkdtempSync(join(tmpdir(), "gawd-pg-dump-"));
    writeFileSync(join(binDir, "pg_dump"), '#!/bin/sh\nprintf "dump of %s" "$1"\n');
    chmodSync(join(binDir, "pg_dump"), 0o755);
    vi.stubEnv("PATH", `${binDir}:${process.env.PATH}`);

    runtime = createCompanyRuntime({ companies: await listCompanies(first, TEST_COMPANY_PREFIX), migrationsFolder: MIGRATIONS, log, startJobs: false });
    await runtime.start();
    front = await listening(runtime);
  }, 60_000);

  beforeEach(async () => {
    await seed(db, "Ett", PASSWORD);
    await seed(other.db, "Två", OTHER_PASSWORD);
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    front?.close();
    await runtime?.stop();
    await other?.close();
    await db.execute(TRUNCATE);
    await dropCompanyDatabase(second);
    if (binDir) rmSync(binDir, { recursive: true });
  });

  const A = "/foretag/1/api/v1";
  const B = "/foretag/bolag/api/v1";
  async function login(base: string, password: string, email = EMAIL) {
    const res = await call(front, "POST", `${base}/auth/login`, { json: { email, password } });
    expect(res.status, res.text).toBe(200);
    return cookieOf(res);
  }

  it("finds both companies in Postgres and has them open", async () => {
    expect((await listCompanies(first, TEST_COMPANY_PREFIX)).map((c) => c.code)).toEqual(["1", "bolag"]);
    const health = await call(front, "GET", "/health");
    expect(health.status).toBe(200);
    expect(health.json()).toEqual({
      status: "ok",
      version: "0.0.0-test",
      companies: [
        { code: "1", state: "open" },
        { code: "bolag", state: "open" },
      ],
    });
  });

  it("signs in to each company with its own password and cookie, both at the same time", async () => {
    const a = await login(A, PASSWORD);
    const b = await login(B, OTHER_PASSWORD);
    expect([a.split("=")[0], b.split("=")[0]]).toEqual(["session", "session_bolag"]);
    expect((await call(front, "POST", `${B}/auth/login`, { json: { email: EMAIL, password: PASSWORD } })).status).toBe(401);

    const both = `${a}; ${b}`;
    expect((await call(front, "GET", `${A}/auth/me`, { cookie: both })).json().name).toBe("Admin Ett");
    expect((await call(front, "GET", `${B}/auth/me`, { cookie: both })).json().name).toBe("Admin Två");
    expect((await call(front, "GET", `${A}/articles/${ARTICLE_ID}`, { cookie: both })).json().name).toBe("Artikel Ett");
    expect((await call(front, "GET", `${B}/articles/${ARTICLE_ID}`, { cookie: both })).json().name).toBe("Artikel Två");

    // Logging out of one leaves the other signed in.
    const out = await call(front, "POST", `${B}/auth/logout`, { cookie: both });
    expect(cookieOf(out)).toBe("session_bolag=");
  });

  it("writes in the company in the address only", async () => {
    const both = `${await login(A, PASSWORD)}; ${await login(B, OTHER_PASSWORD)}`;
    const saved = await call(front, "PATCH", `${B}/company-info`, { cookie: both, json: { name: "Nytt namn Två" } });
    expect(saved.status, saved.text).toBe(200);
    expect((await db.select({ name: companyInfo.name }).from(companyInfo))[0]!.name).toBe("Företag Ett");
    expect((await other.db.select({ name: companyInfo.name }).from(companyInfo))[0]!.name).toBe("Nytt namn Två");
  });

  it("never takes one company's session in the other, under either cookie's name", async () => {
    const a = (await login(A, PASSWORD)).split("=")[1]!;
    const b = (await login(B, OTHER_PASSWORD)).split("=")[1]!;
    for (const [base, token] of [
      [B, a],
      [A, b],
    ] as const) {
      for (const name of ["session", "session_bolag"]) {
        expect((await call(front, "GET", `${base}/auth/me`, { cookie: `${name}=${token}` })).status, `${name} at ${base}`).toBe(401);
      }
    }
    // The right token under the other company's name is not a login either.
    expect((await call(front, "GET", `${B}/auth/me`, { cookie: `session=${b}` })).status).toBe(401);
  });

  it("refuses a signed-in call that names no company, whatever the address, and lets the others through to the first", async () => {
    for (const cookie of [await login(A, PASSWORD), await login(B, OTHER_PASSWORD)]) {
      for (const path of ["/api/v1/auth/me", "/api/v1/articles", "/api/v1/finns-inte", "/"]) {
        const res = await call(front, "GET", path, { cookie });
        expect({ status: res.status, code: res.json().code }, path).toEqual({ status: 409, code: "company-not-stated" });
        // The receiver's own answers pass no hook of the app's.
        expect([res.headers["content-type"], res.headers["x-content-type-options"]]).toEqual(["application/json; charset=utf-8", "nosniff"]);
      }
    }
    expect((await call(front, "GET", "/api/v1/auth/me")).status).toBe(401);
    expect(cookieOf(await call(front, "POST", "/api/v1/auth/login", { json: { email: EMAIL, password: PASSWORD } }))).toMatch(/^session=/);
  });

  it("keeps API clients and their tokens inside their company", async () => {
    const cookie = await login(A, PASSWORD);
    const created = await call(front, "POST", `${A}/api-clients`, { cookie, json: { name: "Konfigurator", scopes: ["prices:read"] } });
    expect(created.status, created.text).toBe(201);
    const { client, clientSecret } = created.json();
    // The same client in the other database too: only the key tells them apart.
    const [row] = await db.execute(sql`select row_to_json(c) as c from api_clients c`);
    await other.db.execute(sql`insert into api_clients select * from json_populate_record(null::api_clients, ${JSON.stringify(row!.c)}::json)`);

    const issued = await call(front, "POST", `${A}/oauth/token`, { json: { clientId: client.id, clientSecret } });
    expect(issued.status, issued.text).toBe(200);
    const auth = { authorization: `Bearer ${issued.json().accessToken}` };
    const path = `/price-quote?articleId=${ARTICLE_ID}&quantity=1`;
    expect((await call(front, "GET", `${B}${path}`, { headers: auth })).status).toBe(401);
    expect((await call(front, "GET", `${A}${path}`, { headers: auth })).status).not.toBe(401);
    // An integration set up before there were several companies keeps its address.
    expect((await call(front, "GET", `/api/v1${path}`, { headers: auth })).status).not.toBe(401);
  });

  it("keeps the terminal code's proof inside its company", async () => {
    for (const d of [db, other.db]) await d.execute(sql`insert into system_settings (key, value) values ('terminal_pin_required', 'true') on conflict (key) do update set value = 'true'`);
    try {
      const a = await login(A, PASSWORD, TERMINAL);
      const b = await login(B, OTHER_PASSWORD, TERMINAL);
      const proofA = await call(front, "POST", `${A}/employees/${EMPLOYEE_ID}/terminal-pin/verify`, { cookie: a, json: { pin: "4711" } });
      expect(proofA.status, proofA.text).toBe(200);
      const headers = { "x-terminal-pin-token": proofA.json().token };
      expect((await call(front, "GET", `${A}/employees/${EMPLOYEE_ID}/atf`, { cookie: a, headers })).status).not.toBe(403);
      const refused = await call(front, "GET", `${B}/employees/${EMPLOYEE_ID}/atf`, { cookie: b, headers });
      expect({ status: refused.status, code: refused.json().code }).toEqual({ status: 403, code: "terminal-pin-required" });
    } finally {
      for (const d of [db, other.db]) await d.execute(sql`delete from system_settings where key = 'terminal_pin_required'`);
    }
  });

  it("copies the company's own database under Säkerhetskopiering and names the file after it", async () => {
    const both = `${await login(A, PASSWORD)}; ${await login(B, OTHER_PASSWORD)}`;
    const a = await call(front, "GET", `${A}/backup`, { cookie: both });
    const b = await call(front, "GET", `${B}/backup`, { cookie: both });
    expect(gunzipSync(a.bytes).toString()).toBe(`dump of ${first.databaseUrl}`);
    expect(gunzipSync(b.bytes).toString()).toBe(`dump of ${second.databaseUrl}`);
    expect(a.headers["content-disposition"]).toMatch(/erp-\d{4}-\d\d-\d\d_\d{4}\.sql\.gz/);
    expect(b.headers["content-disposition"]).toContain(`${second.databaseName}-`);
  });

  it("takes an upload and gives the file back in its own company only", async () => {
    const both = `${await login(A, PASSWORD)}; ${await login(B, OTHER_PASSWORD)}`;
    const png = testPng({ width: 400, height: 300, colourType: 6 });
    expect(png.length).toBeGreaterThan(200_000);
    const boundary = "gawdgawdgawd";
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="logo.png"\r\nContent-Type: image/png\r\n\r\n`),
      png,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const up = await call(front, "POST", `${B}/company-info/logo`, { cookie: both, body, headers: { "content-type": `multipart/form-data; boundary=${boundary}` } });
    expect(up.status, up.text).toBeLessThan(300);
    const got = await call(front, "GET", `${B}/company-info/logo`, { cookie: both });
    expect(got.bytes.equals(png)).toBe(true);
    expect((await call(front, "GET", `${A}/company-info/logo`, { cookie: both })).status).toBe(404);
  });

  it("counts failed logins per address across the companies, and per person within each", async () => {
    vi.stubEnv("TRUST_PROXY", "true");
    const throttled = createCompanyRuntime({ companies: [first, second], migrationsFolder: MIGRATIONS, log, startJobs: false });
    await throttled.start();
    const server = await listening(throttled);
    const guess = (base: string, email: string, ip: string) =>
      call(server, "POST", `${base}/auth/login`, { json: { email, password: "fel" }, headers: { "x-forwarded-for": ip } });
    try {
      // Thirty wrong guesses at thirty people, half of them in each company.
      for (let i = 0; i < 30; i++) expect((await guess(i % 2 ? A : B, `p${i}@example.com`, "203.0.113.1")).status, String(i)).toBe(401);
      for (const base of [A, B]) expect((await guess(base, "ny@example.com", "203.0.113.1")).status, base).toBe(429);
      // Ten at the same person in one company lock them there, not in the other.
      for (let i = 0; i < 10; i++) await guess(B, EMAIL, `203.0.113.${10 + i}`);
      expect((await guess(B, EMAIL, "203.0.113.50")).status).toBe(429);
      expect((await guess(A, EMAIL, "203.0.113.50")).status).toBe(401);
    } finally {
      server.close();
      await throttled.stop();
      vi.stubEnv("TRUST_PROXY", undefined);
    }
  }, 30_000);

  it("knows the further company's session wherever it is read, not only in the ordinary routes", async () => {
    const cookie = cookieOf(await call(front, "POST", `${B}/auth/login`, { json: { email: EMAIL, password: OTHER_PASSWORD } }));
    // A route API clients share (requireAuthOrClient).
    expect((await call(front, "GET", `${B}/configurator/templates`, { cookie })).status).toBe(200);
    expect((await call(front, "GET", `${B}/configurator/templates`)).status).toBe(401);
    // The theme script, public.
    expect((await call(front, "PATCH", `${B}/me/settings`, { cookie, json: { theme: "dracula" } })).status).toBe(200);
    expect((await call(front, "GET", `${B}/theme-boot`, { cookie })).json().userTheme).toBe("dracula");
    expect((await call(front, "GET", `${B}/theme-boot`)).json().userTheme).toBeUndefined();
    // A plugin's key is refused together with a session, before it is looked up.
    const both = await call(front, "GET", `${B}/articles`, { cookie, headers: { authorization: `Bearer ${newPluginApiKey("prov")}` } });
    expect({ status: both.status, code: both.json().code }).toEqual({ status: 400, code: "plugin-key-with-session" });
  });

  it("refuses a plugin on another company's host name: the browser sends that company's cookie there", async () => {
    const signIn = async (at: string, password: string) => cookieOf(await call(front, "POST", `${at}/auth/login`, { json: { email: EMAIL, password } }));
    const preview = async (cookie: string) => (await call(front, "POST", `${A}/plugins/preview`, { cookie, json: { baseUrl: "https://bolag.example.com:8443" } })).json().code;
    const [a, b] = [await signIn(A, PASSWORD), await signIn(B, OTHER_PASSWORD)];
    expect(await preview(a)).not.toBe("plugin-same-host");
    try {
      expect((await call(front, "PATCH", `${B}/settings`, { cookie: b, json: { publicBaseUrl: "https://bolag.example.com" } })).status).toBe(200);
      expect(await preview(a)).toBe("plugin-same-host");
    } finally {
      await call(front, "PATCH", `${B}/settings`, { cookie: b, json: { publicBaseUrl: "" } });
    }
  });

  it("closes /register for a further company, also with SETUP_CODE in .env", async () => {
    vi.stubEnv("SETUP_CODE", "ABCD-EFGH-JKMN");
    const fresh = createCompanyRuntime({ companies: [first, second], migrationsFolder: MIGRATIONS, log, startJobs: false });
    await fresh.start();
    const server = await listening(fresh);
    try {
      for (const d of [db, other.db]) await d.execute(TRUNCATE);
      const register = (base: string) =>
        call(server, "POST", `${base}/auth/register`, { json: { email: EMAIL, password: PASSWORD, name: "Ny", setupCode: "ABCD-EFGH-JKMN" } });
      expect((await register(B)).status).toBe(403);
      expect((await register(A)).status).toBe(201);
    } finally {
      server.close();
      await fresh.stop();
      vi.stubEnv("SETUP_CODE", undefined);
    }
  });

  it("sends a plugin's events in the company that has it, also when the other was asked first", async () => {
    await removeTestPlugins();
    const event = { type: "article.updated", entityId: ARTICLE_ID, entityNumber: "A-1" } as const;
    // The company without plugins fills its list first.
    pluginEvents.of(db).invalidate();
    pluginEvents.of(other.db).invalidate();
    expect(await pluginEvents.emit(other.db, event)).toBe(false);
    try {
      await insertTestPlugin({ key: "lager", events: ["article.updated"], permissions: ["artiklar"] });
      expect(await db.transaction((tx) => pluginEvents.emit(tx, event))).toBe(true);
      expect(await other.db.transaction((tx) => pluginEvents.emit(tx, event))).toBe(false);
      expect(await db.select().from(pluginEventsTable).where(eq(pluginEventsTable.entityId, ARTICLE_ID))).toHaveLength(1);
      expect(await other.db.select().from(pluginEventsTable)).toHaveLength(0);

      // A nudge reaches the database's own dispatcher only.
      const [kickA, kickB] = [vi.fn(), vi.fn()];
      pluginEvents.of(db).setKickHandler(kickA);
      pluginEvents.of(other.db).setKickHandler(kickB);
      await pluginEvents.emit(db, event);
      await vi.waitFor(() => expect(kickA).toHaveBeenCalled(), 5_000);
      expect(kickB).not.toHaveBeenCalled();
    } finally {
      pluginEvents.of(db).setKickHandler(null);
      pluginEvents.of(other.db).setKickHandler(null);
      await removeTestPlugins();
    }
  });
});

describe("one company", () => {
  let runtime: CompanyRuntime;
  let front: Server;
  beforeAll(async () => {
    await seed(db, "Ett", PASSWORD);
    runtime = createCompanyRuntime({ companies: [first], migrationsFolder: MIGRATIONS, log, startJobs: false });
    await runtime.start();
    front = await listening(runtime);
  });
  afterAll(async () => {
    front?.close();
    await runtime?.stop();
    await db.execute(TRUNCATE);
  });

  it("is reached exactly as before: no company in the address, the cookie session, and the app's own answers", async () => {
    const res = await call(front, "POST", "/api/v1/auth/login", { json: { email: EMAIL, password: PASSWORD } });
    const cookie = cookieOf(res);
    expect(cookie).toMatch(/^session=/);
    expect((await call(front, "GET", "/api/v1/auth/me", { cookie })).json().name).toBe("Admin Ett");
    const unknown = await call(front, "GET", "/finns-inte", { cookie });
    expect({ status: unknown.status, body: unknown.json() }).toEqual({
      status: 404,
      body: { message: "Route GET:/finns-inte not found", error: "Not Found", statusCode: 404 },
    });
    const head = await call(front, "HEAD", "/health");
    expect({ status: head.status, length: head.bytes.length }).toEqual({ status: 200, length: 0 });
    const nobody = await call(front, "GET", "/foretag/bolag/api/v1/auth/me", { cookie });
    expect({ status: nobody.status, code: nobody.json().code }).toEqual({ status: 404, code: "company-not-found" });
  });
});

describe("a company that cannot be opened", () => {
  const broken = testCompany("trasig");
  const twin = testCompany("kopia");
  const runtimes: { runtime: CompanyRuntime; front: Server }[] = [];

  afterEach(async () => {
    for (const { runtime, front } of runtimes.splice(0)) {
      front.close();
      await runtime.stop();
    }
    await dropCompanyDatabase(broken);
    await dropCompanyDatabase(twin);
    log.error.mockClear();
  });

  async function run(companies: CompanyContext[], opts: { retryMs?: number; lockTimeoutMs?: number } = {}) {
    const runtime = createCompanyRuntime({ companies, migrationsFolder: MIGRATIONS, log, startJobs: false, ...opts });
    const front = await listening(runtime);
    runtimes.push({ runtime, front });
    return { runtime, front };
  }

  it("is closed by itself with 503, and opens when the fault is gone", async () => {
    await createCompanyDatabase(broken);
    // The newest migration is run again and meets what it made the first time.
    const removed = await inCompany(broken, (s) => s`
      delete from drizzle.__drizzle_migrations where created_at = (select max(created_at) from drizzle.__drizzle_migrations) returning hash, created_at`);
    const { runtime, front } = await run([first, broken], { retryMs: 100 });

    const before = await call(front, "GET", "/health");
    expect({ status: before.status, body: before.json().status }).toEqual({ status: 503, body: "starting" });
    const early = await call(front, "GET", "/api/v1/auth/me");
    expect({ status: early.status, code: early.json().code }).toEqual({ status: 503, code: "company-unavailable" });

    await runtime.start();
    expect(runtime.list().map((c) => c.state)).toEqual(["open", "failed"]);
    expect((await call(front, "GET", "/health")).status).toBe(200);
    expect((await call(front, "GET", "/foretag/1/api/v1/auth/me")).status).toBe(401);
    const closed = await call(front, "GET", "/foretag/trasig/api/v1/auth/me");
    expect({ status: closed.status, code: closed.json().code, retry: closed.headers["retry-after"] }).toEqual({ status: 503, code: "company-unavailable", retry: "5" });

    // Tried again and again, logged once.
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(log.error).toHaveBeenCalledTimes(1);

    await inCompany(broken, (s) => s`insert into drizzle.__drizzle_migrations (hash, created_at) values (${removed[0]!.hash}, ${removed[0]!.created_at})`);
    await vi.waitFor(() => expect(runtime.find("trasig")!.state).toBe("open"), 10_000);
    expect((await call(front, "GET", "/foretag/trasig/api/v1/auth/me")).status).toBe(401);
  }, 30_000);

  it("does not keep the others waiting when somebody holds a lock in its database", async () => {
    await createCompanyDatabase(broken);
    await createCompanyDatabase(twin);
    await inCompany(broken, async (holder) => {
      // The migrations' own lock (migrations.ts), as a second api container or
      // a manual db:migrate that hangs would hold it.
      await holder`select pg_advisory_lock(4810270190)`;
      const { runtime, front } = await run([first, broken, twin], { retryMs: 100, lockTimeoutMs: 300 });
      const started = runtime.start();
      // The first company is served meanwhile, but the web and `gawd
      // uppdatera` wait until every company has been tried.
      await vi.waitFor(() => expect(runtime.find(FIRST_COMPANY_CODE)!.state).toBe("open"), 10_000);
      expect((await call(front, "GET", "/api/v1/auth/me")).status).toBe(401);
      expect((await call(front, "GET", "/health")).status).toBe(503);
      await started;
      expect(runtime.list().map((c) => c.state)).toEqual(["open", "failed", "open"]);
      expect((await call(front, "GET", "/health")).status).toBe(200);
      await holder`select pg_advisory_unlock(4810270190)`;
      await vi.waitFor(() => expect(runtime.find("trasig")!.state).toBe("open"), 10_000);
    });
  }, 30_000);

  it("still guards its address against the other companies' plugins, and says whose secrets cannot be read", async () => {
    await createCompanyDatabase(broken);
    const setting = (key: string, value: string) => inCompany(broken, (s) => s`insert into system_settings (key, value) values (${key}, ${value})`);
    await setting("public_base_url", "https://trasig.example.com/");
    await setting("smtp_password", "nav-sealed:v1:olasligt");
    await setting("freight_api_key", "i-klartext");
    await inCompany(broken, (s) => s`delete from drizzle.__drizzle_migrations where created_at = (select max(created_at) from drizzle.__drizzle_migrations)`);
    const { runtime } = await run([first, broken]);
    await runtime.start();
    expect(runtime.find("trasig")!.state).toBe("failed");
    expect(await runtime.addresses()).toContain("https://trasig.example.com");

    // A busy database is not waited for: the last known address is used.
    await inCompany(broken, async (s) => {
      await s`insert into drizzle.__drizzle_migrations (hash, created_at) select 'prov', max(created_at) + 1000000000000 from drizzle.__drizzle_migrations`;
    });
    log.warn.mockClear();
    const { runtime: open } = await run([first, broken]);
    await open.start();
    expect(open.list().map((c) => c.state)).toEqual(["open", "open"]);
    expect(log.warn.mock.calls.map(([about]) => about)).toContainEqual({ company: "trasig", places: ["smtp_password"] });
    expect(log.warn).toHaveBeenCalledWith({ company: "trasig" }, "the database has changes from a newer version of gawd than this one");
    // Stored in plain text before: sealed when the company opens.
    const [stored] = await inCompany(broken, (s) => s`select value from system_settings where key = 'freight_api_key'`);
    expect(stored!.value).toMatch(/^nav-sealed:/);
    await inCompany(broken, (s) =>
      s.begin(async (tx) => {
        await tx`lock table system_settings in access exclusive mode`;
        const started = Date.now();
        expect(await open.addresses()).toContain("https://trasig.example.com");
        expect(Date.now() - started).toBeLessThan(4_000);
      })
    );
  }, 30_000);

  it("lets a web on another address read why, for a closed company and an unknown one", async () => {
    const away = testCompany("borta");
    const { runtime, front } = await run([first, away]);
    await runtime.start();
    for (const [path, status] of [["/foretag/borta/api/v1/articles", 503], ["/foretag/okand/api/v1/articles", 404]] as const) {
      const res = await call(front, "GET", path, { headers: { origin: WEB } });
      expect({ status: res.status, allowed: res.headers["access-control-allow-origin"], credentials: res.headers["access-control-allow-credentials"] }, path).toEqual({
        status,
        allowed: WEB,
        credentials: "true",
      });
      const asked = await call(front, "OPTIONS", path, { headers: { origin: WEB, "access-control-request-method": "PATCH", "access-control-request-headers": "content-type" } });
      expect({ status: asked.status, headers: asked.headers["access-control-allow-headers"] }, path).toEqual({ status: 204, headers: "content-type" });
      expect(asked.headers["access-control-allow-methods"]).toContain("PATCH");
      // Nobody else.
      const stranger = await call(front, "GET", path, { headers: { origin: "https://annan.example.com" } });
      expect([stranger.status, stranger.headers["access-control-allow-origin"]], path).toEqual([status, undefined]);
      const strangerAsks = await call(front, "OPTIONS", path, { headers: { origin: "https://annan.example.com", "access-control-request-method": "PATCH" } });
      expect(strangerAsks.status, path).toBe(status);
    }
  }, 30_000);

  it("is not a company while its database takes no connections: it is being read in, or put away", async () => {
    await createCompanyDatabase(broken);
    const codes = async () => (await listCompanies(first, TEST_COMPANY_PREFIX)).map((c) => c.code);
    expect(await codes()).toEqual(["1", "trasig"]);
    await db.execute(sql.raw(`alter database "${broken.databaseName}" allow_connections false`));
    expect(await codes()).toEqual(["1"]);
  });

  it("never answers for the first company from another when the first is closed", async () => {
    await createCompanyDatabase(twin);
    const away = { ...first, databaseUrl: first.databaseUrl.replace(first.databaseName, `${first.databaseName}_finns_inte`) };
    // Its database is away: the list of companies comes all the same.
    const found = await listCompanies({ ...away, databaseName: `${first.databaseName}_finns_inte` }, TEST_COMPANY_PREFIX);
    expect(found.map((c) => c.code)).toEqual(["1", "kopia"]);
    const { runtime, front } = await run([away, found[1]!]);
    await runtime.start();
    expect(runtime.list().map((c) => c.state)).toEqual(["failed", "open"]);
    for (const path of ["/api/v1/auth/me", "/foretag/1/api/v1/auth/me", "/"]) expect((await call(front, "GET", path)).status, path).toBe(503);
    expect((await call(front, "GET", "/foretag/kopia/api/v1/auth/me")).status).toBe(401);
  }, 30_000);

  it("leaves no connections behind, neither when it fails again and again nor after the stop", async () => {
    await createCompanyDatabase(broken);
    await createCompanyDatabase(twin, "copy");
    const [own] = await db.select({ id: companyInfo.id }).from(companyInfo);
    await inCompany(twin, (s) => s`update company_info set id = ${own!.id}`);
    const connections = async (company: CompanyContext) =>
      (await db.execute(sql`select count(*)::int as n from pg_stat_activity where datname = ${company.databaseName}`))[0]!.n as number;
    // The copy is refused after its pool has been used, every 20 ms.
    const { runtime } = await run([first, broken, twin], { retryMs: 20 });
    await runtime.start();
    expect(runtime.list().map((c) => c.state)).toEqual(["open", "open", "failed"]);
    let most = 0;
    for (let n = 0; n < 20; n++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      most = Math.max(most, await connections(twin));
    }
    expect(most).toBeLessThanOrEqual(3);
    expect(await connections(broken)).toBeGreaterThan(0);
    await runtime.stop();
    await vi.waitFor(async () => expect([await connections(twin), await connections(broken)]).toEqual([0, 0]), 5_000);
  }, 30_000);

  it("starts the background jobs of each open company, a little apart, and stops them before the database closes", async () => {
    await createCompanyDatabase(broken);
    const atStop: unknown[] = [];
    stopJobs.mockImplementation(async (app) => void atStop.push((await app.setup.needsSetup()) as boolean));
    const runtime = createCompanyRuntime({ companies: [first, testCompany("borta"), broken], migrationsFolder: MIGRATIONS, log });
    await runtime.start();
    expect(startJobs.mock.calls).toEqual([
      [runtime.find(FIRST_COMPANY_CODE)!.app, 0],
      [runtime.find("trasig")!.app, 14_000],
    ]);
    await runtime.stop();
    expect(atStop).toHaveLength(2);
  }, 30_000);

  it("closes the open companies without waiting for one that is still being opened", async () => {
    await createCompanyDatabase(broken);
    await inCompany(broken, async (holder) => {
      await holder`select pg_advisory_lock(4810270190)`;
      const { runtime } = await run([first, broken], { lockTimeoutMs: 1_500 });
      const starting = runtime.start();
      await vi.waitFor(() => expect(runtime.find(FIRST_COMPANY_CODE)!.app).not.toBeNull(), 10_000);
      const stopping = runtime.stop();
      await vi.waitFor(() => expect(runtime.find(FIRST_COMPANY_CODE)!.app).toBeNull(), 1_000);
      await Promise.all([starting, stopping]);
      expect(runtime.find("trasig")!.app).toBeNull();
    });
  }, 30_000);

  it("is migrated by the image, but from source only when it is empty", async () => {
    await createCompanyDatabase(broken);
    await inCompany(broken, (s) => s`delete from drizzle.__drizzle_migrations where created_at = (select max(created_at) from drizzle.__drizzle_migrations)`);
    const runtime = createCompanyRuntime({ companies: [broken], migrationsFolder: MIGRATIONS, migrate: "empty", log, startJobs: false });
    await expect(runtime.start()).rejects.toThrow(/no company's database could be opened/);
    await runtime.stop();
    expect(String((log.error.mock.calls[0]![0] as { err: Error }).err)).toContain("lacks 1 migration(s) — run npm run db:migrate");
  }, 30_000);

  it("fails the start when none can be opened", async () => {
    const away = { ...first, databaseUrl: first.databaseUrl.replace(first.databaseName, `${first.databaseName}_finns_inte`) };
    const { runtime, front } = await run([away]);
    await expect(runtime.start()).rejects.toThrow(/no company's database could be opened/);
    expect((await call(front, "GET", "/health")).status).toBe(503);
  });

  it("does not open a copy of another company's database, and the first company always wins", async () => {
    await createCompanyDatabase(twin, "copy");
    await inCompany(twin, async (s) => {
      const [own] = await db.select({ id: companyInfo.id }).from(companyInfo);
      await s`update company_info set id = ${own!.id}`;
    });
    const { runtime } = await run([first, twin]);
    await runtime.start();
    expect(runtime.list().map((c) => c.state)).toEqual(["open", "failed"]);
    expect(String((log.error.mock.calls[0]![0] as { err: Error }).err)).toContain(`${twin.databaseName} is a copy of ${first.databaseName}`);

    // The first company opens late: the copy that got there before it closes.
    const { runtime: late } = await run([twin, first]);
    await late.start();
    expect(late.find("kopia")!.state).toBe("failed");
    expect(late.find(FIRST_COMPANY_CODE)!.state).toBe("open");
  }, 30_000);
});

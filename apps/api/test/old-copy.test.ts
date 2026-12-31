import bcrypt from "bcryptjs";
import type { RouteOptions } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { bankAccounts, bankRules, db, systemSettings, users } from "@navet/db";
import { buildApp } from "../src/app.js";
import * as scheduler from "../src/scheduler.js";
import { printSetupCode, sealSecretsAtStart, startBackgroundJobs } from "../src/start-up.js";

// `gawd titta`: an old copy opened beside gawd. Nothing in it changes, it does
// nothing by itself, and its session is not gawd's. The variable is read when
// the program is loaded, so this whole file runs as a copy; the test of the
// jobs that DO start in gawd is in start-up.test.ts.
vi.hoisted(() => {
  process.env.GAWD_KOPIA = "2026-10-01 02.30";
});

const EMAIL = "kopia@example.com";
const ID = "11111111-1111-4111-8111-111111111111";
const PASSWORD = "4821-9930-1177";
const REFUSED = [403, { error: "Det här är en gammal kopia. Här går det bara att titta.", code: "old-copy-read-only" }];

const routes: RouteOptions[] = [];
const app = buildApp();
app.addHook("onRoute", (route) => {
  routes.push(route);
});

let cookie = "";
const call = async (method: string, url: string, payload?: unknown, headers: Record<string, string> = { cookie }) => {
  const res = await app.inject({ method: method as "GET", url: url.startsWith("/") ? url : `/api/v1/${url}`, payload: payload as object, headers });
  return [res.statusCode, res.body.startsWith("{") || res.body.startsWith("[") ? res.json() : res.body] as const;
};

beforeAll(async () => {
  await db.execute(sql`TRUNCATE users, system_settings, bank_accounts, bank_rules, exchange_rates CASCADE`);
  await app.ready();
  await db.insert(users).values({ email: EMAIL, passwordHash: await bcrypt.hash(PASSWORD, 4), name: "Gammal kopia", role: "admin" });
});
beforeEach(async () => {
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email: EMAIL, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  cookie = `${res.cookies[0]!.name}=${res.cookies[0]!.value}`;
});
afterAll(async () => {
  await app.close();
  await db.execute(sql`TRUNCATE users, system_settings, bank_accounts, bank_rules, exchange_rates CASCADE`);
});

describe("what an old copy lets through", () => {
  // Signing in and out, the workspace of the account in the copy, and what only
  // works something out. A new readOnlySafe route turns up here by itself: add
  // it if what it says is true in a copy that nothing leaves, otherwise refuse
  // it in old-copy-guard.ts.
  const LET_THROUGH = [
    "POST /api/v1/auth/login",
    "POST /api/v1/auth/logout",
    "PATCH /api/v1/me/settings",
    "PUT /api/v1/me/open-tabs",
    "POST /api/v1/articles/copied",
    "POST /api/v1/articles/copied/remove",
    "DELETE /api/v1/articles/copied",
    "POST /api/v1/articles/:id/configurator/variants/preview",
    "POST /api/v1/articles/labels",
    // The check digit; SCB itself is never asked from a copy.
    "POST /api/v1/company-register/company",
    "POST /api/v1/company-register/search",
    "POST /api/v1/configurator/:articleId/derive",
    "POST /api/v1/configurator/:articleId/evaluate",
    "POST /api/v1/costing/post-calculations/batch",
    "POST /api/v1/costing/post-calculations/batch/selection",
    "POST /api/v1/costing/pre-calculations/batch",
    "POST /api/v1/costing/pre-calculations/batch/selection",
    "POST /api/v1/delivery-time-check",
    "POST /api/v1/employees/:id/terminal-pin/verify",
    "POST /api/v1/imports/:entity/mapping",
    "POST /api/v1/imports/error-file",
    // Without `save`; pre-calculate needs a quantity and is tried below.
    "POST /api/v1/manufacturing-orders/:id/cost-calculations/post-calculate",
    "POST /api/v1/manufacturing-orders/:id/structure-orders/preview",
    "POST /api/v1/me/mail-text",
    "POST /api/v1/plugins/preview",
    "POST /api/v1/price-adjustments/preview",
    "POST /api/v1/purchase-orders/:id/change-supplier/preview",
    "POST /api/v1/purchase-orders/:id/receipts/labels",
    "POST /api/v1/purchase-orders/:id/receipts/pallet-card",
    "POST /api/v1/sales-orders/:id/change-customer/preview",
    "POST /api/v1/sales-orders/:id/markups/preview",
    "POST /api/v1/stock/batches/labels",
    "POST /api/v1/stock/locations/labels",
    "POST /api/v1/themes/validate",
    "POST /api/v1/week-schedules/preview",
  ];

  it("refuses every other route that is not a read, whoever asks", async () => {
    const changing = routes.flatMap((route) =>
      [route.method].flat().filter((method) => !["GET", "HEAD", "OPTIONS"].includes(method)).map((method) => ({ method, url: route.url }))
    );
    expect(changing.length).toBeGreaterThan(550);
    const through: string[] = [];
    for (const { method, url } of changing) {
      const answer = await call(method, url.replace(/:\w+/g, ID), {}, {});
      if (answer[0] === 403) expect({ method, url, answer }).toEqual({ method, url, answer: REFUSED });
      else through.push(`${method} ${url}`);
    }
    expect(through.sort()).toEqual([...LET_THROUGH].sort());
  });

  it("asks a route that only sometimes writes", async () => {
    const calculate = (body: object) => call("POST", `articles/${ID}/cost-calculations/pre-calculate`, body);
    expect((await calculate({ quantity: 1 }))[0]).toBe(404);
    expect(await calculate({ quantity: 1, save: true })).toEqual(REFUSED);
    expect(await call("POST", `manufacturing-orders/${ID}/cost-calculations/post-calculate`, { save: true })).toEqual(REFUSED);
  });

  // The ones the session check never sees, or sees another way.
  it("refuses in every scope", async () => {
    expect(await call("POST", "einvoice/webhook", {}, { "x-b2brouter-signature": "x" })).toEqual(REFUSED);
    expect(await call("POST", "oauth/token", { client_id: "x", client_secret: "y" }, {})).toEqual(REFUSED);
    expect(await call("POST", "quotes", {}, { authorization: "Bearer nagot" })).toEqual(REFUSED);
    expect(await call("PATCH", `articles/${ID}`, {}, { authorization: "Bearer nav_plg_nagot" })).toEqual(REFUSED);
    expect(await call("POST", "finns-inte", {})).toEqual(REFUSED);
    expect(await call("DELETE", "/finns-inte")).toEqual(REFUSED);
  });

  it("refuses the backup, also as a HEAD, and keeps the page around it", async () => {
    expect(await call("GET", "backup")).toEqual(REFUSED);
    expect((await call("HEAD", "backup"))[0]).toBe(403);
    expect((await call("GET", "backup/offsite"))[0]).toBe(200);
    expect((await call("GET", "storage"))[0]).toBe(200);
  });

  // Of the backups it only knows what was true then, and would say of today's
  // that they have stopped.
  it("warns of nothing about the backups", async () => {
    const checkedThen = { mode: "elsewhere", note: "Hyper Backup", checkedAt: "2026-01-01T12:00:00.000Z", checkedBy: "Anna" };
    await db.insert(systemSettings).values({ key: "offsite_backup", value: JSON.stringify(checkedThen) });
    expect(await call("GET", "backup/offsite")).toMatchObject([200, { findings: [{ key: "elsewhere" }] }]);
    expect(await call("GET", "alerts?kinds=offsite_backup")).toMatchObject([200, { groups: [{ kind: "offsite_backup", count: 0, error: false }] }]);
    await db.delete(systemSettings);
  });
});

describe("the session in an old copy", () => {
  it("has a cookie of its own and is not gawd's", async () => {
    expect(cookie).toMatch(/^gawd_kopia=./);
    const token = cookie.slice("gawd_kopia=".length);
    expect((await call("GET", "auth/me", undefined, { cookie: `session=${token}` }))[0]).toBe(401);
    // The browser sends both: gawd's, for the same host, does not matter.
    expect((await call("GET", "auth/me", undefined, { cookie: `session=gawds; ${cookie}` }))[0]).toBe(200);
    const out = await app.inject({ method: "POST", url: "/api/v1/auth/logout", headers: { cookie: `session=gawds; ${cookie}` } });
    expect(out.statusCode).toBe(204);
    expect(out.cookies.map((c) => [c.name, c.value])).toEqual([["gawd_kopia", ""]]);
  });

  it("only reads, without the copy's accounts being shown as such", async () => {
    expect(await call("GET", "auth/me")).toMatchObject([200, { role: "admin", readOnly: true }]);
    expect(await call("GET", "auth/users")).toMatchObject([200, [{ email: EMAIL, readOnly: false }]]);
  });

  it("fills in nothing that the copy did not have", async () => {
    expect((await call("GET", "bank-accounts"))[0]).toBe(200);
    expect((await call("GET", "bank-rules"))[0]).toBe(200);
    expect([await db.$count(bankAccounts), await db.$count(bankRules)]).toEqual([0, 0]);
  });

  it("keeps the workspace of the one who looks", async () => {
    expect(await call("PATCH", "me/settings", { density: "normal" })).toMatchObject([200, { density: "normal" }]);
    expect((await call("PUT", "me/open-tabs", { tabs: [], active: null }))[0]).toBe(200);
  });
});

it("has no exchange rate at once instead of asking for one", async () => {
  const fetched = vi.spyOn(globalThis, "fetch");
  try {
    expect(await call("GET", "exchange-rates?currency=EUR&date=2026-10-01")).toMatchObject([409, { code: "exchange-rate-unavailable" }]);
    expect(fetched).not.toHaveBeenCalled();
  } finally {
    fetched.mockRestore();
  }
});

it("does nothing by itself when it starts", async () => {
  const jobs = vi.spyOn(scheduler, "startScheduler");
  const kick = vi.spyOn(app.pluginDispatcher, "enableKick");
  const printed = vi.spyOn(console, "log").mockImplementation(() => {});
  await db.insert(systemSettings).values({ key: "smtp_password", value: "i klartext" });
  await db.delete(users);
  try {
    await sealSecretsAtStart(app, db, { fingerprint: "x", development: false } as never);
    await startBackgroundJobs(app).stop();
    await printSetupCode(app);
    expect([jobs, kick, printed].map((spy) => spy.mock.calls.length)).toEqual([0, 0, 0]);
    expect(await db.select().from(systemSettings)).toEqual([{ key: "smtp_password", value: "i klartext" }]);
  } finally {
    for (const spy of [jobs, kick, printed]) spy.mockRestore();
  }
});

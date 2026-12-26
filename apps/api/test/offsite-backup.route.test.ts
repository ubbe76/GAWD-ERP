import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, db, fiscalYears, permissionGroups, systemSettings, users, userSettings } from "@navet/db";
import type { AlertsResponse, OffsiteBackupStatus } from "@navet/shared";
import { buildApp } from "../src/app.js";
import { createAlertDigestRepository } from "../src/modules/alerts/repository/alert-digest.repository.js";
import { createAlertsRepository } from "../src/modules/alerts/repository/alerts.repository.js";
import { createAlertDigestService } from "../src/modules/alerts/service/alert-digest.service.js";
import { createAlertsService } from "../src/modules/alerts/service/alerts.service.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import type { OutgoingMail } from "../src/modules/mail/service/mail.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { OFFSITE_BACKUP_KEY } from "../src/modules/system/repository/offsite-backup.repository.js";

// System → Säkerhetskopiering, Utanför servern, through the real app: who gets
// in, what is stored and logged, and that the page and the alert say the same.
// Then the way from what is stored to the administrator's mail: whatever is
// there, somebody has to hear that there is no copy.

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const PASSWORD = "correcthorsebattery";
const PAGE = "/api/v1/backup/offsite";
const ELSEWHERE = `${PAGE}/elsewhere`;
const NOTE = "Hyper Backup till kontoret varje natt";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const TRUNCATE = sql`TRUNCATE alert_digest_runs, email_log, accounting_periods, fiscal_years, audit_log, user_settings, users CASCADE`;
const DELETE_GROUPS = sql`DELETE FROM permission_groups WHERE code LIKE 'KOP%'`;
const RESET = async () => {
  await db.execute(TRUNCATE);
  await db.execute(DELETE_GROUPS);
  await db.delete(systemSettings).where(eq(systemSettings.key, OFFSITE_BACKUP_KEY));
};

let app: ReturnType<typeof buildApp>;
beforeAll(async () => {
  app = buildApp();
  await app.ready();
});
beforeEach(RESET);
afterAll(async () => {
  await app.close();
  await RESET();
});

async function signedIn(email: string) {
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  return `session=${res.cookies.find((c) => c.name === "session")!.value}`;
}
async function admin(name = "Anna Ek") {
  const user = await authService.createUser({ email: `${crypto.randomUUID()}@example.com`, password: PASSWORD, name, role: "admin" });
  return { id: user.id, cookie: await signedIn(user.email) };
}
// Everything but admin.
async function office() {
  const permissions = ["artiklar", "inkop", "forsaljning", "tillverkning", "lager", "personal", "kvalitet", "ekonomi", "rapporter"];
  const [group] = await db.insert(permissionGroups).values({ code: `KOP${crypto.randomUUID().slice(0, 6)}`, name: "Kontor", permissions }).returning();
  const user = await authService.createUser({ email: `${crypto.randomUUID()}@example.com`, password: PASSWORD, name: "Bo", role: "user", permissionGroupId: group!.id });
  return { id: user.id, cookie: await signedIn(user.email) };
}

type Method = "GET" | "PUT" | "DELETE";
const call = (method: Method, url: string, cookie?: string, payload?: object) => app.inject({ method, url, payload, headers: cookie ? { cookie } : {} });
const store = (value: unknown) => db.insert(systemSettings).values({ key: OFFSITE_BACKUP_KEY, value: typeof value === "string" ? value : JSON.stringify(value) });
const stored = async () => (await db.select().from(systemSettings).where(eq(systemSettings.key, OFFSITE_BACKUP_KEY)))[0]?.value ?? null;

const seconds = (ms: number) => Math.floor(ms / 1000);
const scriptState = (lastCopyAt: number, now = Date.now()) => ({
  mode: "script",
  receivedAt: new Date(now).toISOString(),
  report: {
    version: 1,
    since: seconds(now - DAY),
    keep: { days: 30, months: 12 },
    targets: [{ name: "lager:Nav-ERP", lastCopyAt: seconds(lastCopyAt), lastAttemptAt: seconds(now), error: "Uppladdningen misslyckades" }],
    test: null,
    archives: [],
  },
});

describe("who gets in", () => {
  it("only an administrator", async () => {
    const everyone = { anonymous: undefined, office: (await office()).cookie, admin: (await admin()).cookie };
    const answers: Record<string, number[]> = {};
    for (const [who, cookie] of Object.entries(everyone)) {
      answers[who] = [
        (await call("GET", PAGE, cookie)).statusCode,
        (await call("PUT", ELSEWHERE, cookie, { note: NOTE })).statusCode,
        (await call("DELETE", ELSEWHERE, cookie)).statusCode,
      ];
    }
    expect(answers).toEqual({ anonymous: [401, 401, 401], office: [403, 403, 403], admin: [200, 200, 200] });
  });
});

describe("GET /backup/offsite", () => {
  it("gives what the script reported, and the closed years", async () => {
    const { cookie } = await admin();
    const empty = { receivedAt: null, keep: null, targets: [], test: null, years: [], elsewhere: null, findings: [] };
    expect((await call("GET", PAGE, cookie)).json()).toEqual({ ...empty, mode: "none" });

    const closedAt = new Date(Date.now() - 3 * DAY);
    await db.insert(fiscalYears).values([
      { label: "2025", startDate: "2025-01-01", endDate: "2025-12-31", status: "closed", closedAt },
      { label: "2026", startDate: "2026-01-01", endDate: "2026-12-31" },
    ]);
    const copied = Date.now() - HOUR;
    const state = scriptState(copied);
    await store(state);
    const status = (await call("GET", PAGE, cookie)).json() as OffsiteBackupStatus;
    expect(status).toEqual({
      ...empty,
      mode: "script",
      receivedAt: state.receivedAt,
      keep: { days: 30, months: 12 },
      targets: [
        {
          name: "lager:Nav-ERP",
          lastCopyAt: new Date(seconds(copied) * 1000).toISOString(),
          lastAttemptAt: new Date(state.report.targets[0]!.lastAttemptAt * 1000).toISOString(),
          error: "Uppladdningen misslyckades",
        },
      ],
      years: [{ label: "2025", closedAt: closedAt.toISOString(), archivedAt: null, missingOn: ["lager:Nav-ERP"] }],
      findings: [expect.objectContaining({ key: "year:2025-01-01", severity: "red", title: "Årsarkiv saknas för 2025" })],
    });

    // The alert says the same, in the same words, and leads to the page.
    const [group] = ((await app.inject({ url: "/api/v1/alerts?kinds=offsite_backup", headers: { cookie } })).json() as AlertsResponse).groups;
    expect(group).toMatchObject({ kind: "offsite_backup", severity: "red", count: 1, listHref: "/system/sakerhetskopiering", error: false });
    expect(group!.items).toEqual(
      status.findings.map((f) => ({ key: f.key, severity: f.severity, href: "/system/sakerhetskopiering", primary: f.title, secondary: f.text, date: f.date }))
    );
  });
});

describe("Den sköts på annat sätt", () => {
  it("replaces what the script said, with who and when, and is confirmed by the same call", async () => {
    const { id, cookie } = await admin();
    await store(scriptState(Date.now() - 10 * DAY));
    const before = Date.now();
    const res = await call("PUT", ELSEWHERE, cookie, { note: `  ${NOTE}\n` });
    expect(res.statusCode).toBe(200);
    const status = res.json() as OffsiteBackupStatus;
    expect(status).toEqual({
      mode: "elsewhere",
      receivedAt: null,
      keep: null,
      targets: [],
      test: null,
      years: [],
      elsewhere: { note: NOTE, checkedAt: expect.any(String), checkedBy: "Anna Ek" },
      findings: [],
    });
    const checkedAt = status.elsewhere!.checkedAt;
    expect(Date.parse(checkedAt)).toBeGreaterThanOrEqual(before);
    expect(JSON.parse((await stored())!)).toEqual({ mode: "elsewhere", note: NOTE, checkedAt, checkedBy: "Anna Ek" });

    const other = await admin("Bo Ny");
    const again = (await call("PUT", ELSEWHERE, other.cookie, { note: "Kopieras till en disk hemma" })).json() as OffsiteBackupStatus;
    expect(again.elsewhere).toMatchObject({ note: "Kopieras till en disk hemma", checkedBy: "Bo Ny" });
    expect(Date.parse(again.elsewhere!.checkedAt)).toBeGreaterThan(Date.parse(checkedAt));

    const log = await db.select().from(auditLog).where(eq(auditLog.entityType, "offsite_backup")).orderBy(auditLog.createdAt);
    expect(log.map((e) => [e.action, e.detail, e.userId])).toEqual([
      ["handled_elsewhere", { note: NOTE }, id],
      ["handled_elsewhere", { note: "Kopieras till en disk hemma" }, other.id],
    ]);
  });

  it("asks how, in at most 200 characters", async () => {
    const { cookie } = await admin();
    for (const payload of [{}, { note: "" }, { note: "  \n" }, { note: "x".repeat(201) }, { note: 5 }, { note: NOTE, checkedAt: "2030-01-01" }]) {
      const res = await call("PUT", ELSEWHERE, cookie, payload);
      expect([res.statusCode, res.json().code]).toEqual([400, "validation-failed"]);
    }
    expect(await stored()).toBeNull();
    expect((await call("PUT", ELSEWHERE, cookie, { note: ` ${"x".repeat(200)} ` })).statusCode).toBe(200);
  });

  it("is taken away again, but never the script's report", async () => {
    const { id, cookie } = await admin();
    const refused = async () => {
      const res = await call("DELETE", ELSEWHERE, cookie);
      expect([res.statusCode, res.json().code]).toEqual([409, "offsite-not-elsewhere"]);
    };
    await refused();
    await call("PUT", ELSEWHERE, cookie, { note: NOTE });
    const res = await call("DELETE", ELSEWHERE, cookie);
    expect([res.statusCode, res.json().mode]).toEqual([200, "none"]);
    expect(await stored()).toBeNull();
    await refused();

    const state = scriptState(Date.now());
    await store(state);
    await refused();
    expect(JSON.parse((await stored())!)).toEqual(state);
    const log = await db.select().from(auditLog).where(eq(auditLog.action, "handled_elsewhere_removed"));
    expect(log.map((e) => [e.entityType, e.detail, e.userId])).toEqual([["offsite_backup", { note: NOTE }, id]]);
  });
});

describe("the daily digest", () => {
  // Monday 08.00 in Sweden.
  const now = new Date("2030-03-04T07:00:00Z");
  const alerts = createAlertsService({
    repo: createAlertsRepository(db),
    planning: { requirementProposals: async () => [], orderPlanSummaries: async () => new Map(), deliveryRiskOrders: async () => [] },
    settings: { supplierInvoiceDays: async () => 7, quoteFollowupDays: async () => 7, batchExpiryDays: async () => 30, leasingDays: async () => 30, calibrationDays: async () => 30 },
    today: () => "2030-03-04",
    now: () => now,
    log: (msg) => logged.push(msg),
  });
  const mails: OutgoingMail[] = [];
  const logged: string[] = [];
  const digest = createAlertDigestService({
    repo: createAlertDigestRepository(db),
    alerts,
    mail: {
      sendMail: async (mail) => {
        mails.push(mail);
        return { id: null as unknown as string };
      },
    },
    settings: { smtpConfigured: async () => true, digestSettings: async () => ({ digestTime: "07:00", publicBaseUrl: "https://gawd.example" }) },
    now: () => now,
    log: (msg) => logged.push(msg),
  });

  // An administrator who gets the digest, and has chosen another kind.
  beforeEach(async () => {
    mails.length = 0;
    logged.length = 0;
    const [user] = await db
      .insert(users)
      .values({ email: "anna@example.com", passwordHash: "x", name: "Anna Ek", role: "admin", createdAt: new Date(now.getTime() - 8 * DAY) })
      .returning();
    await db.insert(userSettings).values([
      { userId: user!.id, key: "alert_digest", value: "true" },
      { userId: user!.id, key: "alert_digest_kinds", value: '["email_failed"]' },
    ]);
  });

  const good = scriptState(now.getTime() - HOUR, now.getTime());
  it.each([
    ["nothing", null],
    ["half a report", JSON.stringify(good).slice(0, -20)],
    ["no JSON", "läge"],
    ["an empty text", ""],
    ["null", "null"],
    ["a list", "[]"],
    ["a report from a newer gawd", JSON.stringify({ ...good, report: { ...good.report, version: 2 } })],
    ["another mode", '{"mode":"molnet"}'],
    ["a storage that has lost its times", JSON.stringify({ ...good, report: { ...good.report, targets: [{ name: "lager:Nav-ERP" }] } })],
  ])("tells about the missing copy, once, with %s stored", async (_what, value) => {
    if (value !== null) await store(value);
    await digest.runDigestIfDue();
    await digest.runDigestIfDue();
    expect(logged).toEqual([]);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: "anna@example.com", subject: "gawd: 1 sak att bevaka — måndag 4 mars" });
    expect(mails[0]!.message).toContain(
      "Säkerhetskopia utanför servern att åtgärda (1)\n- gawd känner inte till någon säkerhetskopia utanför servern — Brinner servern eller blir den stulen är allt borta, även bokföringen."
    );
    expect(mails[0]!.message).toContain("https://gawd.example/system/sakerhetskopiering");
  });

  it("is quiet when the copy is as it should be", async () => {
    await store(good);
    const { outcomes } = await digest.runDigestIfDue();
    expect(outcomes).toMatchObject([{ status: "empty", alertCount: 0 }]);
    expect(mails).toEqual([]);
  });
});

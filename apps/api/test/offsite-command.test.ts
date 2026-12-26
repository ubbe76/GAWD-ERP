import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { customers, db, fiscalYears, salesOrders, systemSettings, users, verifications, verificationSeries } from "@navet/db";
import { OFFSITE_BACKUP_KEY } from "../src/modules/system/repository/offsite-backup.repository.js";
import type { OffsiteState } from "../src/modules/system/service/offsite-backup.js";
import { NOT_GOOD_EXIT, offsiteCommand, type OffsiteCommandDeps } from "../src/modules/system/service/offsite-command.js";
import { createExtraDatabase, dropExtraDatabase, extraDatabase, extraDatabaseUrl, inDatabase, NEWEST_MIGRATION, withDb } from "./helpers/extra-databases.js";

// dist/extern-kopia.js: what the scripts on the server ask gawd and tell it.
// The databases are real ones. A prov that says yes to a copy without the
// books is worse than none: nobody looks at it again.

const API = fileURLToPath(new URL("..", import.meta.url));
const MIGRATIONS = fileURLToPath(new URL("../../../packages/db/drizzle", import.meta.url));
const NOW = new Date("2026-12-26T07:00:00Z");
const own = extraDatabase("egen");
const copy = extraDatabase("prov");

const TRUNCATE = sql`TRUNCATE verification_rows, verifications, verification_counters, verification_series, accounting_periods, fiscal_years, sales_order_rows, sales_orders, customers, articles, audit_log, users CASCADE`;
const RESET = async () => {
  await db.execute(TRUNCATE);
  await db.delete(systemSettings).where(eq(systemSettings.key, OFFSITE_BACKUP_KEY));
};
beforeEach(RESET);
afterAll(async () => {
  await RESET();
  for (const database of [own, copy]) await dropExtraDatabase(database);
});

async function run(args: string[], over: Partial<OffsiteCommandDeps> = {}) {
  const said: string[] = [];
  const result = await offsiteCommand(args, {
    db,
    databaseUrl: extraDatabaseUrl(own),
    copyUrl: extraDatabaseUrl(copy),
    migrationsFolder: MIGRATIONS,
    readInput: () => Promise.reject(new Error("stdin is not read")),
    now: () => NOW,
    say: (line) => said.push(line),
    ...over,
  });
  return { ...result, said: said.join("\n") };
}

// The entry itself, in a process of its own: what a script gets.
function spawned(args: string[], input: string, env: Record<string, string> = {}) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "src/cli/extern-kopia.ts", ...args], {
      cwd: API,
      // As in the container the script makes: nothing but the addresses.
      env: { PATH: process.env.PATH, DATABASE_URL: process.env.DATABASE_URL, NODE_ENV: "production", ...env },
    });
    let [stdout, stderr] = ["", ""];
    child.stdout.on("data", (c) => (stdout += c));
    child.stderr.on("data", (c) => (stderr += c));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(input);
  });
}

const stored = async (): Promise<OffsiteState | null> => {
  const [row] = await db.select().from(systemSettings).where(eq(systemSettings.key, OFFSITE_BACKUP_KEY));
  return row ? (JSON.parse(row.value) as OffsiteState) : null;
};
const store = (state: unknown) => db.insert(systemSettings).values({ key: OFFSITE_BACKUP_KEY, value: typeof state === "string" ? state : JSON.stringify(state) });

const seconds = (at: string) => Date.parse(at) / 1000;
const reportWith = (...targets: string[]) => ["version\t1", `sedan\t${seconds("2026-12-01T10:00:00Z")}`, "behall\t30\t12", ...targets, ""].join("\n");
const COPIED = `mal\tlager:Nav-ERP\t${seconds("2026-12-26T02:16:00Z")}\t${seconds("2026-12-26T02:16:00Z")}\t`;
const FAILED = `mal\themma:kopior\t-\t${seconds("2026-12-26T02:16:00Z")}\tUppladdningen misslyckades`;

describe("ar", () => {
  it("gives the closed years, oldest first, with when they were closed", async () => {
    await db.insert(fiscalYears).values([
      { label: "2026/2027", startDate: "2026-05-01", endDate: "2027-04-30" },
      { label: "2026 förkortat", startDate: "2026-01-01", endDate: "2026-04-30", status: "closed", closedAt: new Date("2026-09-01T10:00:59.900Z") },
      { label: "2025", startDate: "2025-01-01", endDate: "2025-12-31", status: "closed", closedAt: new Date("2026-05-20T08:30:00Z") },
    ]);
    expect(await run(["ar"])).toEqual({
      code: 0,
      stdout: `2025\t20250101\t20251231\t${seconds("2026-05-20T08:30:00Z")}\n2026 förkortat\t20260101\t20260430\t${seconds("2026-09-01T10:00:59Z")}\n`,
      said: "",
    });
  });

  it("gives nothing when no year is closed", async () => {
    await db.insert(fiscalYears).values({ label: "2026", startDate: "2026-01-01", endDate: "2026-12-31" });
    expect(await run(["ar"])).toEqual({ code: 0, stdout: "", said: "" });
  });
});

describe("rapport", () => {
  const report = (text: string) => run(["rapport"], { readInput: async () => text });
  const elsewhere = (checkedAt: string) => ({ mode: "elsewhere", note: "Hyper Backup till kontoret", checkedAt, checkedBy: "Anna Ek" });

  it("keeps the whole report, in place of the one before", async () => {
    expect(await report(reportWith(COPIED))).toEqual({ code: 0, stdout: "", said: "" });
    expect(await stored()).toMatchObject({ mode: "script", receivedAt: NOW.toISOString(), report: { targets: [{ name: "lager:Nav-ERP" }] } });
    expect((await report(reportWith(FAILED))).code).toBe(0);
    expect(await stored()).toMatchObject({ report: { targets: [{ name: "hemma:kopior", lastCopyAt: null, error: "Uppladdningen misslyckades" }] } });
  });

  it("writes nothing for a report it cannot read, and says why", async () => {
    await report(reportWith(COPIED));
    const before = await stored();
    for (const [text, why] of [
      ["", "Den börjar inte med sin version."],
      [reportWith(COPIED).slice(0, -1), "Den sista raden är inte hel."],
      ["version\t2\n", "Den har version 2, och den här versionen av gawd kan bara läsa version 1."],
      [reportWith(COPIED, "mal\tx"), "Rad 5 går inte att förstå."],
      [reportWith(), "Det finns ingen rad om någon lagring."],
    ] as const) {
      expect(await report(text)).toEqual({ code: 1, stdout: "", said: `Rapporten är inte sparad. ${why}` });
      expect(await stored()).toEqual(before);
    }
  });

  // The script is still there and still fails, every night. Somebody has said
  // that the copy is made in another way.
  it("does not disturb \"sköts på annat sätt\" while no copy of its own gets through", async () => {
    const state = elsewhere("2026-12-26T02:16:00.000Z");
    await store(state);
    // One copy, from the very moment it was confirmed: not newer.
    for (const text of [reportWith(FAILED), reportWith(FAILED, COPIED)]) {
      expect(await report(text)).toEqual({ code: 0, stdout: "", said: expect.stringMatching(/^Rapporten är inte sparad: .* sköts på annat sätt/) });
      expect(await stored()).toEqual(state);
    }
  });

  it("takes over again as soon as one copy has got through", async () => {
    await store(elsewhere("2026-12-26T02:15:59.000Z"));
    expect(await report(reportWith(FAILED, COPIED))).toEqual({ code: 0, stdout: "", said: "" });
    expect(await stored()).toMatchObject({ mode: "script", report: { targets: [{ name: "hemma:kopior" }, { name: "lager:Nav-ERP" }] } });
  });

  it("replaces what cannot be read", async () => {
    await store("{");
    expect((await report(reportWith(FAILED))).code).toBe(0);
    expect(await stored()).toMatchObject({ mode: "script" });
  });
});

describe("status", () => {
  const user = (createdAt: string) => db.insert(users).values({ email: "anna@example.com", passwordHash: "x", name: "Anna Ek", createdAt: new Date(createdAt) });

  it("gives one line per storage, or per thing that is wrong", async () => {
    await run(["rapport"], { readInput: async () => reportWith(COPIED) });
    expect(await run(["status"])).toEqual({ code: 0, stdout: "ok\tSenaste säkerhetskopia utanför servern: 2026-12-26 kl. 03.16 (lager:Nav-ERP)\n", said: "" });
    await run(["rapport"], { readInput: async () => reportWith(COPIED, FAILED) });
    expect((await run(["status"])).stdout).toBe(
      "varning\tIngen säkerhetskopia har kommit fram till hemma:kopior. Uppladdningen misslyckades. gawd försöker igen varje natt. Prova nu: sudo gawd extern kopia\n"
    );
  });

  it("is silent the first week and then says that there is no copy", async () => {
    await user("2026-12-19T07:00:00Z");
    expect(await run(["status"])).toEqual({ code: 0, stdout: "", said: "" });
    await db.update(users).set({ createdAt: new Date("2026-12-19T06:59:59Z") });
    expect((await run(["status"])).stdout).toMatch(/^varning\tgawd känner inte till någon säkerhetskopia utanför servern\. Brinner servern [^\n]*\n$/);
  });

  it("keeps a note on its line", async () => {
    await store({ mode: "elsewhere", note: "Hyper\tBackup\ntill kontoret", checkedAt: "2026-12-25T07:00:00.000Z", checkedBy: "Anna Ek" });
    expect((await run(["status"])).stdout).toBe("ok\tSäkerhetskopian utanför servern sköts på annat sätt (Hyper Backup till kontoret), kontrollerad 2026-12-25 av Anna Ek\n");
  });
});

describe("prov", () => {
  // When the copy was taken, and ten minutes before that.
  const TAKEN = "2026-12-26T02:15:00Z";
  const EPOCH = String(seconds(TAKEN));
  const LIMIT = "2026-12-26T02:05:00Z";

  // A company's books, the same rows in both databases. bookedAt: one booked
  // verifikat each.
  async function fill(database: string, bookedAt: string[]) {
    await createExtraDatabase(database);
    await withDb(database, async (other) => {
      const [year] = await other.insert(fiscalYears).values({ label: "2026", startDate: "2026-01-01", endDate: "2026-12-31" }).returning();
      const [series] = await other.insert(verificationSeries).values({ code: "PROV", name: "Prov" }).returning();
      const verifikat = (number: number | null, at: string | null) => ({
        seriesId: series!.id,
        fiscalYearId: year!.id,
        verificationNumber: number,
        // The date is not when it was booked.
        date: "2026-01-02",
        description: "Prov",
        status: at === null ? ("draft" as const) : ("booked" as const),
        bookedAt: at === null ? null : new Date(at),
      });
      await other.transaction(async (tx) => {
        // The trigger (0095) sets booked_at to now. A copy is read in before
        // its triggers are made, and keeps the times it has.
        await tx.execute(sql`SET LOCAL session_replication_role = replica`);
        await tx.insert(verifications).values([verifikat(null, null), ...bookedAt.map((at, i) => verifikat(i + 1, at))]);
      });
    });
  }
  const OLD = ["2026-11-01T09:00:00Z", "2026-12-24T09:00:00Z"];

  it("says what is in a copy that is good, with one of a thing as one", async () => {
    await fill(own, OLD);
    await fill(copy, OLD);
    expect(await run(["prov", EPOCH])).toEqual({
      code: 0,
      stdout: "Kopian har 0 artiklar, 0 kundordrar och 2 bokförda verifikat, senast PROV-2026-2.\n",
      said: "",
    });

    await withDb(copy, async (other) => {
      await other.execute(sql`insert into articles (article_number, name, type, unit_id) select 'P-' || n, 'Plåt', 'purchased', (select id from units order by code limit 1) from generate_series(1, 1234) n`);
      const [customer] = await other.insert(customers).values({ customerNumber: "K1", name: "Kund AB" }).returning();
      const order = (orderNumber: string, status: "quote" | "lost" | "ordered" | "cancelled" | "confirmed", quoteNumber: string | null) => ({ orderNumber, status, quoteNumber, customerId: customer!.id });
      await other.insert(salesOrders).values([
        order("OF-1", "quote", "OF-1"),
        order("OF-2", "lost", "OF-2"),
        order("OF-3", "ordered", "OF-3"),
        order("OF-4", "cancelled", "OF-4"),
        order("KO-1", "confirmed", null),
      ]);
    });
    expect((await run(["prov", EPOCH])).stdout).toBe("Kopian har 1 234 artiklar, 1 kundorder och 2 bokförda verifikat, senast PROV-2026-2.\n");
  });

  it("says so when nothing is booked yet", async () => {
    await fill(own, []);
    await fill(copy, []);
    expect(await run(["prov", EPOCH])).toEqual({ code: 0, stdout: "Kopian har 0 artiklar, 0 kundordrar och 0 bokförda verifikat.\n", said: "" });
  });

  it("refuses a copy without a verifikat that was booked more than ten minutes before it was taken", async () => {
    await fill(copy, OLD);
    // Booked exactly ten minutes before, and while the copy was made.
    await fill(own, [...OLD, LIMIT, TAKEN, "2026-12-26T06:00:00Z"]);
    expect((await run(["prov", EPOCH])).code).toBe(0);
    await fill(own, [...OLD, "2026-12-26T02:04:59.999Z"]);
    expect(await run(["prov", EPOCH])).toEqual({
      code: NOT_GOOD_EXIT,
      stdout: "Kopian saknar verifikat: 3 var bokförda när den togs, men den har bara 2.\n",
      said: "",
    });
  });

  it("does not count what the copy has from later in the place of what it lacks", async () => {
    await fill(own, OLD);
    await fill(copy, [OLD[0]!, TAKEN, TAKEN]);
    expect(await run(["prov", EPOCH])).toMatchObject({ code: NOT_GOOD_EXIT, stdout: expect.stringContaining("bara 1.") });
  });

  it("takes a copy with more than the database has", async () => {
    // After a restore the copies from before it have more.
    await fill(own, [OLD[0]!]);
    await fill(copy, OLD);
    expect((await run(["prov", EPOCH])).code).toBe(0);
  });

  it("refuses what is not gawd's, is empty or is damaged, by the rule of gawd återställ", async () => {
    await fill(own, OLD);
    await createExtraDatabase(copy, "empty");
    expect(await run(["prov", EPOCH])).toEqual({ code: NOT_GOOD_EXIT, stdout: "Kopian är tom.\n", said: "" });
    await inDatabase(copy, (s) => s`create table orders (id int)`);
    expect(await run(["prov", EPOCH])).toEqual({ code: NOT_GOOD_EXIT, stdout: "Kopian kommer inte från gawd.\n", said: "" });

    await fill(copy, OLD);
    await inDatabase(copy, (s) => s`drop table verifications cascade`);
    expect(await run(["prov", EPOCH])).toMatchObject({ code: NOT_GOOD_EXIT, stdout: expect.stringMatching(/^Kopian är skadad: .*verifications.*\.\n$/) });
  });

  // Not the copy's fault, so it must never become a failed test.
  it("cannot tell for a copy from a newer version, or without an answer from Postgres", async () => {
    await fill(own, OLD);
    await fill(copy, OLD);
    await inDatabase(copy, (s) => s`insert into drizzle.__drizzle_migrations (hash, created_at) values ('nyare', ${NEWEST_MIGRATION + 1})`);
    expect(await run(["prov", EPOCH])).toEqual({ code: 1, stdout: "", said: expect.stringMatching(/^Kopian kommer från en nyare version av gawd/) });

    const nowhere = new URL(extraDatabaseUrl(copy));
    nowhere.port = "1";
    await expect(run(["prov", EPOCH], { copyUrl: nowhere.toString() })).rejects.toThrow();
    await expect(run(["prov", EPOCH], { copyUrl: extraDatabaseUrl(`${copy}_finns_inte`) })).rejects.toThrow(/does not exist/);
    await fill(copy, OLD);
    await expect(run(["prov", EPOCH], { databaseUrl: nowhere.toString() })).rejects.toThrow();
  });

  it("is never made against the database itself", async () => {
    await fill(own, OLD);
    for (const copyUrl of [undefined, "", extraDatabaseUrl(own)]) {
      expect(await run(["prov", EPOCH], { copyUrl })).toEqual({ code: 1, stdout: "", said: "PROV_DATABASE_URL ska peka på databasen som kopian är inläst i." });
    }
  });

  it("changes nothing in either", async () => {
    await fill(own, OLD);
    await fill(copy, OLD);
    const written = (database: string) =>
      inDatabase(database, async (s) => (await s`select sum(n_tup_ins + n_tup_upd + n_tup_del)::int as n, (select pg_current_xact_id_if_assigned()) as x from pg_stat_user_tables`)[0]!.n);
    const before = [await written(own), await written(copy)];
    await run(["prov", EPOCH]);
    expect([await written(own), await written(copy)]).toEqual(before);
  });
});

it("explains itself when it is called wrong", async () => {
  for (const args of [[], ["år"], ["ar", "2025"], ["rapport", "x"], ["status", "x"], ["prov"], ["prov", "i natt"], ["prov", "0"], ["prov", "1", "2"]]) {
    expect({ args, ...(await run(args)) }).toEqual({ args, code: 1, stdout: "", said: expect.stringContaining("Användning:") });
  }
});

// Without SECRETS_KEY or JWT_SECRET, and without the server.
describe("the program itself", () => {
  it("reads the report on stdin, and gives only data on stdout", async () => {
    const now = Math.floor(Date.now() / 1000);
    const text = ["version\t1", `sedan\t${now}`, "behall\t30\t12", `mal\tlager:Åkes\t${now}\t${now}\t`, ""].join("\n");
    expect(await spawned(["rapport"], text)).toEqual({ code: 0, stdout: "", stderr: "" });
    expect(await stored()).toMatchObject({ mode: "script", report: { targets: [{ name: "lager:Åkes" }] } });
    expect(await spawned(["status"], "")).toEqual({
      code: 0,
      stdout: expect.stringMatching(/^ok\tSenaste säkerhetskopia utanför servern: \d{4}-\d\d-\d\d kl\. \d\d\.\d\d \(lager:Åkes\)\n$/),
      stderr: "",
    });
    expect(await spawned(["rapport"], text.slice(0, -5))).toMatchObject({ code: 1, stdout: "", stderr: expect.stringContaining("Rapporten är inte sparad.") });
  }, 60_000);

  it("compares PROV_DATABASE_URL with DATABASE_URL", async () => {
    await createExtraDatabase(own);
    await createExtraDatabase(copy);
    const env = { DATABASE_URL: extraDatabaseUrl(own), PROV_DATABASE_URL: extraDatabaseUrl(copy) };
    expect(await spawned(["prov", "1766715300"], "", env)).toEqual({ code: 0, stdout: "Kopian har 0 artiklar, 0 kundordrar och 0 bokförda verifikat.\n", stderr: "" });
    expect(await spawned(["prov", "1766715300"], "", { ...env, PROV_DATABASE_URL: "" })).toMatchObject({ code: 1, stdout: "" });
  }, 60_000);
});

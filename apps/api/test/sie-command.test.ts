import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createVerificationSchema } from "@navet/shared";
import { companyInfo, db, fiscalYears } from "@navet/db";
import { buildApp } from "../src/app.js";
import { createEconomyRepository } from "../src/modules/economy/repository/economy.repository.js";
import { BAS_STANDARD_ACCOUNTS } from "../src/modules/economy/service/bas-accounts.js";
import { createEconomyService } from "../src/modules/economy/service/economy.service.js";
import { NO_SUCH_YEAR_EXIT, sieCommand } from "../src/modules/economy/service/sie-command.js";
import { decodeCp437, encodeCp437 } from "../src/modules/economy/service/sie-encoding.js";
import { createExtraDatabase, dropExtraDatabase, extraDatabase, withDb } from "./helpers/extra-databases.js";
import { readScript } from "./helpers/installation-scripts.js";
import { parsed } from "./helpers/parsed.js";

// dist/sie.js: the yearly archive's SIE file, kept for years and opened when
// the system it came from may be gone. It has to be the file Ekonomi → SIE
// gives, byte for byte, and to come out of the process unharmed.

const API = fileURLToPath(new URL("..", import.meta.url));
const TRUNCATE = sql`TRUNCATE vat_settlements, verification_rows, verifications, verification_counters, verification_series, accounting_periods, fiscal_years, accounts, posting_rules, article_groups, audit_log, users CASCADE`;
const NAME = "Åkes Öl & Äpplen AB";
const PASSWORD = "ett-tillräckligt-långt-lösenord";
const YEARS = [
  { label: "2025", startDate: "2025-01-01", endDate: "2025-12-31" },
  { label: "2026", startDate: "2026-01-01", endDate: "2026-04-30" },
  { label: "2026/2027", startDate: "2026-05-01", endDate: "2027-04-30" },
];
const other = extraDatabase("sie");

let savedName = "";
const fromRoute = new Map<string, Buffer>();

async function run(args: string[], database = db) {
  const said: string[] = [];
  const result = await sieCommand(args, { db: database, say: (line) => said.push(line) });
  return { ...result, stdout: Buffer.from(result.stdout), said: said.join("\n") };
}

// The entry itself, in a process of its own: what a script gets.
function spawned(args: string[]) {
  return new Promise<{ code: number | null; stdout: Buffer; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "src/cli/sie.ts", ...args], { cwd: API, env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (c: Buffer) => out.push(c));
    child.stderr.on("data", (c: Buffer) => err.push(c));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout: Buffer.concat(out), stderr: Buffer.concat(err).toString() }));
  });
}

// #GEN holds the day and who made the file.
const withoutSignature = (file: Buffer) => file.toString("latin1").replace(/^#GEN .*\r\n/m, "");

beforeAll(async () => {
  await db.execute(TRUNCATE);
  savedName = (await db.select({ name: companyInfo.name }).from(companyInfo))[0]!.name;
  await db.update(companyInfo).set({ name: NAME });

  const app = buildApp();
  try {
    await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: "anna@example.com", password: PASSWORD, name: "Anna Ågren", setupCode: app.setup.code.code },
    });
    const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email: "anna@example.com", password: PASSWORD } });
    const cookie = `${login.cookies[0]!.name}=${login.cookies[0]!.value}`;
    const user = login.json() as { id: string };

    const repo = createEconomyRepository(db);
    const economy = createEconomyService(repo, { log: async () => {} });
    const years = [];
    for (const year of YEARS) years.push(await economy.createFiscalYear(year));
    await repo.seedAccounts(BAS_STANDARD_ACCOUNTS);
    // More than a pipe holds at once (64 kB): a process that ends too soon
    // would cut the file.
    await db.execute(sql`insert into accounts (number, name) select n::text, 'Långt kontonamn för att filen ska bli stor nog' from generate_series(1000, 2999) n on conflict do nothing`);
    const series = (await repo.findSeriesByCode("A")) ?? (await economy.createSeries({ code: "A", name: "Manuella verifikat" }));
    const book = async (date: string, description: string, amount: number) => {
      const [bank, equity] = await Promise.all(["1930", "2081"].map((number) => repo.findAccountByNumber(number)));
      const rows = [
        { accountId: bank!.id, debit: amount, credit: 0 },
        { accountId: equity!.id, debit: 0, credit: amount },
      ];
      const draft = await economy.createVerification(parsed(createVerificationSchema, { seriesId: series.id, date, description, rows }), user.id);
      await economy.book(draft.id, user.id);
    };
    await book("2025-03-01", "Insättning första året", 1000);
    await book("2026-03-01", "Insättning förkortat år", 200);
    await book("2026-07-01", "Köp av råvara på Öland", 50.5);

    for (const { id, label } of years) {
      const res = await app.inject({ method: "GET", url: `/api/v1/sie/export?fiscalYearId=${id}`, headers: { cookie } });
      expect(res.statusCode).toBe(200);
      fromRoute.set(label, res.rawPayload);
    }
  } finally {
    await app.close();
  }
}, 60_000);

afterAll(async () => {
  await dropExtraDatabase(other);
  await db.update(companyInfo).set({ name: savedName });
  await db.execute(TRUNCATE);
});

describe("sie.js", () => {
  it.each(YEARS.map((year) => year.label))("gives the file Ekonomi → SIE gives for %s, but for who made it", async (label) => {
    const { code, stdout, said } = await run([label]);
    expect({ code, said }).toEqual({ code: 0, said: `SIE-filen är ${stdout.length} byte.` });
    const expected = fromRoute.get(label)!;
    expect(withoutSignature(stdout)).toBe(withoutSignature(expected));
    expect(withoutSignature(expected).length).toBeLessThan(expected.length);
    expect(decodeCp437(stdout)).toMatch(/^#GEN \d{8} gawd\r$/m);
  });

  it("gives a broken year its own figures and the year before's", async () => {
    const text = decodeCp437((await run(["2026/2027"])).stdout);
    expect(text).toContain("#RAR 0 20260501 20270430\r\n#RAR -1 20260101 20260430\r\n");
    expect(text).toContain('"Köp av råvara på Öland"');
    expect(text).not.toContain('"Insättning förkortat år"');
    expect(text).toContain("#UB 0 1930 1250.5");
    expect(text).toContain("#UB -1 1930 1200");
  });

  it("comes whole through stdout, å ä ö in CP437, and nothing else does", async () => {
    const { code, stdout, stderr } = await spawned(["2026/2027"]);
    // The script takes the file for whole by this line.
    expect({ code, stderr }).toEqual({ code: 0, stderr: `SIE-filen är ${stdout.length} byte.\n` });
    expect(readScript("offsite-backup.sh")).toContain('"SIE-filen är $(wc -c < "$1") byte."');
    expect(stdout.length).toBeGreaterThan(100_000);
    expect(withoutSignature(stdout)).toBe(withoutSignature(fromRoute.get("2026/2027")!));
    expect(stdout.includes(Buffer.concat([Buffer.from('#FNAMN "'), encodeCp437(NAME)]))).toBe(true);
    // Å Ö Ä in CP437, one byte each.
    expect([...encodeCp437("ÅÖÄ")]).toEqual([0x8f, 0x99, 0x8e]);
  }, 60_000);

  it("exits 3 for a year that does not exist and lists the ones that do", async () => {
    const { code, stdout, stderr } = await spawned(["2027"]);
    expect({ code, stdout: stdout.length, stderr }).toEqual({
      code: NO_SUCH_YEAR_EXIT,
      stdout: 0,
      stderr: "Räkenskapsåret 2027 finns inte. De som finns: 2025, 2026, 2026/2027.\n",
    });
    await createExtraDatabase(other);
    await withDb(other, async (empty) => expect(await run(["2026"], empty)).toMatchObject({ code: NO_SUCH_YEAR_EXIT, said: "Det finns inga räkenskapsår." }));
  }, 60_000);

  // The night's run gets the names from extern-kopia.js ar, and the person from
  // a warning: both have every run of blanks as one space.
  it("knows a year whose name has other blanks, as long as it can only be one", async () => {
    await createExtraDatabase(other);
    await withDb(other, async (blanks) => {
      const labels = ["2025  kort", "2026\u00a0kort", "2026  kort", "2027 kort", "2027  kort"];
      for (const [i, label] of labels.entries()) {
        await blanks.insert(fiscalYears).values({ label, startDate: `${2001 + i}-01-01`, endDate: `${2001 + i}-12-31` });
      }
      const days = async (label: string) => {
        const { code, stdout } = await run([label], blanks);
        return code === 0 ? /#RAR 0 (\d{8})/.exec(decodeCp437(stdout))![1] : code;
      };
      expect(await days("2025 kort")).toBe("20010101");
      expect(await days("2025\u00a0kort")).toBe("20010101");
      // Its own name always comes first.
      expect(await days("2027 kort")).toBe("20040101");
      expect(await days("2026 kort")).toBe(NO_SUCH_YEAR_EXIT);
      expect(await days("2025kort")).toBe(NO_SUCH_YEAR_EXIT);
    });
  }, 60_000);

  it("only reads, all of it from one moment, and does not migrate a database that is older than the program", async () => {
    const transaction = vi.spyOn(db, "transaction");
    await run(["2026"]);
    expect(transaction.mock.calls.map(([, config]) => config)).toEqual([{ isolationLevel: "repeatable read", accessMode: "read only" }]);
    transaction.mockRestore();

    await createExtraDatabase(other, "empty");
    await withDb(other, async (unmigrated) => {
      const { code, stdout, said } = await run(["2026"], unmigrated);
      expect({ code, size: stdout.length }).toEqual({ code: 1, size: 0 });
      expect(said).toContain("annan version av gawd");
      expect(await unmigrated.execute(sql`select 1 from pg_tables where schemaname = 'public'`)).toHaveLength(0);
    });
  });

  it("explains itself when it is called wrong", async () => {
    for (const args of [[], [""], ["2026", "2027"]]) {
      expect(await run(args)).toMatchObject({ code: 1, said: expect.stringContaining("Användning:") });
    }
  });

  // An installation with ready-built images has no node on the server, and a
  // script there must never sign itself in with the server's own key.
  it("is the only way the archive gets its file", () => {
    const file = (path: string) => new URL(`../../../${path}`, import.meta.url);
    expect(existsSync(file("scripts/lib/export-sie.sh"))).toBe(false);
    for (const path of [".env.example", "docker-compose.yml", "README.md", "docs/manual/drift-utveckling.md", "scripts/offsite-backup.sh"]) {
      expect(readFileSync(file(path), "utf8"), path).not.toContain("export-sie");
    }
    expect(readFileSync(file("scripts/offsite-backup.sh"), "utf8")).not.toMatch(/JWT_SECRET|curl/);
  });
});

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createVerificationSchema } from "@navet/shared";
import { companyInfo, db } from "@navet/db";
import { buildApp } from "../src/app.js";
import { firstCompany } from "../src/companies/company-context.js";
import { NO_SUCH_COMPANY_EXIT, NO_SUCH_YEAR_EXIT, sieCommand } from "../src/companies/sie-command.js";
import { createEconomyRepository } from "../src/modules/economy/repository/economy.repository.js";
import { BAS_STANDARD_ACCOUNTS } from "../src/modules/economy/service/bas-accounts.js";
import { createEconomyService } from "../src/modules/economy/service/economy.service.js";
import { decodeCp437, encodeCp437 } from "../src/modules/economy/service/sie-encoding.js";
import { createCompanyDatabase, dropCompanyDatabase, inCompany, TEST_COMPANY_PREFIX, testCompany } from "./helpers/company-databases.js";
import { parsed } from "./helpers/parsed.js";

// dist/sie.js: the yearly archive's SIE file, kept for years and opened when
// the system it came from may be gone. It has to be the file Ekonomi → SIE
// gives, byte for byte, and to come out of the process unharmed.

const API = fileURLToPath(new URL("..", import.meta.url));
const TRUNCATE = sql`TRUNCATE vat_settlements, verification_rows, verifications, verification_counters, verification_series, accounting_periods, fiscal_years, accounts, posting_rules, article_groups, audit_log, users CASCADE`;
const NAME = "Åkes Öl & Äpplen AB";
const PASSWORD = "ett-tillräckligt-långt-lösenord";

const second = testCompany("bolag");
const unmigrated = testCompany("tomt");

let savedName = "";
let fromRoute: Buffer;

async function run(args: string[]) {
  const said: string[] = [];
  const result = await sieCommand(args, { first: firstCompany(), companyPrefix: TEST_COMPANY_PREFIX, say: (line) => said.push(line) });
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
    await economy.createFiscalYear({ label: "2025", startDate: "2025-01-01", endDate: "2025-12-31" });
    const year = await economy.createFiscalYear({ label: "2026", startDate: "2026-01-01", endDate: "2026-12-31" });
    await repo.seedAccounts(BAS_STANDARD_ACCOUNTS);
    // More than a pipe holds at once (64 kB): a process that ends too soon
    // would cut the file.
    await db.execute(sql`insert into accounts (number, name) select n::text, 'Långt kontonamn för att filen ska bli stor nog' from generate_series(1000, 2999) n on conflict do nothing`);
    await economy.createSeries({ code: "A", name: "Manuella verifikat" }).catch(() => undefined);
    const series = await repo.findSeriesByCode("A");
    const book = async (date: string, description: string, amount: number) => {
      const [bank, equity] = await Promise.all(["1930", "2081"].map((number) => repo.findAccountByNumber(number)));
      const rows = [
        { accountId: bank!.id, debit: amount, credit: 0 },
        { accountId: equity!.id, debit: 0, credit: amount },
      ];
      const draft = await economy.createVerification(parsed(createVerificationSchema, { seriesId: series!.id, date, description, rows }), user.id);
      await economy.book(draft.id, user.id);
    };
    await book("2025-03-01", "Insättning förra året", 1000);
    await book("2026-03-01", "Köp av råvara på Öland", 250.5);

    const res = await app.inject({ method: "GET", url: `/api/v1/sie/export?fiscalYearId=${year.id}`, headers: { cookie } });
    expect(res.statusCode).toBe(200);
    fromRoute = res.rawPayload;
  } finally {
    await app.close();
  }
}, 60_000);

afterAll(async () => {
  await dropCompanyDatabase(second);
  await dropCompanyDatabase(unmigrated);
  await db.update(companyInfo).set({ name: savedName });
  await db.execute(TRUNCATE);
});

describe("sie.js", () => {
  it("gives the file Ekonomi → SIE gives, but for who made it", async () => {
    const { code, stdout, said } = await run(["1", "2026"]);
    expect({ code, said }).toEqual({ code: 0, said: "" });
    expect(withoutSignature(stdout)).toBe(withoutSignature(fromRoute));
    expect(withoutSignature(fromRoute).length).toBeLessThan(fromRoute.length);
    // What is compared is a real file with this year's and last year's figures.
    const text = decodeCp437(stdout);
    expect(text).toMatch(/^#GEN \d{8} gawd\r$/m);
    expect(text).toContain('"Köp av råvara på Öland"');
    expect(text).toContain("#UB 0 1930 1250.5");
    expect(text).toContain("#UB -1 1930 1000");
  });

  it("comes whole through stdout, å ä ö in CP437, and nothing else does", async () => {
    const { code, stdout, stderr } = await spawned(["1", "2026"]);
    expect({ code, stderr }).toEqual({ code: 0, stderr: "" });
    expect(stdout.length).toBeGreaterThan(100_000);
    expect(withoutSignature(stdout)).toBe(withoutSignature(fromRoute));
    expect(stdout.includes(Buffer.concat([Buffer.from('#FNAMN "'), encodeCp437(NAME)]))).toBe(true);
    // Å Ö Ä in CP437, one byte each.
    expect([...encodeCp437("ÅÖÄ")]).toEqual([0x8f, 0x99, 0x8e]);
  }, 60_000);

  it("exits 3 for a year that does not exist and lists the ones that do", async () => {
    const { code, stdout, stderr } = await spawned(["1", "2019"]);
    expect({ code, stdout: stdout.length, stderr }).toEqual({
      code: NO_SUCH_YEAR_EXIT,
      stdout: 0,
      stderr: "Räkenskapsåret 2019 finns inte. De som finns: 2025, 2026.\n",
    });
  }, 60_000);

  it("reads the company asked for, and no other", async () => {
    await createCompanyDatabase(second);
    expect(await run(["bolag", "2026"])).toMatchObject({ code: NO_SUCH_YEAR_EXIT, said: "Det finns inga räkenskapsår." });
    await inCompany(second, async (s) => {
      await s`update company_info set name = 'Bolaget AB'`;
      await s`insert into fiscal_years (label, start_date, end_date) values ('2025/2026', '2025-07-01', '2026-06-30')`;
    });
    const { code, stdout } = await run(["bolag", "2025/2026"]);
    expect(code).toBe(0);
    expect(decodeCp437(stdout)).toContain('#FNAMN "Bolaget AB"');
    // A part of the label is not the year.
    expect((await run(["bolag", "2026"])).code).toBe(NO_SUCH_YEAR_EXIT);

    for (const missing of ["b2", "BOLAG", "2"]) {
      expect(await run([missing, "2026"])).toMatchObject({ code: NO_SUCH_COMPANY_EXIT, said: `Företaget ${missing} finns inte här.` });
    }
  });

  it("does not migrate a database that is older than the program", async () => {
    await createCompanyDatabase(unmigrated, "empty");
    const { code, stdout, said } = await run(["tomt", "2026"]);
    expect({ code, size: stdout.length }).toEqual({ code: 1, size: 0 });
    expect(said).toContain("annan version av gawd");
    await inCompany(unmigrated, async (s) => expect(await s`select 1 from pg_tables where schemaname = 'public'`).toHaveLength(0));
  });

  it("explains itself when it is called wrong", async () => {
    for (const args of [[], ["1"], ["1", ""], ["1", "2026", "x"]]) {
      expect(await run(args)).toMatchObject({ code: 1, said: expect.stringContaining("Användning:") });
    }
  });

  it("is what the instructions know of: nothing sends a person to the script it replaced", () => {
    for (const file of [".env.example", "README.md", "docs/manual/drift-utveckling.md"]) {
      expect(readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8"), file).not.toContain("export-sie");
    }
  });
});

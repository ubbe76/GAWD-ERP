import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createDb, runMigrations } from "@navet/db";
import { buildApp } from "../src/app.js";
import { runCommand } from "../src/companies/command.js";
import { firstCompany, type CompanyContext } from "../src/companies/company-context.js";
import { copyCommand, NEWER_EXIT, NOT_GAWDS_EXIT } from "../src/companies/database-copy.js";
import { createCompanyDatabase, dropCompanyDatabase, inCompany, TEST_COMPANY_PREFIX, testCompany } from "./helpers/company-databases.js";

// dist/kopia.js: what `gawd återställ` trusts before it changes anything. The
// databases are real ones. A copy it wrongly says yes to replaces a company's
// books; one it changes and then refuses is no longer the copy it was.

const MIGRATIONS = fileURLToPath(new URL("../../../packages/db/drizzle", import.meta.url));
const JOURNAL = JSON.parse(readFileSync(join(MIGRATIONS, "meta", "_journal.json"), "utf8")) as { entries: { when: number; tag: string }[] };
const NEWEST = JOURNAL.entries.at(-1)!.when;
const PASSWORD = "ett-tillräckligt-långt-lösenord";
const EMAIL = "admin@example.com";
const ADMIN_ID = "11111111-1111-4111-8111-111111111111";

const live = testCompany("nu");
const copy = testCompany("inlast");
const old = testCompany("gammal");
const other = testCompany("annat");
const blank = testCompany("tom");
const all = [live, copy, old, other, blank];

// One run of the command, as the entry makes it but for the names it accepts.
async function run(args: string[], opts: { databaseUrl?: string; copyPrefix?: string } = {}) {
  const said: string[] = [];
  const result = await copyCommand(args, {
    databaseUrl: firstCompany().databaseUrl,
    migrationsFolder: MIGRATIONS,
    say: (line) => said.push(line),
    copyPrefix: TEST_COMPANY_PREFIX,
    ...opts,
  });
  return { ...result, said: said.join("\n") };
}

const addAdmin = (company: CompanyContext, tokenVersion: number) =>
  inCompany(
    company,
    async (sql) => sql`
      insert into users (id, email, password_hash, name, role, token_version)
      values (${ADMIN_ID}, ${EMAIL}, ${await bcrypt.hash(PASSWORD, 4)}, 'Admin', 'admin', ${tokenVersion})
    `
  );

const tokenVersion = (company: CompanyContext) =>
  inCompany(company, async (sql) => (await sql<{ v: number }[]>`select token_version as v from users where id = ${ADMIN_ID}`)[0]!.v);

// Every table, index and sequence with the file it is stored in, and the rows
// the command could have touched.
const fingerprint = (company: CompanyContext) =>
  inCompany(company, async (sql) => {
    const relations = await sql`
      select n.nspname, c.relname, c.relkind, c.relfilenode, c.relnatts from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname <> 'information_schema' and n.nspname !~ '^pg_' order by 1, 2`;
    const schemas = await sql`select nspname from pg_namespace order by 1`;
    const rows = [];
    for (const { nspname, relname } of relations.filter((r) => r.relkind === "r" && ["users", "company_info", "__drizzle_migrations", "orders"].includes(r.relname))) {
      rows.push([relname, await sql`select t.*, t.xmin::text as written_by from ${sql(nspname)}.${sql(relname)} t order by 1`]);
    }
    return JSON.stringify({ relations, schemas, rows });
  });

beforeAll(async () => {
  for (const company of all) await dropCompanyDatabase(company);
});

afterEach(async () => {
  for (const company of all) await dropCompanyDatabase(company);
});

describe("kopia.js uppgifter", () => {
  it("gives a tab-separated line per database: id, users, the newest change in Swedish time and the name", async () => {
    await createCompanyDatabase(live);
    await addAdmin(live, 0);
    const [info] = await inCompany(live, async (sql) => {
      await sql`insert into users (email, password_hash, name, deleted_at) values ('borttagen@example.com', 'x', 'Borttagen', now())`;
      await sql`insert into audit_log (entity_type, action, created_at) values ('x', 'a', '2026-07-24T22:30:00Z'), ('x', 'b', '2026-07-24T10:00:00Z')`;
      return sql<{ id: string }[]>`update company_info set name = 'Åkes Plåt & Svets AB' returning id`;
    });

    // A removed account counts: the database is not a new installation.
    expect(await run(["uppgifter", live.databaseName])).toEqual({
      code: 0,
      stdout: `${live.databaseName}\t${info!.id}\t2\t2026-07-25 00:30\tÅkes Plåt & Svets AB\n`,
      said: "",
    });
  });

  it("keeps the form of the line whatever the company is called", async () => {
    await createCompanyDatabase(live);
    await inCompany(live, (sql) => sql`update company_info set name = ${"  Åkes\tPlåt\r\n&\u00a0Svets\u001b[31m\u2028AB\u202e\u200b "}`);
    const { stdout } = await run(["uppgifter", live.databaseName]);
    expect(stdout.toString().split("\n")).toHaveLength(2);
    const fields = stdout.toString().trimEnd().split("\t");
    // "-" and not an empty field: a shell reads two tabs in a row as one.
    expect(fields.slice(2)).toEqual(["0", "-", "Åkes Plåt & Svets [31m AB"]);
  });

  it("puts question marks for what is not gawd's, is closed or does not exist, and goes on with the rest", async () => {
    await createCompanyDatabase(live);
    await createCompanyDatabase(blank, "empty");
    await createCompanyDatabase(other, "empty");
    // Another program that uses the same migration tool.
    await inCompany(other, async (sql) => {
      await sql`create schema drizzle`;
      await sql`create table drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`;
      await sql`insert into drizzle.__drizzle_migrations (hash, created_at) values ('x', 1700000000000)`;
      await sql`create table users (id int)`;
    });
    await createCompanyDatabase(copy);
    const closed = (on: boolean) => inCompany(live, (sql) => sql.unsafe(`alter database "${copy.databaseName}" allow_connections ${on}`));
    await closed(false);
    try {
      const names = [blank.databaseName, other.databaseName, copy.databaseName, "postgres", "finns inte/ö", "", live.databaseName];
      const { code, stdout, said } = await run(["uppgifter", ...names]);
      const lines = stdout.toString().split("\n");
      expect(code).toBe(0);
      expect(lines.slice(0, 6)).toEqual(names.slice(0, 6).map((name) => `${name}\t?\t?\t?\t`));
      expect(lines[6]).toMatch(new RegExp(`^${live.databaseName}\t[0-9a-f-]{36}\t0\t-\t$`));
      expect(lines.slice(7)).toEqual([""]);
      expect(said).toContain(`${blank.databaseName}: databasen är tom.`);
      expect(said).toContain(`${other.databaseName}: databasen kommer inte från gawd.`);
      expect(said).toContain("finns inte/ö: databasen gick inte att läsa");
    } finally {
      await closed(true);
    }
  });

  // The question marks are then no fact about the company: a script that took
  // them for one would ask less before it replaces it.
  it("exits 1 when Postgres does not answer", async () => {
    const nowhere = new URL(firstCompany().databaseUrl);
    nowhere.port = "1";
    const { code, stdout, said } = await run(["uppgifter", "erp"], { databaseUrl: nowhere.toString() });
    expect({ code, stdout }).toEqual({ code: 1, stdout: "erp\t?\t?\t?\t\n" });
    expect(said).toMatch(/ECONNREFUSED/);

    const wrong = new URL(firstCompany().databaseUrl);
    wrong.password = "fel";
    expect((await run(["uppgifter", "erp"], { databaseUrl: wrong.toString() })).code).toBe(1);
  });

  it("exits 1 when the database is being changed so that it cannot be read just now", async () => {
    await createCompanyDatabase(live);
    await inCompany(live, async (sql) => {
      await sql.begin(async (tx) => {
        await tx`lock table company_info in access exclusive mode`;
        expect((await run(["uppgifter", live.databaseName])).code).toBe(1);
      });
    });
    expect((await run(["uppgifter", live.databaseName])).code).toBe(0);
  });

  it("changes nothing", async () => {
    await createCompanyDatabase(live);
    await addAdmin(live, 3);
    const before = await fingerprint(live);
    await run(["uppgifter", live.databaseName]);
    expect(await fingerprint(live)).toBe(before);
  });
});

describe("kopia.js forbered", () => {
  // The first installations: no audit log, no token_version.
  it("migrates a copy from an old version, and describes it before and after", { timeout: 60_000 }, async () => {
    const FIRST = 30;
    const folder = mkdtempSync(join(tmpdir(), "gawd-migreringar-"));
    try {
      const entries = JOURNAL.entries.slice(0, FIRST);
      mkdirSync(join(folder, "meta"));
      writeFileSync(join(folder, "meta", "_journal.json"), JSON.stringify({ ...JOURNAL, entries }));
      for (const { tag } of entries) cpSync(join(MIGRATIONS, `${tag}.sql`), join(folder, `${tag}.sql`));
      await createCompanyDatabase(old, "empty");
      await runMigrations(old.databaseUrl, { folder });
    } finally {
      rmSync(folder, { recursive: true });
    }
    await inCompany(old, async (sql) => {
      await sql`insert into users (email, password_hash, name) values ('Anna@Example.com', 'x', 'Anna')`;
      await sql`update company_info set name = 'Gamla Verkstan AB'`;
      expect(await sql`select to_regclass('audit_log') as t`).toEqual([{ t: null }]);
    });

    const before = await run(["uppgifter", old.databaseName]);
    expect(before.code).toBe(0);
    expect(before.stdout).toMatch(new RegExp(`^${old.databaseName}\t[0-9a-f-]{36}\t1\t-\tGamla Verkstan AB\n$`));

    const prepared = await run(["forbered", old.databaseName]);
    expect(prepared).toEqual({ code: 0, stdout: before.stdout, said: "" });
    await inCompany(old, async (sql) => {
      const [journal] = await sql`select count(*)::int as run, max(created_at) as newest from drizzle.__drizzle_migrations`;
      expect(journal).toEqual({ run: JOURNAL.entries.length, newest: String(NEWEST) });
      const [user] = await sql`select email, token_version from users`;
      expect(user!.email).toBe("anna@example.com");
      expect(user!.token_version).toBeGreaterThan(30_000_000);
    });
  });

  it("refuses every session issued before, also one with a higher number than the copy has", async () => {
    // The company as it is now: the password was changed many times after the
    // copy was made.
    await createCompanyDatabase(live);
    await addAdmin(live, 9);
    await createCompanyDatabase(copy);
    await addAdmin(copy, 2);
    // After the swap the copy has the company's database name, and so its key.
    const restored: CompanyContext = { ...live, databaseName: copy.databaseName, databaseUrl: copy.databaseUrl };

    const withApp = async <T>(company: CompanyContext, use: (app: FastifyInstance) => Promise<T>): Promise<T> => {
      const database = createDb(company.databaseUrl);
      const app = buildApp(database.db, { company });
      try {
        return await use(app);
      } finally {
        await app.close();
        await database.close();
      }
    };
    const signIn = async (app: FastifyInstance) => {
      const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email: EMAIL, password: PASSWORD } });
      expect(res.statusCode).toBe(200);
      return `${res.cookies[0]!.name}=${res.cookies[0]!.value}`;
    };
    const me = async (app: FastifyInstance, cookie: string) => (await app.inject({ method: "GET", url: "/api/v1/auth/me", headers: { cookie } })).statusCode;

    const fromNow = await withApp(live, signIn);
    const fromThen = await withApp(restored, async (app) => {
      const cookie = await signIn(app);
      expect(await me(app, cookie)).toBe(200);
      return cookie;
    });

    expect((await run(["forbered", copy.databaseName])).code).toBe(0);
    await withApp(restored, async (app) => {
      expect(await me(app, fromThen)).toBe(401);
      expect(await me(app, fromNow)).toBe(401);
      expect(await me(app, await signIn(app))).toBe(200);
    });
    // Each later change of password adds one, so it must be past 9 already.
    expect(await tokenVersion(copy)).toBeGreaterThan(9);
  });

  it("never lowers a session number", async () => {
    await createCompanyDatabase(copy);
    await addAdmin(copy, 2_000_000_000);
    expect((await run(["forbered", copy.databaseName])).code).toBe(0);
    expect(await tokenVersion(copy)).toBe(2_000_000_001);
  });

  it("refuses a copy from a newer version, unchanged", async () => {
    await createCompanyDatabase(copy);
    await addAdmin(copy, 4);
    await inCompany(copy, (sql) => sql`insert into drizzle.__drizzle_migrations (hash, created_at) values ('nyare', ${NEWEST + 1})`);
    const before = await fingerprint(copy);
    const { code, stdout, said } = await run(["forbered", copy.databaseName]);
    expect({ code, stdout }).toEqual({ code: NEWER_EXIT, stdout: "" });
    expect(said).toMatch(/^Kopian kommer från en nyare version av gawd .* Ingenting har ändrats\.$/);
    expect(await fingerprint(copy)).toBe(before);
  });

  it("refuses a database that is not gawd's, unchanged", async () => {
    await createCompanyDatabase(copy, "empty");
    // Nothing was read in: migrating it would give the company empty books.
    const nothing = await fingerprint(copy);
    expect(await run(["forbered", copy.databaseName])).toEqual({ code: NOT_GAWDS_EXIT, stdout: "", said: "Kopian är tom. Ingenting har ändrats." });
    expect(await fingerprint(copy)).toBe(nothing);

    await inCompany(copy, (sql) => sql`create table orders (id int)`);
    const before = await fingerprint(copy);
    expect(await run(["forbered", copy.databaseName])).toEqual({
      code: NOT_GAWDS_EXIT,
      stdout: "",
      said: "Kopian kommer inte från gawd. Ingenting har ändrats.",
    });
    expect(await fingerprint(copy)).toBe(before);

    await inCompany(copy, async (sql) => {
      await sql`create schema drizzle`;
      await sql`create table drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`;
      await sql`insert into drizzle.__drizzle_migrations (hash, created_at) values ('x', 1700000000000)`;
    });
    const withJournal = await fingerprint(copy);
    expect((await run(["forbered", copy.databaseName])).code).toBe(NOT_GAWDS_EXIT);
    expect(await fingerprint(copy)).toBe(withJournal);
  });

  it("says why a copy cannot be migrated", async () => {
    await createCompanyDatabase(copy);
    // As if the last migration had not run: it then meets what it makes.
    await inCompany(copy, (sql) => sql`delete from drizzle.__drizzle_migrations where created_at > ${JOURNAL.entries.at(-30)!.when}`);
    const { code, stdout, said } = await run(["forbered", copy.databaseName]);
    expect({ code, stdout }).toEqual({ code: 1, stdout: "" });
    expect(said).toMatch(/^Kopian gick inte att göra om till den version av gawd som är installerad: .*already exists/);
  });

  it("--tom makes an empty database a new installation, and only an empty one", { timeout: 60_000 }, async () => {
    await createCompanyDatabase(blank, "empty");
    await inCompany(blank, (sql) => sql`create sequence kvar`);
    const { code, said } = await run(["forbered", blank.databaseName, "--tom"]);
    expect({ code, said }).toEqual({ code: 1, said: `Databasen ${blank.databaseName} är inte tom. Ingenting har ändrats.` });
    await inCompany(blank, async (sql) => {
      expect(await sql`select nspname from pg_namespace where nspname = 'drizzle'`).toHaveLength(0);
      await sql`drop sequence kvar`;
    });

    const made = await run(["forbered", "--tom", blank.databaseName]);
    expect(made.code).toBe(0);
    expect(made.stdout).toMatch(new RegExp(`^${blank.databaseName}\t[0-9a-f-]{36}\t0\t-\t\n$`));
    // Now it is a database in use.
    expect((await run(["forbered", blank.databaseName, "--tom"])).code).toBe(1);
  });

  it("only takes a database that no company has", async () => {
    await createCompanyDatabase(live);
    await addAdmin(live, 1);
    const before = await fingerprint(live);
    // The command's own rule: the tests' prefix is not given.
    for (const name of [live.databaseName, "erp", "foretag_b2", "gammal_1", "inlasning_", 'inlasning_1"', "inlasning_1/../erp", ""]) {
      const { code, stdout, said } = await run(["forbered", name], { copyPrefix: undefined });
      expect({ name, code, stdout }).toEqual({ name, code: 1, stdout: "" });
      expect(said).toContain("börjar med inlasning_");
    }
    expect(await fingerprint(live)).toBe(before);
  });

  it("explains itself when it is called wrong", async () => {
    for (const args of [[], ["uppgifter"], ["forbered"], ["forbered", "--tom"], ["forbered", "a", "b"], ["aterstall", "a"]]) {
      const { code, stdout, said } = await run(args);
      expect({ args, code, stdout }).toEqual({ args, code: 1, stdout: "" });
      expect(said).toContain("Användning:");
    }
  });
});

// The scripts read stdout as data.
describe("what the commands in the image print", () => {
  const log = console.log;
  afterAll(() => {
    console.log = log;
    vi.restoreAllMocks();
  });

  async function printed(command: Parameters<typeof runCommand>[0]) {
    const chunks = { stdout: [] as unknown[], stderr: [] as unknown[] };
    const catchInto = (list: unknown[]) =>
      ((chunk: unknown, done?: unknown) => {
        list.push(chunk);
        if (typeof done === "function") done();
        return true;
      }) as never;
    const spies = [
      vi.spyOn(process.stdout, "write").mockImplementation(catchInto(chunks.stdout)),
      vi.spyOn(process.stderr, "write").mockImplementation(catchInto(chunks.stderr)),
      vi.spyOn(console, "error").mockImplementation((line: unknown) => void chunks.stderr.push(line)),
    ];
    const exit = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    try {
      await runCommand(command);
      return { code: exit.mock.calls[0]?.[0], stdout: chunks.stdout.join(""), stderr: chunks.stderr.join("") };
    } finally {
      for (const spy of [...spies, exit]) spy.mockRestore();
      console.log = log;
    }
  }

  it("keeps everything but the data on stderr", async () => {
    const result = await printed(async (say) => {
      console.log({ code: "42622", message: "identifier will be truncated" });
      console.log("NOTICE");
      say("Hej");
      return { code: 3, stdout: "data\n" };
    });
    expect(result).toEqual({ code: 3, stdout: "data\n", stderr: "NOTICEHej\n" });
  });

  it("gives no data and exit 1 for an error, with Postgres's own words", async () => {
    const wrapped = new Error("Failed query: select 1", { cause: new Error("the disk is full") });
    expect(await printed(() => Promise.reject(wrapped))).toEqual({ code: 1, stdout: "", stderr: "Det gick inte: the disk is full\n" });
  });

  it("bundles every command in src/cli", () => {
    const build = readFileSync(fileURLToPath(new URL("../build.mjs", import.meta.url)), "utf8");
    const commands = readdirSync(fileURLToPath(new URL("../src/cli", import.meta.url))).map((file) => file.replace(/\.ts$/, ""));
    expect(commands).toEqual(expect.arrayContaining(["exempeldata", "kopia", "sie"]));
    expect(commands.filter((name) => !build.includes(`${name}: "src/cli/${name}.ts"`))).toEqual([]);
  });
});


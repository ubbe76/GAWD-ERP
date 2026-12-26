import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { runMigrations } from "@navet/db";
import { buildApp } from "../src/app.js";
import { SECRET_SETTING_KEYS } from "../src/modules/system/repository/secret-settings.js";
import { runCommand } from "../src/modules/system/service/command-output.js";
import { copyCommand, NEWER_EXIT, NOT_GAWDS_EXIT, type CopyCommandDeps } from "../src/modules/system/service/database-copy.js";
import { createExtraDatabase, dropExtraDatabase, extraDatabase, extraDatabaseUrl, inDatabase, NEWEST_MIGRATION, withDb } from "./helpers/extra-databases.js";

// dist/kopia.js: what `gawd återställ` and `gawd titta` trust. The databases are
// real ones. A copy it wrongly says yes to replaces the
// company's books; one it changes and then refuses is no longer the copy it was.

const MIGRATIONS = fileURLToPath(new URL("../../../packages/db/drizzle", import.meta.url));
const JOURNAL = JSON.parse(readFileSync(join(MIGRATIONS, "meta", "_journal.json"), "utf8")) as { entries: { when: number; tag: string }[] };
const PASSWORD = "ett-tillräckligt-långt-lösenord";
const EMAIL = "admin@example.com";
const ADMIN_ID = "11111111-1111-4111-8111-111111111111";

const live = extraDatabase("nu");
const copy = extraDatabase("inlast");
const other = extraDatabase("annat");
const all = [live, copy, other];

// One run of the command, as the entry makes it but for the copy's name.
async function run(args: string[], opts: Partial<CopyCommandDeps> = {}) {
  const said: string[] = [];
  const result = await copyCommand(args, {
    databaseUrl: process.env.DATABASE_URL!,
    migrationsFolder: MIGRATIONS,
    say: (line) => said.push(line),
    copyDatabase: copy,
    ...opts,
  });
  return { ...result, said: said.join("\n") };
}

const addAdmin = (database: string, tokenVersion: number) =>
  inDatabase(
    database,
    async (sql) => sql`
      insert into users (id, email, password_hash, name, role, token_version)
      values (${ADMIN_ID}, ${EMAIL}, ${await bcrypt.hash(PASSWORD, 4)}, 'Admin', 'admin', ${tokenVersion})
    `
  );

const tokenVersion = (database: string) =>
  inDatabase(database, async (sql) => (await sql<{ v: number }[]>`select token_version as v from users where id = ${ADMIN_ID}`)[0]!.v);

// Every table, index and sequence with the file it is stored in, and the rows
// the command could have touched.
const fingerprint = (database: string) =>
  inDatabase(database, async (sql) => {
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
  for (const database of all) await dropExtraDatabase(database);
});

afterEach(async () => {
  for (const database of all) await dropExtraDatabase(database);
});

describe("kopia.js uppgifter", () => {
  it("gives a tab-separated line: id, users, the newest change in Swedish time and the name", async () => {
    await createExtraDatabase(live);
    await addAdmin(live, 0);
    const [info] = await inDatabase(live, async (sql) => {
      await sql`insert into users (email, password_hash, name, deleted_at) values ('borttagen@example.com', 'x', 'Borttagen', now())`;
      await sql`insert into audit_log (entity_type, action, created_at) values ('x', 'a', '2026-07-24T22:30:00Z'), ('x', 'b', '2026-07-24T10:00:00Z')`;
      return sql<{ id: string }[]>`update company_info set name = 'Åkes Plåt & Svets AB' returning id`;
    });

    // A removed account counts: the database is not a new installation.
    expect(await run(["uppgifter", live])).toEqual({
      code: 0,
      stdout: `${live}\t${info!.id}\t2\t2026-07-25 00:30\tÅkes Plåt & Svets AB\n`,
      said: "",
    });
  });

  it("keeps the form of the line whatever the company is called", async () => {
    await createExtraDatabase(live);
    await inDatabase(live, (sql) => sql`update company_info set name = ${"  Åkes\tPlåt\r\n&\u00a0Svets\u001b[31m\u2028AB\u202e\u200b "}`);
    const { stdout } = await run(["uppgifter", live]);
    expect(stdout.split("\n")).toHaveLength(2);
    const fields = stdout.trimEnd().split("\t");
    // "-" and not an empty field: a shell reads two tabs in a row as one.
    expect(fields.slice(2)).toEqual(["0", "-", "Åkes Plåt & Svets [31m AB"]);
  });

  it("puts question marks for what is not gawd's, is closed or does not exist, and says which", async () => {
    const marks = (name: string) => ({ code: 0, stdout: `${name}\t?\t?\t?\t\n` });
    await createExtraDatabase(other, "empty");
    expect(await run(["uppgifter", other])).toEqual({ ...marks(other), said: `${other}: databasen är tom.` });
    // Another program that uses the same migration tool.
    await inDatabase(other, async (sql) => {
      await sql`create schema drizzle`;
      await sql`create table drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`;
      await sql`insert into drizzle.__drizzle_migrations (hash, created_at) values ('x', 1700000000000)`;
      await sql`create table users (id int)`;
    });
    expect(await run(["uppgifter", other])).toEqual({ ...marks(other), said: `${other}: databasen kommer inte från gawd.` });
    const missing = await run(["uppgifter", "finns inte/ö"]);
    expect(missing).toMatchObject(marks("finns inte/ö"));
    expect(missing.said).toContain("finns inte/ö: databasen gick inte att läsa");
    expect(await run(["uppgifter", ""])).toMatchObject(marks(""));

    await createExtraDatabase(copy);
    const closed = (on: boolean) => inDatabase(other, (sql) => sql.unsafe(`alter database "${copy}" allow_connections ${on}`));
    await closed(false);
    try {
      expect(await run(["uppgifter", copy])).toMatchObject(marks(copy));
    } finally {
      await closed(true);
    }
  });

  // The question marks are then no fact about the company: a script that took
  // them for one would ask less before it replaces it.
  it("exits 1 when Postgres does not answer", async () => {
    const nowhere = new URL(process.env.DATABASE_URL!);
    nowhere.port = "1";
    const { code, stdout, said } = await run(["uppgifter", "erp"], { databaseUrl: nowhere.toString() });
    expect({ code, stdout }).toEqual({ code: 1, stdout: "erp\t?\t?\t?\t\n" });
    expect(said).toMatch(/ECONNREFUSED/);

    const wrong = new URL(process.env.DATABASE_URL!);
    wrong.password = "fel";
    expect((await run(["uppgifter", "erp"], { databaseUrl: wrong.toString() })).code).toBe(1);
  });

  it("exits 1 when the database is being changed so that it cannot be read just now", async () => {
    await createExtraDatabase(live);
    await inDatabase(live, async (sql) => {
      await sql.begin(async (tx) => {
        await tx`lock table company_info in access exclusive mode`;
        expect((await run(["uppgifter", live])).code).toBe(1);
      });
    });
    expect((await run(["uppgifter", live])).code).toBe(0);
  });

  it("changes nothing", async () => {
    await createExtraDatabase(live);
    await addAdmin(live, 3);
    const before = await fingerprint(live);
    await run(["uppgifter", live]);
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
      await createExtraDatabase(copy, "empty");
      await runMigrations(extraDatabaseUrl(copy), folder);
    } finally {
      rmSync(folder, { recursive: true });
    }
    await inDatabase(copy, async (sql) => {
      await sql`insert into users (email, password_hash, name) values ('Anna@Example.com', 'x', 'Anna')`;
      await sql`update company_info set name = 'Gamla Verkstan AB'`;
      expect(await sql`select to_regclass('audit_log') as t`).toEqual([{ t: null }]);
    });

    const before = await run(["uppgifter", copy]);
    expect(before.code).toBe(0);
    expect(before.stdout).toMatch(new RegExp(`^${copy}\t[0-9a-f-]{36}\t1\t-\tGamla Verkstan AB\n$`));

    const prepared = await run(["forbered", copy]);
    expect(prepared).toEqual({ code: 0, stdout: before.stdout, said: "" });
    await inDatabase(copy, async (sql) => {
      const [journal] = await sql`select count(*)::int as run, max(created_at) as newest from drizzle.__drizzle_migrations`;
      expect(journal).toEqual({ run: JOURNAL.entries.length, newest: String(NEWEST_MIGRATION) });
      const [user] = await sql`select email, token_version from users`;
      expect(user!.email).toBe("anna@example.com");
      expect(user!.token_version).toBeGreaterThan(30_000_000);
    });
  });

  it("refuses every session issued before, also one with a higher number than the copy has", async () => {
    // The database as it is now: the password was changed many times after the
    // copy was made.
    await createExtraDatabase(live);
    await addAdmin(live, 9);
    await createExtraDatabase(copy);
    await addAdmin(copy, 2);
    const withApp = <T>(database: string, use: (app: FastifyInstance) => Promise<T>): Promise<T> =>
      withDb(database, async (db) => {
        const app = buildApp(db);
        try {
          return await use(app);
        } finally {
          await app.close();
        }
      });
    const signIn = async (app: FastifyInstance) => {
      const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email: EMAIL, password: PASSWORD } });
      expect(res.statusCode).toBe(200);
      return `${res.cookies[0]!.name}=${res.cookies[0]!.value}`;
    };
    const me = async (app: FastifyInstance, cookie: string) => (await app.inject({ method: "GET", url: "/api/v1/auth/me", headers: { cookie } })).statusCode;

    const fromNow = await withApp(live, signIn);
    const fromThen = await withApp(copy, async (app) => {
      const cookie = await signIn(app);
      expect(await me(app, cookie)).toBe(200);
      return cookie;
    });

    expect((await run(["forbered", copy])).code).toBe(0);
    await withApp(copy, async (app) => {
      expect(await me(app, fromThen)).toBe(401);
      expect(await me(app, fromNow)).toBe(401);
      expect(await me(app, await signIn(app))).toBe(200);
    });
    // Each later change of password adds one, so it must be past 9 already.
    expect(await tokenVersion(copy)).toBeGreaterThan(9);
  });

  it("never lowers a session number", async () => {
    await createExtraDatabase(copy);
    await addAdmin(copy, 2_000_000_000);
    expect((await run(["forbered", copy])).code).toBe(0);
    expect(await tokenVersion(copy)).toBe(2_000_000_001);
  });

  it("refuses a copy from a newer version, unchanged", async () => {
    await createExtraDatabase(copy);
    await addAdmin(copy, 4);
    await inDatabase(copy, (sql) => sql`insert into drizzle.__drizzle_migrations (hash, created_at) values ('nyare', ${NEWEST_MIGRATION + 1})`);
    const before = await fingerprint(copy);
    const { code, stdout, said } = await run(["forbered", copy]);
    expect({ code, stdout }).toEqual({ code: NEWER_EXIT, stdout: "" });
    expect(said).toMatch(/^Kopian kommer från en nyare version av gawd .* Ingenting har ändrats\.$/);
    expect(await fingerprint(copy)).toBe(before);
  });

  it("refuses a database that is not gawd's, unchanged", async () => {
    await createExtraDatabase(copy, "empty");
    // Nothing was read in: migrating it would give empty books.
    const nothing = await fingerprint(copy);
    expect(await run(["forbered", copy])).toEqual({ code: NOT_GAWDS_EXIT, stdout: "", said: "Kopian är tom. Ingenting har ändrats." });
    expect(await fingerprint(copy)).toBe(nothing);

    await inDatabase(copy, (sql) => sql`create table orders (id int)`);
    const before = await fingerprint(copy);
    expect(await run(["forbered", copy])).toEqual({
      code: NOT_GAWDS_EXIT,
      stdout: "",
      said: "Kopian kommer inte från gawd. Ingenting har ändrats.",
    });
    expect(await fingerprint(copy)).toBe(before);

    await inDatabase(copy, async (sql) => {
      await sql`create schema drizzle`;
      await sql`create table drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`;
      await sql`insert into drizzle.__drizzle_migrations (hash, created_at) values ('x', 1700000000000)`;
    });
    const withJournal = await fingerprint(copy);
    expect((await run(["forbered", copy])).code).toBe(NOT_GAWDS_EXIT);
    expect(await fingerprint(copy)).toBe(withJournal);
  });

  it("says why a copy cannot be migrated", async () => {
    await createExtraDatabase(copy);
    // As if the last migration had not run: it then meets what it makes.
    await inDatabase(copy, (sql) => sql`delete from drizzle.__drizzle_migrations where created_at > ${JOURNAL.entries.at(-30)!.when}`);
    const { code, stdout, said } = await run(["forbered", copy]);
    expect({ code, stdout }).toEqual({ code: 1, stdout: "" });
    expect(said).toMatch(/^Kopian gick inte att göra om till den version av gawd som är installerad: .*already exists/);
  });

  it("only takes the name a copy has", async () => {
    await createExtraDatabase(live);
    await addAdmin(live, 1);
    const before = await fingerprint(live);
    // The command's own rule: the tests' name is not given.
    for (const name of [live, "erp", "gammal_erp", "inlasning_", 'inlasning_erp"', "inlasning_erp/../erp", ""]) {
      const { code, stdout, said } = await run(["forbered", name], { copyDatabase: undefined });
      expect({ name, code, stdout }).toEqual({ name, code: 1, stdout: "" });
      expect(said).toContain("Bara databasen inlasning_erp kan förberedas");
    }
    expect(await fingerprint(live)).toBe(before);
  });

  it("explains itself when it is called wrong", async () => {
    for (const args of [[], ["uppgifter"], ["forbered"], ["uppgifter", "a", "b"], ["forbered", "a", "b"], ["titta"], ["titta", "a", "b"], ["aterstall", "a"]]) {
      const { code, stdout, said } = await run(args);
      expect({ args, code, stdout }).toEqual({ args, code: 1, stdout: "" });
      expect(said).toContain("Användning:");
    }
  });
});

// `gawd titta`: the copy is opened on an ordinary port, for whoever has the
// password on the screen and nobody else.
describe("kopia.js titta", () => {
  const VIEWER_PASSWORD = "4821-9930-1177";
  const look = (args: string[], opts: Partial<CopyCommandDeps> = {}) => run(args, { viewerPassword: VIEWER_PASSWORD, ...opts });

  const users = (database: string) =>
    inDatabase(database, (sql) => sql<Record<string, unknown>[]>`select * from users order by email`);

  async function createCopy() {
    await createExtraDatabase(copy);
    await addAdmin(copy, 3);
    await inDatabase(copy, async (sql) => {
      const hash = await bcrypt.hash(PASSWORD, 4);
      await sql`insert into users (email, password_hash, name, active, updated_at) values ('slutat@example.com', ${hash}, 'Slutat', false, '2026-01-02T03:04:05Z')`;
      await sql`insert into users (email, password_hash, name, read_only) values ('revisor@example.com', ${hash}, 'Revisor', true)`;
      const [plugin] = await sql<{ id: string }[]>`insert into users (email, password_hash, name, kind) values ('tillagg@example.com', ${hash}, 'Tillägg', 'plugin') returning id`;
      const [group] = await sql<{ id: string }[]>`insert into permission_groups (code, name) values ('TITTA', 'Tillägg') returning id`;
      await sql`
        insert into plugins (key, name, base_url, manifest, user_id, permission_group_id, api_key_hash, api_key_prefix, webhook_secret)
        values ('prov', 'Prov', 'http://prov.example.com', '{}', ${plugin!.id}, ${group!.id}, ${"a".repeat(64)}, 'nav_plg_abcd', 'i klartext')`;
      // From before 0.8.33: in plain text, so another SECRETS_KEY does not help.
      for (const key of SECRET_SETTING_KEYS) await sql`insert into system_settings (key, value) values (${key}, 'i klartext')`;
      await sql`insert into system_settings (key, value) values ('smtp_host', 'post.example.com')`;
    });
  }

  it("leaves nothing to sign in or call out with but the account on the screen", async () => {
    await createCopy();
    const before = await users(copy);
    expect(await look(["titta", copy])).toEqual({ code: 0, stdout: "", said: "" });

    await inDatabase(copy, async (sql) => {
      // The rest of the settings are what the copy is there to show.
      expect(await sql`select key, value from system_settings where value = 'i klartext' or key = 'smtp_host'`).toEqual([
        { key: "smtp_host", value: "post.example.com" },
      ]);
      expect(await sql`select status, webhook_secret from plugins`).toEqual([{ status: "paused", webhook_secret: "" }]);
    });

    // Every account is there and as it was, but for the password.
    const after = await users(copy);
    const [viewer] = after.filter((user) => user.email === "kopia@gawd.se");
    expect(viewer).toMatchObject({ name: "Gammal kopia", role: "admin", kind: "person", active: true, read_only: false, full_nav_on_tablet: true });
    const without = (rows: Record<string, unknown>[]) => rows.map(({ password_hash: _hash, ...rest }) => rest);
    expect(without(after.filter((user) => user !== viewer))).toEqual(without(before));

    await withDb(copy, async (db) => {
      const app = buildApp(db);
      try {
        const signIn = async (email: string, password: string) =>
          (await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password } })).statusCode;
        expect(await signIn("kopia@gawd.se", VIEWER_PASSWORD)).toBe(200);
        for (const { email } of before) expect({ email, status: await signIn(String(email), PASSWORD) }).toEqual({ email, status: 401 });
      } finally {
        await app.close();
      }
    });
  });

  it("does all of it or nothing", async () => {
    await createCopy();
    // The last step meets an account that is there already.
    await inDatabase(copy, (sql) => sql`insert into users (email, password_hash, name) values ('Kopia@gawd.se', 'x', 'Någon')`);
    const before = [await users(copy), await inDatabase(copy, (sql) => sql`select * from system_settings order by key`)];
    await expect(look(["titta", copy])).rejects.toThrow(/duplicate key/);
    expect([await users(copy), await inDatabase(copy, (sql) => sql`select * from system_settings order by key`)]).toEqual(before);
  });

  it("only takes the name a copy has, and needs a password", async () => {
    await createExtraDatabase(live);
    await addAdmin(live, 1);
    const before = await fingerprint(live);
    for (const name of [live, "erp", ""]) {
      const { code, stdout, said } = await look(["titta", name], { copyDatabase: undefined });
      expect({ name, code, stdout }).toEqual({ name, code: 1, stdout: "" });
      expect(said).toContain("Bara databasen inlasning_erp kan förberedas");
    }
    for (const viewerPassword of [undefined, ""]) {
      const { code, stdout, said } = await look(["titta", live], { copyDatabase: live, viewerPassword });
      expect({ code, stdout }).toEqual({ code: 1, stdout: "" });
      expect(said).toContain("GAWD_KOPIA_LOSENORD");
    }
    expect(await fingerprint(live)).toBe(before);
  });
});

// The script reads stdout as data.
describe("what the command prints", () => {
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
    expect(commands).toEqual(expect.arrayContaining(["exempeldata", "kopia", "extern-kopia"]));
    // A name with a hyphen is in quotes.
    expect(commands.filter((name) => !new RegExp(`^ +("?)${name}\\1: "src/cli/${name}\\.ts",$`, "m").test(build))).toEqual([]);
  });
});

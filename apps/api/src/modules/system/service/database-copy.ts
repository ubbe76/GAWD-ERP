import { readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { runMigrations } from "@navet/db";
import { errorCode, oneLine, reasonOf, type CommandResult, type Say } from "./command-output.js";

// dist/kopia.js (src/cli/kopia.ts): what `gawd återställ` needs to know about,
// and do with, a gawd database that plain Postgres cannot tell it. The script
// reads a copy into a database of its own, inlasning_erp, while gawd runs as
// usual, and swaps the names only when this command has said yes: a copy that
// is not gawd's, is newer than the program or cannot be migrated is refused
// with nothing changed and nobody signed out.
//
//   uppgifter <databas>   one line, tab-separated: the database,
//                         company_info.id, number of users, newest change, the
//                         company's name
//   forbered <databas>    migrates a copy, ends its sessions and answers with
//                         the same line
//
// Never on the database in use: forbered only takes the name a copy has.

const COPY_DATABASE = "inlasning_erp";

export const NOT_GAWDS_EXIT = 5;
export const NEWER_EXIT = 6;

export interface CopyCommandDeps {
  // The installation's DATABASE_URL: only the database's name is replaced.
  databaseUrl: string;
  // packages/db/drizzle. Given by the entry: the bundle cannot find it itself.
  migrationsFolder: string;
  say: Say;
  // The tests' databases have other names. Never given by the command.
  copyDatabase?: string;
}

const USAGE = ["Användning:", "  kopia.js uppgifter <databas>", "  kopia.js forbered <databas>"].join("\n");

export async function copyCommand(args: string[], deps: CopyCommandDeps): Promise<CommandResult> {
  const [verb, name, ...rest] = args;
  if (name !== undefined && rest.length === 0) {
    if (verb === "uppgifter") return describe(name, deps);
    if (verb === "forbered") return prepare(name, deps);
  }
  deps.say(USAGE);
  return { code: 1, stdout: "" };
}

// --- uppgifter ---

interface Facts {
  id: string;
  users: number;
  // "YYYY-MM-DD HH:MM", Stockholm.
  latest: string | null;
  name: string;
}

// Exit 0: the line says how it is, with question marks for a database that is
// not gawd's or is damaged. Exit 1: Postgres did not answer. The line has the
// question marks then too, but the database may be in perfect order, so
// nothing must be decided from them.
async function describe(name: string, deps: CopyCommandDeps): Promise<CommandResult> {
  const known = migrationTimes(deps.migrationsFolder);
  let code = 0;
  let facts: Facts | null = null;
  try {
    facts = await readDatabase(deps.databaseUrl, name, async (sql) => {
      const { kind } = await stateOf(sql, known);
      if (kind === "gawd") return readFacts(sql);
      deps.say(`${oneLine(name)}: databasen ${kind === "empty" ? "är tom" : "kommer inte från gawd"}.`);
      return null;
    });
  } catch (err) {
    deps.say(`${oneLine(name)}: databasen gick inte att läsa (${reasonOf(err)}).`);
    if (isNoAnswer(err)) code = 1;
  }
  return { code, stdout: factsLine(name, facts) };
}

// "-" for a database nothing has been changed in, so that no field but the
// last is empty. The name is last because it may be (a new installation). The
// person who replaces the company types it, so it is what can be seen.
function factsLine(database: string, facts: Facts | null): string {
  const fields = facts ? [facts.id, String(facts.users), facts.latest ?? "-", oneLine(facts.name)] : ["?", "?", "?", ""];
  return `${[oneLine(database), ...fields].join("\t")}\n`;
}

async function readFacts(sql: postgres.Sql): Promise<Facts> {
  const [row] = await sql<{ id: string | null; name: string | null; users: number; audited: boolean }[]>`
    select
      (select id from public.company_info limit 1) as id,
      (select name from public.company_info limit 1) as name,
      -- Removed accounts too, as when gawd decides whether it is new.
      (select count(*)::int from public.users) as users,
      -- A little younger than the others.
      to_regclass('public.audit_log') is not null as audited
  `;
  const [change] = row!.audited
    ? await sql<{ latest: string | null }[]>`
        select to_char(max(created_at) at time zone 'Europe/Stockholm', 'YYYY-MM-DD HH24:MI') as latest from public.audit_log
      `
    : [];
  return { id: row!.id ?? "?", users: row!.users, latest: change?.latest ?? null, name: row!.name ?? "" };
}

// --- forbered ---

async function prepare(name: string, deps: CopyCommandDeps): Promise<CommandResult> {
  const { say } = deps;
  const refuse = (code: number, why: string): CommandResult => {
    say(`${why} Ingenting har ändrats.`);
    return { code, stdout: "" };
  };

  const copy = deps.copyDatabase ?? COPY_DATABASE;
  if (name !== copy) return refuse(1, `Bara databasen ${copy} kan förberedas, inte ${oneLine(name) || "en utan namn"}.`);

  const known = migrationTimes(deps.migrationsFolder);
  const refusal = await readDatabase(deps.databaseUrl, name, (sql) => copyRefusal(sql, known));
  if (refusal) return refuse(refusal.exit, refusal.why);

  const url = new URL(deps.databaseUrl);
  url.pathname = `/${name}`;
  try {
    await runMigrations(url.toString(), deps.migrationsFolder);
  } catch (err) {
    return refuse(1, `Kopian gick inte att göra om till den version av gawd som är installerad: ${reasonOf(err)}.`);
  }
  return inDatabase(deps.databaseUrl, name, {}, async (sql) => {
    await endSessions(sql);
    return { code: 0, stdout: factsLine(name, await readFacts(sql)) };
  });
}

// Everyone signs in again after a restore. A session carries the account's
// token_version, and + 1 is not enough: the copy has a lower number than the
// database it replaces, so a later change of password could reach a number
// that an old session was given — and let it in again. Seconds since 2026 are
// past every number either of them can have, also after an earlier restore.
// An integration's token has no number and stays good for the hour it lasts at
// most: only a client that is in the copy, and active there, gets in with it,
// and that one could fetch a new token anyway.
async function endSessions(sql: postgres.Sql): Promise<void> {
  await sql`
    update public.users
    set token_version = greatest(token_version + 1, extract(epoch from now() - timestamptz '2026-01-01T00:00:00Z')::int)
  `;
}

// --- both ---

type State = { kind: "empty" } | { kind: "foreign" } | { kind: "gawd"; newest: number };

// gawd's own: it has run the first of gawd's migrations. Another program can
// have a table with the same name, never with the same time in it.
async function stateOf(sql: postgres.Sql, known: number[]): Promise<State> {
  const [content] = await sql<{ tables: number; journal: boolean }[]>`
    select
      (
        select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where c.relkind in ('r', 'p', 'v', 'm', 'f', 'S') and n.nspname <> 'information_schema' and n.nspname !~ '^pg_'
      ) as tables,
      to_regclass('drizzle.__drizzle_migrations') is not null as journal
  `;
  if (content!.tables === 0) return { kind: "empty" };
  if (!content!.journal) return { kind: "foreign" };
  const run = await sql<{ created_at: string | null }[]>`select created_at from drizzle.__drizzle_migrations`;
  const times = run.map((row) => Number(row.created_at));
  return times.includes(known[0]!) ? { kind: "gawd", newest: Math.max(...times) } : { kind: "foreign" };
}

// Why a copy cannot be used, null for one that can. The same answer for
// `gawd återställ` and for the monthly test of the copies (offsite-command.ts):
// a test that said yes to a copy that cannot be restored would prove nothing.
export async function copyRefusal(sql: postgres.Sql, known: number[]): Promise<{ exit: number; why: string } | null> {
  const state = await stateOf(sql, known);
  // The migrations would make an empty one a new, empty installation.
  if (state.kind === "empty") return { exit: NOT_GAWDS_EXIT, why: "Kopian är tom." };
  if (state.kind === "foreign") return { exit: NOT_GAWDS_EXIT, why: "Kopian kommer inte från gawd." };
  if (state.newest <= known.at(-1)!) return null;
  return { exit: NEWER_EXIT, why: "Kopian kommer från en nyare version av gawd än den som är installerad. Uppdatera gawd och försök igen." };
}

// The migrations this program has, oldest first.
export function migrationTimes(folder: string): number[] {
  const journal = JSON.parse(readFileSync(join(folder, "meta", "_journal.json"), "utf8")) as { entries: { when: number }[] };
  return journal.entries.map((entry) => entry.when);
}

// default_transaction_read_only: a mistake here can never change the database
// in use. The timeouts: one that is being migrated holds its tables locked.
export const readDatabase = <T>(databaseUrl: string, name: string, run: (sql: postgres.Sql) => Promise<T>) =>
  inDatabase(databaseUrl, name, { default_transaction_read_only: "on", lock_timeout: 5_000, statement_timeout: 60_000 }, run);

async function inDatabase<T>(
  databaseUrl: string,
  name: string,
  connection: Record<string, string | number>,
  run: (sql: postgres.Sql) => Promise<T>
): Promise<T> {
  // Without a name postgres.js takes the one in the address: another database.
  if (name === "") throw new Error("databasens namn saknas");
  const sql = postgres(databaseUrl, { database: name, max: 1, connect_timeout: 15, connection, onnotice: () => {} });
  try {
    return await run(sql);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

// Postgres itself did not answer, or was busy: the connection failed (Node's
// and postgres.js's own codes), the password was refused (28), it has no room
// for more connections (53), it is starting or stopping (57P), somebody holds
// a lock (55P03) or the time ran out (57014). Every other error is about the
// database asked for: it does not exist, is closed, or is damaged.
function isNoAnswer(err: unknown): boolean {
  const code = errorCode(err) ?? "";
  return /^(E[A-Z]+|EAI_AGAIN|CONNECT\w*|28...|53...|57P..|55P03|57014)$/.test(code);
}

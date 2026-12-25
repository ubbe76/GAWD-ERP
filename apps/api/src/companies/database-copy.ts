import { readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { runMigrations } from "@navet/db";
import { errorCode, reasonOf, type CommandResult, type Say } from "./command.js";

// dist/kopia.js (src/cli/kopia.ts): what the scripts need to know about, and
// do with, a gawd database that plain Postgres cannot tell them. `gawd
// återställ` reads a copy into a database of its own, inlasning_<kod>, while
// gawd runs as usual, and swaps the names only when this command has said yes:
// a copy that is not gawd's, is newer than the program or cannot be migrated
// is refused with nothing changed and nobody signed out.
//
//   uppgifter <databas>…         one line per database, tab-separated:
//                                database, company_info.id, number of users,
//                                newest change, the company's name
//   forbered <databas> [--tom]   migrates a copy and ends its sessions; --tom
//                                makes an empty database a new installation
//
// Never on a database in use: forbered only takes a name that begins with
// inlasning_, which no company has.

const COPY_PREFIX = "inlasning_";

export const NOT_GAWDS_EXIT = 5;
export const NEWER_EXIT = 6;

export interface CopyCommandDeps {
  // The installation's DATABASE_URL: only the database's name is replaced.
  databaseUrl: string;
  // packages/db/drizzle. Given by the entry: the bundle cannot find it itself.
  migrationsFolder: string;
  say: Say;
  // The tests' databases have other names. Never given by the command.
  copyPrefix?: string;
}

const USAGE = [
  "Användning:",
  "  kopia.js uppgifter <databas> [<databas> …]",
  "  kopia.js forbered <databas> [--tom]",
].join("\n");

export async function copyCommand(args: string[], deps: CopyCommandDeps): Promise<CommandResult> {
  const [verb, ...rest] = args;
  if (verb === "uppgifter" && rest.length > 0) return describe(rest, deps);
  if (verb === "forbered") {
    const names = rest.filter((arg) => arg !== "--tom");
    if (names.length === 1) return prepare(names[0]!, rest.length > 1, deps);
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

// Exit 0: every line says how it is. Exit 1: Postgres did not answer for at
// least one — its line has the question marks too, but the company in it may
// be in perfect order, so nothing must be decided from them.
async function describe(names: string[], deps: CopyCommandDeps): Promise<CommandResult> {
  const known = migrationTimes(deps.migrationsFolder);
  let code = 0;
  let stdout = "";
  for (const name of names) {
    let facts: Facts | null = null;
    try {
      facts = await reading(deps, name, async (sql) => {
        const { kind } = await stateOf(sql, known);
        if (kind === "gawd") return readFacts(sql);
        deps.say(`${oneLine(name)}: databasen ${kind === "empty" ? "är tom" : "kommer inte från gawd"}.`);
        return null;
      });
    } catch (err) {
      deps.say(`${oneLine(name)}: databasen gick inte att läsa (${reasonOf(err)}).`);
      if (isNoAnswer(err)) code = 1;
    }
    stdout += factsLine(name, facts);
  }
  return { code, stdout };
}

// "-" for a database nothing has been changed in: a shell's `read` takes two
// tabs in a row as one, and the name would end up as the time. The name is
// last because it may be empty (a new installation).
function factsLine(database: string, facts: Facts | null): string {
  const fields = facts ? [facts.id, String(facts.users), facts.latest ?? "-", oneLine(facts.name)] : ["?", "?", "?", ""];
  return `${[oneLine(database), ...fields].join("\t")}\n`;
}

// The name goes into a line with tabs, onto a terminal and is typed by the
// person who replaces the company: no tabs, newlines or escape codes, nothing
// invisible, and only ordinary spaces.
function oneLine(text: string): string {
  return text
    .replace(/\p{Cf}/gu, "")
    .replace(/[\p{Cc}\s]+/gu, " ")
    .trim();
}

// Only what every version since the company's details came has: the copy is
// described before it is migrated. (audit_log is a little younger.)
async function readFacts(sql: postgres.Sql): Promise<Facts> {
  const [row] = await sql<{ id: string | null; name: string | null; users: number; audited: boolean }[]>`
    select
      (select id from public.company_info limit 1) as id,
      (select name from public.company_info limit 1) as name,
      -- Removed accounts too, as when gawd decides whether it is new.
      (select count(*)::int from public.users) as users,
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

async function prepare(name: string, empty: boolean, deps: CopyCommandDeps): Promise<CommandResult> {
  const { say } = deps;
  const refuse = (code: number, why: string): CommandResult => {
    say(`${why} Ingenting har ändrats.`);
    return { code, stdout: "" };
  };

  const prefix = deps.copyPrefix ?? COPY_PREFIX;
  if (!name.startsWith(prefix) || name === prefix || !/^[a-z0-9_]+$/.test(name)) {
    return refuse(1, `Bara en databas vars namn börjar med ${prefix} kan förberedas, inte ${oneLine(name) || "en utan namn"}.`);
  }

  const known = migrationTimes(deps.migrationsFolder);
  const state = await reading(deps, name, (sql) => stateOf(sql, known));
  if (empty) {
    if (state.kind !== "empty") return refuse(1, `Databasen ${name} är inte tom.`);
  } else if (state.kind === "empty") {
    // The migrations would make it a new, empty installation.
    return refuse(NOT_GAWDS_EXIT, "Kopian är tom.");
  } else if (state.kind === "foreign") {
    return refuse(NOT_GAWDS_EXIT, "Kopian kommer inte från gawd.");
  } else if (state.newest > known.at(-1)!) {
    return refuse(NEWER_EXIT, "Kopian kommer från en nyare version av gawd än den som är installerad. Uppdatera gawd och försök igen.");
  }

  const url = new URL(deps.databaseUrl);
  url.pathname = `/${name}`;
  try {
    await runMigrations(url.toString(), { folder: deps.migrationsFolder });
  } catch (err) {
    say(
      empty
        ? `Den nya databasen gick inte att skapa: ${reasonOf(err)}`
        : `Kopian gick inte att göra om till den version av gawd som är installerad: ${reasonOf(err)}`
    );
    return { code: 1, stdout: "" };
  }
  return inDatabase(deps, name, {}, async (sql) => {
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

// The migrations this program has, oldest first.
function migrationTimes(folder: string): number[] {
  const journal = JSON.parse(readFileSync(join(folder, "meta", "_journal.json"), "utf8")) as { entries: { when: number }[] };
  return journal.entries.map((entry) => entry.when);
}

// default_transaction_read_only: a mistake here can never change a company's
// database. The timeouts: one that is being migrated holds its tables locked.
const reading = <T>(deps: CopyCommandDeps, name: string, run: (sql: postgres.Sql) => Promise<T>) =>
  inDatabase(deps, name, { default_transaction_read_only: "on", lock_timeout: 5_000, statement_timeout: 60_000 }, run);

async function inDatabase<T>(
  deps: CopyCommandDeps,
  name: string,
  connection: Record<string, string | number>,
  run: (sql: postgres.Sql) => Promise<T>
): Promise<T> {
  // Without a name postgres.js takes the one in the address: another database.
  if (name === "") throw new Error("databasens namn saknas");
  const sql = postgres(deps.databaseUrl, { database: name, max: 1, connect_timeout: 15, connection, onnotice: () => {} });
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

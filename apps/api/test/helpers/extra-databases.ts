import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { Db } from "@navet/db";

// Databases besides the suite's own, for a test that needs a copy of one or an
// empty one. Their names begin with this worker's own test database, so two
// workers never meet and the name always holds "test". Dropped by the same
// test that made them.

const journal = new URL("../../../../packages/db/drizzle/meta/_journal.json", import.meta.url);
// This checkout's newest migration.
export const NEWEST_MIGRATION = (JSON.parse(readFileSync(journal, "utf8")) as { entries: { when: number }[] }).entries.at(-1)!.when;

const own = new URL(process.env.DATABASE_URL!);
const PREFIX = `${own.pathname.slice(1)}_extra_`;

export const extraDatabase = (name: string) => `${PREFIX}${name}`;

export function extraDatabaseUrl(database: string): string {
  const url = new URL(own);
  url.pathname = `/${database}`;
  return url.toString();
}

async function onServer(statements: string[]): Promise<void> {
  const sql = postgres(extraDatabaseUrl("postgres"), { max: 1, onnotice: () => {} });
  try {
    for (const statement of statements) await sql.unsafe(statement);
  } finally {
    await sql.end();
  }
}

const dropping = (database: string) => {
  if (!/test/i.test(database) || !database.startsWith(PREFIX)) throw new Error(`${database} is not a test's extra database`);
  return `DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`;
};

// migrated: a clone of the suite's migrated template with a company of its
// own (a clone has the original's company_info.id). The suite's database is
// kept between runs, so another branch may have migrated it further: that is
// forgotten in the clone. empty: no tables at all.
export async function createExtraDatabase(database: string, kind: "migrated" | "empty" = "migrated"): Promise<void> {
  const template = kind === "empty" ? "template1" : new URL(process.env.TEST_BASE_DATABASE_URL!).pathname.slice(1);
  await onServer([dropping(database), `CREATE DATABASE "${database}" TEMPLATE "${template}"`]);
  if (kind === "empty") return;
  await inDatabase(database, async (sql) => {
    await sql`update company_info set id = gen_random_uuid()`;
    await sql`delete from drizzle.__drizzle_migrations where created_at > ${NEWEST_MIGRATION}`;
  });
}

export const dropExtraDatabase = (database: string) => onServer([dropping(database)]);

export async function inDatabase<T>(database: string, run: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(extraDatabaseUrl(database), { max: 1, onnotice: () => {} });
  try {
    return await run(sql);
  } finally {
    await sql.end();
  }
}

// The same for what takes drizzle's connection, such as buildApp.
export async function withDb<T>(database: string, run: (db: Db) => Promise<T>): Promise<T> {
  const sql = postgres(extraDatabaseUrl(database), { onnotice: () => {} });
  try {
    return await run(drizzle(sql) as unknown as Db);
  } finally {
    await sql.end();
  }
}

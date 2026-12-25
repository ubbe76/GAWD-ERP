import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema/index";

export const DEFAULT_DATABASE_URL = "postgresql://erp:erp_dev_password@localhost:5432/erp";

// Startup parameters (delatgranskningen 2026-11-11): the date/timestamptz
// parsers assume ISO output, so it is pinned rather than left to the server's
// DateStyle; and a transaction left idle (a bug awaiting something that never
// settles while holding FOR UPDATE or an advisory lock) is ended by the
// server after 10 minutes instead of blocking every writer behind it forever.
// No statement_timeout: reports, imports and the year-end steps run long.
const CONNECTION = { DateStyle: "ISO, YMD", idle_in_transaction_session_timeout: 600_000 };

// One database's pool and its drizzle client. Flera företag: the server opens
// one per company (apps/api/src/companies). Nothing connects until the first
// query. idle_timeout gives connections back — Postgres takes 100 in all, and
// a pool grows to 10. Short, because postgres.js hands out the idle ones in
// turn and the 15-second webhook job takes a couple: with five minutes every
// one was used again in time and none was ever closed.
export function createDb(url: string, opts: { idleTimeoutSeconds?: number } = {}) {
  const client = postgres(url, { connection: CONNECTION, idle_timeout: opts.idleTimeoutSeconds ?? 30 });
  return {
    db: drizzle(client, { schema }),
    client,
    // Waits for running queries, at most five seconds.
    close: () => client.end({ timeout: 5 }),
  };
}

// The database in DATABASE_URL — the tests and the commands. The server's
// companies have pools of their own.
export const db = drizzle(postgres(process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL, { connection: CONNECTION }), { schema });
export type Db = typeof db;
// A transaction handle (the `tx` param inside `db.transaction(async (tx) => ...)`)
// shares the same query-building surface as Db but isn't structurally
// assignable to it — use this where a function needs to accept either.
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

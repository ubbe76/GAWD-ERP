import { afterAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDb, db } from "@navet/db";

// A connection that is cut while a transaction is open must only fail that
// transaction. postgres.js 3.4 wrote the ROLLBACK to a socket that was gone,
// in a setImmediate: an exception nobody could catch, which ended the whole
// process and with it every company (packages/db/patch-postgres.mjs, run by
// npm install). Without the correction vitest reports it as an unhandled
// error and this file fails.
describe("a connection cut in a transaction", () => {
  const own = createDb(process.env.DATABASE_URL!);
  afterAll(() => own.close());

  const cut = (pid: number) => db.execute(sql`select pg_terminate_backend(${pid}::int)`);
  const settled = () => new Promise((resolve) => setTimeout(resolve, 100));

  it("fails the transaction when it is cut between two queries, and the pool works again", async () => {
    const work = own.db.transaction(async (tx) => {
      const [row] = await tx.execute(sql`select pg_backend_pid() as pid`);
      await cut(row!.pid as number);
      await settled();
      await tx.execute(sql`select 1`);
    });
    await expect(work).rejects.toThrow();
    await settled();
    expect((await own.db.execute(sql`select 1 as one`))[0]!.one).toBe(1);
  });

  it("fails the transaction when it is cut during a query, and the pool works again", async () => {
    const work = own.db.transaction(async (tx) => {
      const [row] = await tx.execute(sql`select pg_backend_pid() as pid`);
      setTimeout(() => void cut(row!.pid as number), 100);
      await tx.execute(sql`select pg_sleep(20)`);
    });
    await expect(work).rejects.toThrow();
    await settled();
    expect((await own.db.execute(sql`select 1 as one`))[0]!.one).toBe(1);
  }, 10_000);
});

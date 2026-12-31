import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@navet/db";
import { buildApp } from "../src/app.js";
import { pathOf, withoutParams } from "../src/request-log.js";
import { withoutQuery } from "../../web/lib/proxyLog";

// What somebody searched for is not written in the log.

const SECRET = "Hemligsson 650101";
const QUERY = `search=${encodeURIComponent(SECRET)}&limit=5`;
let log = "";
const app = buildApp(db, { logStream: { write: (line) => void (log += line) } });
app.get("/test/fel", () => db.execute(sql`select * from finns_inte where name = ${SECRET}`));
app.get("/test/fel-i-fel", async () => {
  const cause = await db.execute(sql`select * from finns_inte where name = ${SECRET}`).then(() => null, (err: unknown) => err);
  app.log.error({ error: cause, sak: "kvar" }, "med ett fel i");
  throw new Error("något gick fel", { cause });
});
beforeAll(async () => {
  await app.ready();
});
beforeEach(() => {
  log = "";
});
afterAll(async () => {
  await app.close();
});
const lines = () => log.trim().split("\n").map((line) => JSON.parse(line) as Record<string, any>);
const expectNoSecret = () => expect(decodeURIComponent(log.replace(/%(?![0-9A-F]{2})/g, "%25"))).not.toMatch(/Hemligsson|650101|search=/);

describe("the request log", () => {
  it("has the path of a request but not what follows it", async () => {
    await app.inject({ url: `/api/v1/customers?${QUERY}` });
    expectNoSecret();
    expect(lines()[0]).toMatchObject({ msg: "incoming request", req: { method: "GET", url: "/api/v1/customers", remoteAddress: "127.0.0.1" } });
    expect(lines()[1]).toMatchObject({ msg: "request completed", res: { statusCode: 401 } });
  });

  it("nor for an address that does not exist", async () => {
    expect((await app.inject({ url: `/finns-inte?${QUERY}` })).statusCode).toBe(404);
    expectNoSecret();
    expect(lines().map((l) => l.msg)).toContain("Route GET:/finns-inte not found");
  });

  it("has a failed query's SQL and Postgres' answer, not its parameters", async () => {
    expect((await app.inject({ url: `/test/fel?${QUERY}` })).statusCode).toBe(500);
    expectNoSecret();
    const entry = lines().find((l) => l.level === 50)!;
    expect(entry.msg).toContain("Failed query: select * from finns_inte where name = $1");
    expect(entry.err.message).toContain('relation "finns_inte" does not exist');
    expect(entry.err.stack).toMatch(/\n\s+at /);
    expect(entry.err.stack).toContain("caused by:");
  });

  it("nor when the failed query lies inside another error or entry", async () => {
    expect((await app.inject({ url: "/test/fel-i-fel" })).statusCode).toBe(500);
    expectNoSecret();
    expect(lines().filter((l) => l.level === 50).map((l) => [l.msg, l.sak])).toEqual([
      ["med ett fel i", "kvar"],
      ["något gick fel", undefined],
    ]);
  });

  it("leaves the error itself, and one without a query, as they were", async () => {
    const err = (await db.execute(sql`select * from finns_inte where name = ${SECRET}`).catch((e: unknown) => e)) as Error;
    expect(withoutParams(err)).toBeInstanceOf(err.constructor);
    expect(err.message).toContain(SECRET);
    const other = new Error("annat");
    expect(withoutParams(other)).toBe(other);
    expect(pathOf("/a/b?c=d?e")).toBe("/a/b");
  });

  it("the web's line about an API that does not answer", () => {
    expect(withoutQuery(`Failed to proxy http://api:4000/api/v1/customers?${QUERY}`)).toBe("Failed to proxy http://api:4000/api/v1/customers");
    const err = new Error("vad som helst?");
    expect([withoutQuery(err), withoutQuery("Något annat?")]).toEqual([err, "Något annat?"]);
  });
});

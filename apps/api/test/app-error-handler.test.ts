import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@navet/db";
import { buildApp } from "../src/app.js";

// Global error-handler tests via inject — buildApp constructs services but the
// handler paths exercised here never touch Postgres (the deadlock apart).

const app = buildApp();
// Two transactions that take the same two locks crosswise: Postgres stops
// one of them (40P01) and the other goes on.
app.get("/test/deadlock", async () => {
  const lock = (key: number) => sql`select pg_advisory_xact_lock(hashtext('app-error-handler.test'), ${key}::int)`;
  let arrived = 0;
  let bothHere!: () => void;
  const both = new Promise<void>((resolve) => (bothHere = resolve));
  const crosswise = (first: number, second: number) =>
    db.transaction(async (tx) => {
      await tx.execute(lock(first));
      if (++arrived === 2) bothHere();
      await both;
      await tx.execute(lock(second));
    });
  const results = await Promise.allSettled([crosswise(1, 2), crosswise(2, 1)]);
  const stopped = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
  if (stopped.length !== 1) throw new Error(`${stopped.length} transactions were stopped`);
  throw stopped[0]!.reason;
});

beforeAll(async () => {
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe("global error handler", () => {
  it("maps an empty JSON body to 400 with a code instead of 500", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers: { "content-type": "application/json" },
      payload: "",
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("invalid-request-body");
  });

  it("maps malformed JSON to 400 as well", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers: { "content-type": "application/json" },
      payload: "{nöt json",
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("invalid-request-body");
  });

  it("answers a deadlock with 409 concurrent-update, not 500", async () => {
    const res = await app.inject({ method: "GET", url: "/test/deadlock" });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe("concurrent-update");
  });

  it("keeps zod validation at 400 and adds a code", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers: { "content-type": "application/json" },
      payload: JSON.stringify({ email: "not-an-email" }),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("validation-failed");
  });
});

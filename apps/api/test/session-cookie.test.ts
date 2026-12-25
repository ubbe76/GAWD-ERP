import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@navet/db";
import { buildApp } from "../src/app.js";
import { sessionCookieSecure } from "../src/modules/auth/service/session-cookie.js";

// Secure on the session cookie. An empty COOKIE_SECURE — what docker compose
// makes of an unset one — follows the page the person signs in from; until
// 0.8.57 it gave a cookie without Secure on https too.

const HTTPS = "https://gawd.example.se";
const LAN = "http://192.168.1.20:3000";

describe("sessionCookieSecure", () => {
  it("follows the page's address when COOKIE_SECURE is empty or unset", () => {
    for (const COOKIE_SECURE of [undefined, "", "  "]) {
      expect(sessionCookieSecure(HTTPS, { COOKIE_SECURE, WEB_ORIGIN: LAN }), String(COOKIE_SECURE)).toBe(true);
      expect(sessionCookieSecure(LAN, { COOKIE_SECURE, WEB_ORIGIN: HTTPS }), String(COOKIE_SECURE)).toBe(false);
    }
  });

  it("falls back to WEB_ORIGIN without a usable Origin, and to a cookie without Secure without either", () => {
    for (const origin of [undefined, "", "null", "gawd"]) {
      expect(sessionCookieSecure(origin, { WEB_ORIGIN: HTTPS }), String(origin)).toBe(true);
      expect(sessionCookieSecure(origin, { WEB_ORIGIN: `${LAN}, ${HTTPS}` }), String(origin)).toBe(false);
      expect(sessionCookieSecure(origin, {}), String(origin)).toBe(false);
    }
  });

  it("lets a filled-in COOKIE_SECURE decide whatever the address is", () => {
    for (const COOKIE_SECURE of ["true", " TRUE "]) expect(sessionCookieSecure(LAN, { COOKIE_SECURE }), COOKIE_SECURE).toBe(true);
    for (const COOKIE_SECURE of ["false", "0", "nej"]) expect(sessionCookieSecure(HTTPS, { COOKIE_SECURE }), COOKIE_SECURE).toBe(false);
  });
});

describe("the session cookie on the real app", () => {
  const TRUNCATE = sql`TRUNCATE audit_log, user_settings, users CASCADE`;
  const PASSWORD = "ett-tillräckligt-långt-lösenord";
  const NEW_PASSWORD = "ett-annat-tillräckligt-långt";
  let app: ReturnType<typeof buildApp>;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });
  beforeEach(async () => {
    await db.execute(TRUNCATE);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  afterAll(async () => {
    await app.close();
    await db.execute(TRUNCATE);
  });

  const post = (url: string, origin: string, payload: object, cookie?: string) =>
    app.inject({ method: "POST", url: `/api/v1${url}`, headers: { origin, ...(cookie ? { cookie } : {}) }, payload });
  const session = (res: { cookies: { name: string; value: string; secure?: boolean }[] }) => res.cookies.find((c) => c.name === "session")!;

  it("is Secure from an https address and not from http, at registration, login and a new password", async () => {
    // As the container gets it from docker-compose.yml with no COOKIE_SECURE in .env.
    vi.stubEnv("COOKIE_SECURE", "");
    const registered = await post("/auth/register", HTTPS, {
      email: "admin@example.com",
      password: PASSWORD,
      name: "Admin",
      setupCode: app.setup.code.code,
    });
    expect({ status: registered.statusCode, secure: session(registered).secure ?? false }).toEqual({ status: 201, secure: true });

    const lan = await post("/auth/login", LAN, { email: "admin@example.com", password: PASSWORD });
    expect({ status: lan.statusCode, secure: session(lan).secure ?? false }).toEqual({ status: 200, secure: false });
    const https = await post("/auth/login", HTTPS, { email: "admin@example.com", password: PASSWORD });
    expect({ status: https.statusCode, secure: session(https).secure ?? false }).toEqual({ status: 200, secure: true });

    const changed = await post(
      "/me/password",
      HTTPS,
      { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
      `session=${session(https).value}`
    );
    expect({ status: changed.statusCode, secure: session(changed).secure ?? false }).toEqual({ status: 204, secure: true });
  });

  it("keeps the installers' COOKIE_SECURE=false and a COOKIE_SECURE=true", async () => {
    vi.stubEnv("COOKIE_SECURE", "false");
    const off = await post("/auth/register", HTTPS, {
      email: "admin@example.com",
      password: PASSWORD,
      name: "Admin",
      setupCode: app.setup.code.code,
    });
    expect(session(off).secure ?? false).toBe(false);
    vi.stubEnv("COOKIE_SECURE", "true");
    const on = await post("/auth/login", LAN, { email: "admin@example.com", password: PASSWORD });
    expect(session(on).secure ?? false).toBe(true);
  });
});

describe("docker-compose.yml", () => {
  it("passes an unset COOKIE_SECURE on as an empty value, which must mean the same as none", () => {
    const compose = readFileSync(new URL("../../../docker-compose.yml", import.meta.url), "utf8");
    expect(compose).toContain("COOKIE_SECURE: ${COOKIE_SECURE:-}");
  });
});

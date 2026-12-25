import { describe, expect, it } from "vitest";
import {
  companyCodeOfDatabase,
  FIRST_COMPANY_CODE,
  firstCompany,
  furtherCompany,
  isCompanyCode,
} from "../src/companies/company-context.js";
import { routeOf } from "../src/companies/company-front.js";

// Flera företag, the rules without a database: what a company is called and
// which company a call is for. The rest is in companies.integration.test.ts.

const ENV = { DATABASE_URL: "postgresql://erp:hemligt%40ord@postgres:5432/erp?sslmode=disable", JWT_SECRET: "installationens" };

describe("a company's context", () => {
  it("is the installation as it always was for the first company", () => {
    expect(firstCompany(ENV)).toEqual({
      code: "1",
      databaseName: "erp",
      databaseUrl: ENV.DATABASE_URL,
      jwtSecret: "installationens",
      sessionCookie: "session",
    });
  });

  it("gives a further company its own database, cookie and signing key on the same server", () => {
    const first = firstCompany(ENV);
    const second = furtherCompany(first, "bolag", "foretag_bolag");
    expect(second).toMatchObject({
      code: "bolag",
      databaseName: "foretag_bolag",
      databaseUrl: "postgresql://erp:hemligt%40ord@postgres:5432/foretag_bolag?sslmode=disable",
      sessionCookie: "session_bolag",
    });
    expect(second.jwtSecret).toMatch(/^[0-9a-f]{64}$/);
    // The same company gets the same key at every start, another database and
    // another installation never.
    expect(furtherCompany(first, "bolag", "foretag_bolag").jwtSecret).toBe(second.jwtSecret);
    expect(furtherCompany(first, "annat", "foretag_annat").jwtSecret).not.toBe(second.jwtSecret);
    expect(furtherCompany(firstCompany({ ...ENV, JWT_SECRET: "en annan" }), "bolag", "foretag_bolag").jwtSecret).not.toBe(second.jwtSecret);
  });

  it("takes codes of 2–10 lower-case letters and digits that begin with a letter, never the first company's", () => {
    for (const code of ["ab", "bolag", "bolag2", "abcdefghij"]) expect(isCompanyCode(code), code).toBe(true);
    for (const code of [FIRST_COMPANY_CODE, "", "a", "2bolag", "Bolag", "bo-lag", "bo_lag", "bolåg", "abcdefghijk", "../erp", "bolag\n"]) {
      expect(isCompanyCode(code), JSON.stringify(code)).toBe(false);
    }
    expect(() => furtherCompany(firstCompany(ENV), "1", "erp")).toThrow(/not a company code/);
  });

  it("reads the code from the database's name and leaves other databases alone", () => {
    expect(companyCodeOfDatabase("foretag_bolag")).toBe("bolag");
    for (const name of ["erp", "postgres", "foretag_", "foretag_Bolag", "foretag_bolag_ny", "foretag_bolag-2026", "gammalt_foretag_bolag"]) {
      expect(companyCodeOfDatabase(name), name).toBeNull();
    }
  });
});

describe("which company a call is for", () => {
  const SESSION = "gawd=1; session=abc";
  const ONE = new Set(["session"]);
  const TWO = new Set(["session", "session_bolag"]);

  it("is the first company for every address without /foretag/, whatever the cookies, when there is one company", () => {
    for (const url of ["/api/v1/articles?search=a", "/", "/api/v1/me/settings", "/okänd", "/foretagare", "/healthy"]) {
      expect(routeOf(url, SESSION, ONE), url).toEqual({ kind: "company", code: "1", url });
    }
  });

  it("is the company in the address, with the prefix taken off", () => {
    expect(routeOf("/foretag/bolag/api/v1/articles?search=/foretag/annat/api/v1", SESSION, TWO)).toEqual({
      kind: "company",
      code: "bolag",
      url: "/api/v1/articles?search=/foretag/annat/api/v1",
    });
    expect(routeOf("/foretag/1/api/v1", SESSION, TWO)).toEqual({ kind: "company", code: "1", url: "/api/v1" });
    expect(routeOf("/foretag/bolag/api/v1?x=1", undefined, TWO)).toEqual({ kind: "company", code: "bolag", url: "/api/v1?x=1" });
  });

  it("is nobody for an address under /foretag/ that is not a company's API", () => {
    for (const url of [
      "/foretag",
      "/foretag/",
      "/foretag/bolag",
      "/foretag/bolag/",
      "/foretag/bolag/health",
      "/foretag/bolag/api/v2/articles",
      "/foretag/bolag/api/v1x",
      "/foretag//api/v1/articles",
      "/foretag/bolag/../annat/api/v1/articles",
      "/foretag/bolag/foretag/annat/api/v1/articles",
    ]) {
      expect(routeOf(url, SESSION, TWO), url).toEqual({ kind: "not-found" });
    }
  });

  it("refuses to guess when someone is signed in and there are several companies", () => {
    for (const cookies of ["session=abc", SESSION, "session_bolag=abc", "a=b;session_bolag=abc", "session=", "a=b; session =abc", "\tsession_bolag\t=abc"]) {
      expect(routeOf("/api/v1/articles", cookies, TWO), cookies).toEqual({ kind: "not-stated" });
    }
    // Not signed in: webhooks, API clients and plugins with the addresses
    // they were given before there were several. Nor is another program's
    // cookie on the same host a session here.
    for (const cookies of [undefined, "", "annan_session=abc", "sessionen=1", "theme=session", "session_id=abc", "session_annat=abc", "session", "a=session=b"]) {
      expect(routeOf("/api/v1/oauth/token", cookies, TWO), String(cookies)).toEqual({ kind: "company", code: "1", url: "/api/v1/oauth/token" });
    }
  });

  it("answers /health for the installation", () => {
    expect(routeOf("/health", SESSION, TWO)).toEqual({ kind: "health" });
    expect(routeOf("/health?x", undefined, ONE)).toEqual({ kind: "health" });
  });
});

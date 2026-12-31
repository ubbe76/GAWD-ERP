import { afterAll, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { desc, eq, sql } from "drizzle-orm";
import { ZodError } from "zod";
import { auditLog, db, systemSettings } from "@navet/db";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { createCompanyRegisterService, SCB_BASE_URL } from "../src/modules/system/service/company-register.js";
import { NUMBER_ERRORS, isSearchableName, nameVariants, parseCompanyQuery, toCompany } from "../src/modules/system/service/company-register-answer.js";
import { fromCapitals } from "../src/modules/system/service/capitals.js";
import { companyRegisterRoutes } from "../src/modules/system/routes/company-register.routes.js";
import { compareAddresses, compareNames, compareNumbers } from "../../web/lib/companyRegister";

// Företagsregistret: SCB is a fake fetch (test/setup.ts refuses the real one),
// the companies are invented and only the check digits are right.

const scbCompany = (over: Record<string, unknown> = {}) => ({
  peOrgNr: "165599990016",
  orgNr: "5599990016",
  namn: "Exempelsvets  Aktiebolag",
  postAdress: { gatuAdress: "Provgatan 1", coAdress: "", postNr: "12345", postOrt: "EXEMPELSTAD" },
  ftgStat: "1",
  momsStat: "1",
  fSkattStat: "1",
  bolStat: "0",
  ...over,
});

let calls: { url: string; init: RequestInit }[] = [];
let reply: (url: string) => Response | Promise<Response> = () => new Response(null, { status: 404 });
const logged: unknown[] = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const service = createCompanyRegisterService({
  db,
  audit: createAuditRepository(db),
  fetch: (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    calls.push({ url: String(input), init: init! });
    return reply(String(input));
  }) as typeof fetch,
  log: (entry) => logged.push(entry),
});

function buildApp() {
  const app = Fastify();
  app.setErrorHandler((err, _req, res) => {
    if (err instanceof ZodError) return res.code(400).send({ code: "validation-failed" });
    throw err;
  });
  app.addHook("preHandler", async (req) => {
    req.user = { id: null, role: "admin" } as never;
  });
  app.register(companyRegisterRoutes, { service });
  return app;
}
const post = (app: FastifyInstance, url: string, payload: object) => app.inject({ method: "POST", url: `/company-register/${url}`, payload });
const search = async (q: string) => (await post(buildApp(), "search", { q })).json();

const removeKey = () => db.delete(systemSettings).where(eq(systemSettings.key, "company_register_api_key"));
beforeEach(async () => {
  calls = [];
  logged.length = 0;
  reply = () => new Response(null, { status: 404 });
  await service.updateSettings({ apiKey: "hemlig-nyckel" }, null);
});
afterAll(removeKey);

describe("what was typed", () => {
  it("reads a number however it is written, and a name as a name", () => {
    const number = { kind: "number", orgNumber: "559999-0016", registerIds: ["165599990016"] };
    for (const text of ["559999-0016", "5599990016", " 559999 0016 ", "16559999-0016", "SE559999001601", "se 559999-0016 01"]) {
      expect(parseCompanyQuery(text), text).toEqual(number);
    }
    for (const name of ["Exempelsvets", "3M Prov AB", "1177", "24/7 Prov"]) expect(parseCompanyQuery(name), name).toEqual({ kind: "name", name });
  });

  it("tells a wrong check digit from a wrong length", () => {
    expect(parseCompanyQuery("559999-0017")).toEqual({ kind: "bad-number", error: NUMBER_ERRORS.checkDigit });
    expect(parseCompanyQuery("559999-001")).toEqual({ kind: "bad-number", error: NUMBER_ERRORS.length });
  });

  it("tries both centuries for a sole trader without one, only the written one otherwise", () => {
    expect(parseCompanyQuery("650101-0018")).toMatchObject({ registerIds: ["196501010018", "206501010018"] });
    expect(parseCompanyQuery("19650101-0018")).toMatchObject({ orgNumber: "650101-0018", registerIds: ["196501010018"] });
  });

  it("never asks for a name that is only punctuation", () => {
    expect(isSearchableName("..")).toBe(false);
    expect(isSearchableName("a.")).toBe(false);
    expect(isSearchableName("Åå")).toBe(true);
  });
});

describe("a register text in capitals", () => {
  it("is written the way people write", () => {
    const cases: [string, string][] = [
      ["PROVBY PLÅT OCH SVETS AB", "Provby Plåt och Svets AB"],
      ["AKTIEBOLAGET ÅKERS MEK. VERKSTAD", "Aktiebolaget Åkers Mek. Verkstad"],
      ["EXEMPELSVETS I PROVBY AKTIEBOLAG (PUBL)", "Exempelsvets i Provby Aktiebolag (publ)"],
      ["I PROVBY AB", "I Provby AB"],
      ["PROV-SVENSSON, NILS-ERIK J", "Prov-Svensson, Nils-Erik J"],
      ["BRF PROVET 3", "Brf Provet 3"],
      ["XZB VVS & EL HB", "XZB VVS & El HB"],
      ["3D PROV AB", "3D Prov AB"],
      ["C/O PROVSSON", "c/o Provsson"],
      ["PROVGATAN 12B LGH 1101", "Provgatan 12B lgh 1101"],
      ["BOX 12", "Box 12"],
      ["ABC AB", "Abc AB"],
      ["ÖSTRA PROVBY", "Östra Provby"],
      ["", ""],
    ];
    for (const [from, to] of cases) expect(fromCapitals(from), from).toBe(to);
  });

  it("but not when somebody has chosen the letters", () => {
    for (const name of ["Provsvets AB", "eXempel AB", "iPROV AB"]) expect(fromCapitals(name)).toBe(name);
  });

  it("in the name, the street and the town of an answer, and still agrees with the card", () => {
    const company = toCompany(scbCompany({ namn: "EXEMPELSVETS  AKTIEBOLAG", postAdress: { coAdress: "C/O PROV", gatuAdress: "PROVGATAN 1", postNr: "12345", postOrt: "PROVBY" } }))!;
    expect(company).toMatchObject({ name: "Exempelsvets Aktiebolag", address: "c/o Prov\nProvgatan 1", city: "Provby" });
    expect(compareNames("EXEMPELSVETS AB", company.name)).toBe("same");
  });
});

describe("the legal form in a name", () => {
  it("is asked for in both spellings, and left out as the wider search", () => {
    expect(nameVariants("Prov Syd AB")).toEqual({ spellings: ["Prov Syd AB", "Prov Syd Aktiebolag"], wider: "Prov Syd" });
    expect(nameVariants("prov  aktiebolag (publ)")).toEqual({ spellings: ["prov AB", "prov Aktiebolag"], wider: "prov" });
    expect(nameVariants("AB Prov")).toEqual({ spellings: ["AB Prov", "Aktiebolaget Prov"], wider: "Prov" });
    expect(nameVariants("Provs Handelsbolag")).toEqual({ spellings: ["Provs HB", "Provs Handelsbolag"], wider: "Provs" });
    for (const name of ["Provab", "Absolut Prov", "Prov"]) expect(nameVariants(name), name).toEqual({ spellings: [name], wider: null });
    expect(nameVariants("X AB").wider).toBeNull();
  });

  it("finds the company registered with the other spelling; the wider search only when neither is there", async () => {
    const asked = () => calls.map((c) => decodeURIComponent(new URL(c.url).pathname.split("/namn/")[1]!));
    reply = (url) => json({ jes: url.includes("Exempelsvets%20Aktiebolag") ? [scbCompany()] : [] });
    expect((await search("Exempelsvets AB")).hits).toHaveLength(1);
    expect(asked()).toEqual(["Exempelsvets AB", "Exempelsvets Aktiebolag"]);
    calls = [];
    reply = (url) => json({ jes: url.includes("Exempelsvets?") ? [scbCompany({ namn: "Exempelsvets i Provby AB" })] : [] });
    expect((await search("Exempelsvets AB")).hits).toHaveLength(1);
    expect(asked()).toEqual(["Exempelsvets AB", "Exempelsvets Aktiebolag", "Exempelsvets"]);
  });
});

describe("search", () => {
  it("finds one company by number, with the key in the header only", async () => {
    reply = () => json(scbCompany());
    const answer = await search("559999-0016");
    expect(answer).toEqual({
      orgNumber: "559999-0016",
      numberError: null,
      configured: true,
      company: {
        registerId: "165599990016",
        orgNumber: "559999-0016",
        name: "Exempelsvets Aktiebolag",
        address: "Provgatan 1",
        postalCode: "123 45",
        city: "Exempelstad",
        active: true,
        vatRegistered: true,
        vatNumber: "SE559999001601",
        fSkatt: true,
        warnings: [],
      },
      hits: [],
      more: false,
    });
    expect(calls.map((c) => c.url)).toEqual([`${SCB_BASE_URL}/juridiskaenheter/165599990016/full`]);
    expect(calls[0]!.init.headers).toMatchObject({ "X-API-Key": "hemlig-nyckel" });
    expect(calls[0]!.init.redirect).toBe("error");
  });

  it("lists the names, those in business first, and says when there are more", async () => {
    reply = () =>
      json({
        jes: [
          scbCompany({ namn: "Prov C", ftgStat: "9" }),
          scbCompany({ namn: "Prov B" }),
          // Numbers for text, and no address: as SCB's documents allow.
          { peOrgNr: "165560000001", namn: "Prov A", ftgStat: 1, postAdress: null },
        ],
        pagination: { hasMore: true, limit: 50, nextCursorId: 9 },
      });
    const answer = await search("Prov & Söner/x");
    expect(answer.hits.map((h: { name: string; active: boolean }) => [h.name, h.active])).toEqual([["Prov A", true], ["Prov B", true], ["Prov C", false]]);
    expect(answer).toMatchObject({ more: true, company: null, orgNumber: null });
    expect(answer.hits[0]).toMatchObject({ registerId: "165560000001", orgNumber: "556000-0001", address: null, postalCode: null, city: null });
    expect(calls[0]!.url).toBe(`${SCB_BASE_URL}/juridiskaenheter/namn/Prov%20%26%20S%C3%B6ner%2Fx?limit=50`);
  });

  it("answers empty when SCB has no such company, trying both centuries", async () => {
    expect(await search("650101-0018")).toMatchObject({ orgNumber: "650101-0018", company: null, configured: true });
    expect(calls).toHaveLength(2);
    expect(await search("Finns inte")).toMatchObject({ hits: [], more: false });
  });

  it("checks the number without a call: a wrong check digit, and with no key saved", async () => {
    expect(await search("559999-0017")).toMatchObject({ numberError: NUMBER_ERRORS.checkDigit, company: null });
    await removeKey();
    expect(await search("559999-0016")).toMatchObject({ configured: false, orgNumber: "559999-0016", numberError: null });
    expect(await search("Prov")).toMatchObject({ configured: false, hits: [] });
    expect(calls).toHaveLength(0);
  });

  it("opens one of the hits, 404 when it is gone, 400 for anything but twelve digits", async () => {
    const app = buildApp();
    reply = () => json(scbCompany());
    expect((await post(app, "company", { number: "165599990016" })).json()).toMatchObject({ name: "Exempelsvets Aktiebolag" });
    reply = () => new Response(null, { status: 404 });
    expect((await post(app, "company", { number: "165599990016" })).statusCode).toBe(404);
    expect((await post(app, "company", { number: "../count" })).statusCode).toBe(400);
    expect((await post(app, "search", { q: "a" })).statusCode).toBe(400);
  });

  it("leaves what was searched for out of the request log", async () => {
    let log = "";
    const app = Fastify({ logger: { stream: { write: (line: string) => void (log += line) } } });
    await app.register(companyRegisterRoutes, { service });
    reply = () => json(scbCompany());
    await post(app, "search", { q: "650101-0018" });
    await post(app, "company", { number: "196501010018" });
    expect(log).toContain("/company-register/search");
    expect(log).not.toMatch(/650101-?0018/);
  });

  it("answers what went wrong, and logs neither the search nor the key", async () => {
    const app = buildApp();
    const cases: [() => Response | Promise<Response>, number, string][] = [
      [() => json({}, 401), 409, "unauthorized"],
      [() => json({}, 429), 502, "rate-limited"],
      [() => json({}, 503), 502, "unavailable"],
      [() => json({}, 400), 502, "unexpected"],
      [() => new Response("<html>"), 502, "unexpected"],
      [() => json({ namn: "utan nummer" }), 502, "unexpected"],
      [() => Promise.reject(new TypeError("hemlig-nyckel i felet")), 502, "unavailable"],
    ];
    for (const [answer, status, reason] of cases) {
      reply = answer;
      const res = await post(app, "search", { q: "650101-0018" });
      expect(res.statusCode, reason).toBe(status);
      expect(res.json(), reason).toMatchObject({ code: "company-register-unavailable", reason });
    }
    expect(logged).toHaveLength(cases.length);
    expect(JSON.stringify(logged)).not.toMatch(/hemlig|650101/);
  });
});

describe("warnings", () => {
  const warnings = (over: Record<string, unknown>) => toCompany(scbCompany(over))!.warnings;
  it("names konkurs, avregistrering and an inactive company, nothing about an earlier state that is over", () => {
    expect(warnings({ bolStat: 20 })).toEqual(["Företaget är i konkurs."]);
    expect(warnings({ bolStat: "52" })).toEqual(["Företaget är avregistrerat hos Bolagsverket."]);
    expect(warnings({ ftgStat: "9", momsStat: "9", fSkattStat: "9" })).toEqual([expect.stringContaining("inte verksamt")]);
    expect(warnings({ bolStat: "34" })).toEqual([]);
  });
  it("gives no VAT number to a company that is not registered for VAT — a fact, not a warning", () => {
    expect(toCompany(scbCompany({ momsStat: "0", fSkattStat: "0" }))).toMatchObject({ vatRegistered: false, vatNumber: null, fSkatt: false, warnings: [] });
    expect(toCompany(scbCompany({ momsStat: 3 }))).toMatchObject({ vatNumber: "SE559999001601" });
  });
});

describe("settings", () => {
  it("keeps the key write-only, keeps it on an empty text and removes it on null; the log has its name only", async () => {
    const app = buildApp();
    const patch = (apiKey: unknown) => app.inject({ method: "PATCH", url: "/company-register-settings", payload: { apiKey } });
    expect((await patch("ny-nyckel")).json()).toEqual({ apiKeySet: true });
    expect((await patch("")).json()).toEqual({ apiKeySet: true });
    expect((await app.inject({ url: "/company-register-settings" })).json()).toEqual({ apiKeySet: true });
    const [entry] = await db.select().from(auditLog).where(eq(auditLog.entityType, "company_register_settings")).orderBy(desc(auditLog.createdAt)).limit(1);
    expect(entry!.detail).toEqual({ keys: ["company_register_api_key"] });
    expect((await patch(null)).json()).toEqual({ apiKeySet: false });
    expect((await app.inject({ url: "/company-register" })).json()).toEqual({ configured: false });
    expect((await patch(undefined)).statusCode).toBe(400);
    await db.execute(sql`DELETE FROM audit_log WHERE entity_type = 'company_register_settings'`);
  });
});

describe("the card against the register (web)", () => {
  it("does not mind how the legal form is written, but a different name is different", () => {
    for (const card of ["Exempelsvets AB", "AB Exempelsvets", "exempelsvets aktiebolag (publ)", "Aktiebolaget Exempelsvets"]) {
      expect(compareNames(card, "Exempelsvets Aktiebolag"), card).toBe("same");
    }
    expect(compareNames("Exempelsvets HB", "Exempelsvets Aktiebolag")).toBe("different");
    expect(compareNames("Exempelsvets Syd AB", "Exempelsvets Aktiebolag")).toBe("different");
    expect(compareNames(" ", "Exempelsvets Aktiebolag")).toBe("missing");
  });

  it("accepts any of the card's addresses", () => {
    const register = { address: "Provgatan 1", postalCode: "123 45", city: "EXEMPELSTAD" };
    const empty = { address: null, postalCode: null, city: null };
    const other = { address: "Annangatan 2", postalCode: "12345", city: "Exempelstad" };
    expect(compareAddresses([other, { address: "Provgatan 1\n", postalCode: "12345", city: "Exempelstad" }], register)).toBe("same");
    expect(compareAddresses([other, empty], register)).toBe("different");
    expect(compareAddresses([empty], register)).toBe("missing");
  });

  it("compares numbers without their hyphens and century", () => {
    expect(compareNumbers("16 5599990016", "559999-0016")).toBe("same");
    expect(compareNumbers("se559999001601", "SE559999001601")).toBe("same");
    expect(compareNumbers("559999-0017", "559999-0016")).toBe("different");
    expect(compareNumbers("", "559999-0016")).toBe("missing");
  });
});

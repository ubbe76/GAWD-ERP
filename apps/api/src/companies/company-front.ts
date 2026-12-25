import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { errorBody } from "../modules/system/service/error-body.js";
import { FIRST_COMPANY_CODE } from "./company-context.js";
import { CompanyNotFoundError, CompanyNotStatedError, CompanyUnavailableError } from "./company-errors.js";
import type { RunningCompany } from "./company-runtime.js";

// The receiver: the process's one HTTP server. It decides which company a
// call is for and hands it over untouched to that company's app — body,
// socket and client address included.
//
//   /foretag/<kod>/api/v1/…   that company (the prefix is taken off)
//   anything else             the first company, as before several existed
//   /health                   the installation's own
//
// The address is the ONLY thing that chooses. Never a cookie: the browser's
// tabs share it, so a switch in one tab sent 12 of 16 actions in another to
// the wrong company (tried 2026-12-25). With several companies a signed-in
// call that names none is therefore refused — a forgotten link shows.

export type Route =
  | { kind: "health" }
  | { kind: "company"; code: string; url: string }
  | { kind: "not-found" }
  | { kind: "not-stated" };

const COMPANY_PATH = /^\/foretag\/([^/?#]+)(\/api\/v1(?:[/?].*)?)$/;

// The cookie names as the apps' own parser reads them (@fastify/cookie trims
// the blanks around a name). Only the companies' own names count: another
// program on the same host may well set a session_id.
function isSignedIn(cookies: string, sessionCookies: ReadonlySet<string>): boolean {
  return cookies.split(";").some((pair) => pair.includes("=") && sessionCookies.has(pair.slice(0, pair.indexOf("=")).trim()));
}

// sessionCookies: one name per company in the installation.
export function routeOf(url: string, cookies: string | undefined, sessionCookies: ReadonlySet<string>): Route {
  const path = url.split("?", 1)[0]!;
  if (path === "/health") return { kind: "health" };
  if (path === "/foretag" || path.startsWith("/foretag/")) {
    const match = COMPANY_PATH.exec(url);
    return match ? { kind: "company", code: match[1]!, url: match[2]! } : { kind: "not-found" };
  }
  if (sessionCookies.size > 1 && cookies !== undefined && isSignedIn(cookies, sessionCookies)) return { kind: "not-stated" };
  return { kind: "company", code: FIRST_COMPANY_CODE, url };
}

export interface FrontCompanies {
  find(code: string): RunningCompany | null;
  // Empty until the installation's companies are known.
  list(): RunningCompany[];
  healthy(): boolean;
}

// What the browser may read when the web is on another address than the API
// (NEXT_PUBLIC_API_URL). The apps answer for themselves with the same value
// and methods (@fastify/cors in app.ts); this is for the receiver's own
// answers, so that a closed company does not look like a broken network.
const METHODS = "GET, HEAD, POST, PUT, PATCH, DELETE";

export function createCompanyFront(companies: FrontCompanies, version: string | null, webOrigin?: string): Server {
  function answer(req: IncomingMessage, res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
    const json = JSON.stringify(body);
    res.writeHead(status, {
      "content-type": "application/json; charset=utf-8",
      "content-length": String(Buffer.byteLength(json)),
      "x-content-type-options": "nosniff",
      ...fromWeb(req),
      ...headers,
    });
    res.end(req.method === "HEAD" ? undefined : json);
  }

  function fromWeb(req: IncomingMessage): Record<string, string> {
    if (!webOrigin || req.headers.origin !== webOrigin) return {};
    return { "access-control-allow-origin": webOrigin, "access-control-allow-credentials": "true", vary: "Origin" };
  }

  // The browser's question before the call itself: yes, so that the call gets
  // its 503 or 404 with a text.
  function preflight(req: IncomingMessage, res: ServerResponse): boolean {
    if (req.method !== "OPTIONS" || !req.headers["access-control-request-method"] || !webOrigin || req.headers.origin !== webOrigin) return false;
    const asked = req.headers["access-control-request-headers"];
    res.writeHead(204, {
      ...fromWeb(req),
      "access-control-allow-methods": METHODS,
      ...(asked ? { "access-control-allow-headers": asked, vary: "Origin, Access-Control-Request-Headers" } : {}),
    });
    res.end();
    return true;
  }

  const server = createServer((req, res) => {
    const all = companies.list();
    const route = routeOf(req.url ?? "/", req.headers.cookie, new Set(all.map((c) => c.context.sessionCookie)));
    if (route.kind === "health") {
      // 200 once every company has been tried and at least one is open.
      // docker-compose.yml waits for it before the web starts, and `gawd
      // uppdatera` for the web.
      const healthy = companies.healthy();
      return answer(req, res, healthy ? 200 : 503, {
        status: healthy ? "ok" : "starting",
        version,
        companies: all.map((c) => ({ code: c.context.code, state: c.state })),
      });
    }
    const unavailable = (starting: boolean) =>
      answer(req, res, 503, errorBody(new CompanyUnavailableError(starting)), { "retry-after": "5" });
    const company = route.kind === "company" ? companies.find(route.code) : null;
    if (!company?.app && preflight(req, res)) return;
    if (all.length === 0) return unavailable(true);
    if (route.kind === "not-stated") return answer(req, res, 409, errorBody(new CompanyNotStatedError()));
    if (route.kind === "not-found" || !company) return answer(req, res, 404, errorBody(new CompanyNotFoundError()));
    if (!company.app) return unavailable(company.state === "starting");
    req.url = route.url;
    company.app.routing(req, res);
  });

  // What Fastify sets on a server of its own (lib/server.js, 5.12): Node's
  // five minutes for a whole request would end a large upload on a slow
  // line, and its five seconds of keep-alive are shorter than a proxy's.
  server.keepAliveTimeout = 72_000;
  server.requestTimeout = 0;
  server.setTimeout(0);
  return server;
}

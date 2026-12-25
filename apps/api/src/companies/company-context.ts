import { createHmac } from "node:crypto";
import { DEFAULT_DATABASE_URL } from "@navet/db";

// Flera företag i samma installation, etapp 1: what tells one company from
// another inside the process. Every company has a database of its own in the
// same Postgres and a Fastify app of its own (buildApp) in the same process;
// the receiver (company-front.ts) hands each call to the right one.
//
// The first company is the installation as it always was: the database in
// DATABASE_URL, JWT_SECRET as it is and the cookie `session` — so nobody is
// logged out and nothing in .env changes.

export interface CompanyContext {
  // Short, lower case and permanent: it is in the database's name, bookmarks,
  // mail links, webhook addresses and the cookie's name.
  code: string;
  databaseName: string;
  databaseUrl: string;
  // Signs the sessions, the API clients' tokens and the terminal code's proof.
  jwtSecret: string;
  sessionCookie: string;
}

// The first company's code, always. The others begin with a letter, so no
// company can be given it.
export const FIRST_COMPANY_CODE = "1";
const CODE = /^[a-z][a-z0-9]{1,9}$/;
export const COMPANY_DATABASE_PREFIX = "foretag_";
export const FIRST_SESSION_COOKIE = "session";

export function isCompanyCode(code: string): boolean {
  return CODE.test(code);
}

// The code in a database's name, or null for a database that is not a
// company's (the first company's, a copy being read in, something else).
export function companyCodeOfDatabase(name: string, prefix = COMPANY_DATABASE_PREFIX): string | null {
  if (!name.startsWith(prefix)) return null;
  const code = name.slice(prefix.length);
  return isCompanyCode(code) ? code : null;
}

const databaseNameOf = (url: string) => decodeURIComponent(new URL(url).pathname.slice(1));

export function firstCompany(env: Record<string, string | undefined> = process.env): CompanyContext {
  const databaseUrl = env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  return {
    code: FIRST_COMPANY_CODE,
    databaseName: databaseNameOf(databaseUrl),
    databaseUrl,
    // Dev-only fallback, the same pattern as the database's — docker-compose.yml
    // refuses to start without a JWT_SECRET.
    jwtSecret: env.JWT_SECRET ?? "dev-secret-change-me",
    sessionCookie: FIRST_SESSION_COOKIE,
  };
}

// A further company. Its signing key comes from the installation's
// JWT_SECRET and the database's NAME: unique in the server, and not part of a
// copy — a database copied to another company would otherwise accept the
// first one's logins, for writing too (tried 2026-12-25).
export function furtherCompany(first: CompanyContext, code: string, databaseName: string): CompanyContext {
  if (!isCompanyCode(code)) throw new Error(`"${code}" is not a company code`);
  const url = new URL(first.databaseUrl);
  url.pathname = `/${encodeURIComponent(databaseName)}`;
  return {
    code,
    databaseName,
    databaseUrl: url.toString(),
    jwtSecret: createHmac("sha256", first.jwtSecret).update(`gawd:database:${databaseName}`).digest("hex"),
    sessionCookie: `${FIRST_SESSION_COOKIE}_${code}`,
  };
}

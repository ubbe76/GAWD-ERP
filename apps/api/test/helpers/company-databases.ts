import postgres from "postgres";
import { firstCompany, furtherCompany, type CompanyContext } from "../../src/companies/company-context.js";

// Flera företag: further companies' databases for a test. Their names begin
// with this worker's own test database, so two workers never meet and the
// name always holds "test". Dropped by the same test that made them.

export const TEST_COMPANY_PREFIX = `${firstCompany().databaseName}_foretag_`;

export function testCompany(code: string): CompanyContext {
  return furtherCompany(firstCompany(), code, `${TEST_COMPANY_PREFIX}${code}`);
}

async function onServer<T>(run: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const url = new URL(process.env.DATABASE_URL!);
  url.pathname = "/postgres";
  const sql = postgres(url.toString(), { max: 1, onnotice: () => {} });
  try {
    return await run(sql);
  } finally {
    await sql.end();
  }
}

function assertTestName(name: string) {
  if (!/test/i.test(name) || !name.startsWith(TEST_COMPANY_PREFIX)) throw new Error(`${name} is not a test company's database`);
}

// migrated: a clone of the suite's migrated template with an identity of its
// own — a clone has the original's company_info.id, which copy keeps. empty:
// no tables at all.
export async function createCompanyDatabase(company: CompanyContext, kind: "migrated" | "copy" | "empty" = "migrated"): Promise<void> {
  assertTestName(company.databaseName);
  const template = kind === "empty" ? "template1" : new URL(process.env.TEST_BASE_DATABASE_URL!).pathname.slice(1);
  await onServer(async (sql) => {
    await sql.unsafe(`DROP DATABASE IF EXISTS "${company.databaseName}" WITH (FORCE)`);
    await sql.unsafe(`CREATE DATABASE "${company.databaseName}" TEMPLATE "${template}"`);
  });
  if (kind === "migrated") await inCompany(company, (sql) => sql`update company_info set id = gen_random_uuid()`);
}

export async function dropCompanyDatabase(company: CompanyContext): Promise<void> {
  assertTestName(company.databaseName);
  await onServer((sql) => sql.unsafe(`DROP DATABASE IF EXISTS "${company.databaseName}" WITH (FORCE)`));
}

export async function inCompany<T>(company: CompanyContext, run: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(company.databaseUrl, { max: 1, onnotice: () => {} });
  try {
    return await run(sql);
  } finally {
    await sql.end();
  }
}

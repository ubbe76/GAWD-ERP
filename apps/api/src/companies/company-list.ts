import postgres from "postgres";
import { COMPANY_DATABASE_PREFIX, companyCodeOfDatabase, furtherCompany, type CompanyContext } from "./company-context.js";

// The installation's companies, read from Postgres's own list of databases:
// no list of ours that can forget one, or keep one that is gone. The first
// company always comes first, then the others by code. A database closed for
// connections (being read in or put away) is left out.
//
// Asked through the first company's database, and through Postgres's own when
// that one is away: the others can be opened without it.
export async function listCompanies(first: CompanyContext, prefix = COMPANY_DATABASE_PREFIX): Promise<CompanyContext[]> {
  const maintenance = new URL(first.databaseUrl);
  maintenance.pathname = "/postgres";
  return listThrough(first.databaseUrl, first, prefix).catch((err) =>
    listThrough(maintenance.toString(), first, prefix).catch(() => {
      throw err;
    })
  );
}

async function listThrough(databaseUrl: string, first: CompanyContext, prefix: string): Promise<CompanyContext[]> {
  const client = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  try {
    const rows = await client<{ datname: string }[]>`
      select datname from pg_database
      where datallowconn and not datistemplate and starts_with(datname, ${prefix}) and datname <> ${first.databaseName}
      order by datname collate "C"
    `;
    const companies = [first];
    for (const { datname } of rows) {
      const code = companyCodeOfDatabase(datname, prefix);
      if (code !== null) companies.push(furtherCompany(first, code, datname));
    }
    return companies;
  } finally {
    await client.end({ timeout: 5 });
  }
}

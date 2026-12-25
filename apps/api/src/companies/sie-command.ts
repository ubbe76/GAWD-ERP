import { createDb } from "@navet/db";
import { createEconomyRepository } from "../modules/economy/repository/economy.repository.js";
import { createSieService } from "../modules/economy/service/sie.service.js";
import { createVerificationPoster } from "../modules/economy/service/verification-poster.js";
import { createSystemRepository } from "../modules/system/repository/system.repository.js";
import { readPostingSettings } from "../modules/system/service/posting-settings.js";
import { errorCode, type CommandResult, type Say } from "./command.js";
import { FIRST_COMPANY_CODE, type CompanyContext } from "./company-context.js";
import { listCompanies } from "./company-list.js";

// dist/sie.js <företag> <räkenskapsår> (src/cli/sie.ts): one year's SIE 4 file
// on stdout, for the yearly archive (scripts/offsite-backup.sh arkiv). The same
// file as Ekonomi → SIE gives, but read straight from the company's database:
// no session to forge and no server that has to be up. The messages do not
// mention companies unless one was asked for that does not exist — most
// installations have one, and the script says which it is working on.

export const NO_SUCH_YEAR_EXIT = 3;
export const NO_SUCH_COMPANY_EXIT = 4;

export interface SieCommandDeps {
  // company-context.ts firstCompany().
  first: CompanyContext;
  say: Say;
  // The tests' databases have other names. Never given by the command.
  companyPrefix?: string;
}

export async function sieCommand(args: string[], deps: SieCommandDeps): Promise<CommandResult> {
  const { first, say } = deps;
  const [code, label] = args;
  if (args.length !== 2 || !code || !label) {
    say("Användning: sie.js <företag> <räkenskapsår>, till exempel: sie.js 1 2026");
    return { code: 1, stdout: "" };
  }

  const company = code === FIRST_COMPANY_CODE ? first : (await listCompanies(first, deps.companyPrefix)).find((c) => c.code === code);
  if (!company) {
    say(`Företaget ${code} finns inte här.`);
    return { code: NO_SUCH_COMPANY_EXIT, stdout: "" };
  }

  // Reads and never changes: neither the export nor a mistake here can write.
  const url = new URL(company.databaseUrl);
  url.searchParams.set("default_transaction_read_only", "on");
  const database = createDb(url.toString());
  try {
    const repo = createEconomyRepository(database.db);
    const years = await repo.listFiscalYears();
    const year = years.find((y) => y.label === label);
    if (!year) {
      say(
        years.length === 0
          ? "Det finns inga räkenskapsår."
          : `Räkenskapsåret ${label} finns inte. De som finns: ${years.map((y) => y.label).reverse().join(", ")}.`
      );
      return { code: NO_SUCH_YEAR_EXIT, stdout: "" };
    }
    // As app.ts makes it. The poster books imports; an export never calls it.
    const sie = createSieService({
      db: database.db,
      repo,
      system: createSystemRepository(database.db),
      poster: createVerificationPoster({ read: readPostingSettings }),
      programVersion: "1.0",
    });
    const { content } = await sie.exportFiscalYear(year.id, "gawd");
    return { code: 0, stdout: content };
  } catch (err) {
    // A table or column the program expects is not there: the program is newer
    // than the database, which only the server migrates.
    if (["42P01", "42703"].includes(errorCode(err) ?? "")) {
      say("Databasen hör till en annan version av gawd än programmet. Starta gawd, så görs den om, och försök igen.");
      return { code: 1, stdout: "" };
    }
    throw err;
  } finally {
    await database.close();
  }
}

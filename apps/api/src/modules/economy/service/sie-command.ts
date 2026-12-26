import type { Db } from "@navet/db";
import { errorCode, oneLine, type CommandResult, type Say } from "../../system/service/command-output.js";
import { readPostingSettings } from "../../system/service/posting-settings.js";
import { createSystemRepository } from "../../system/repository/system.repository.js";
import { createEconomyRepository } from "../repository/economy.repository.js";
import { createSieService } from "./sie.service.js";
import { createVerificationPoster } from "./verification-poster.js";

// dist/sie.js <räkenskapsår> (src/cli/sie.ts): one fiscal year's SIE 4 file on
// stdout, for the yearly archive (scripts/offsite-backup.sh arkiv). The same
// file as Ekonomi & lön → SIE-filer gives, but read straight from the
// database: nobody has to be signed in, and the server does not have to be up.
// Only #GEN differs, which says who made the file.

export const NO_SUCH_YEAR_EXIT = 3;

// The name comes from extern-kopia.js ar or from a warning, where every run of
// blanks has become one space (oneLine). Two years that then look the same are
// for the person to tell apart.
const onlyOne = <T>(found: T[]): T | undefined => (found.length === 1 ? found[0] : undefined);

export async function sieCommand(args: string[], deps: { db: Db; say: Say }): Promise<CommandResult<string | Buffer>> {
  const { say } = deps;
  const [label] = args;
  if (args.length !== 1 || !label) {
    say("Användning: sie.js <räkenskapsår>, till exempel: sie.js 2026");
    return { code: 1, stdout: "" };
  }

  try {
    // Neither the export nor a mistake here can write, and what is booked
    // while the file is made is either in all of it or in none.
    return await deps.db.transaction(
      async (tx) => {
        // The repositories ask for a Db; nothing the export reads starts a
        // transaction of its own.
        const db = tx as unknown as Db;
        const repo = createEconomyRepository(db);
        const years = await repo.listFiscalYears();
        const year = years.find((y) => y.label === label) ?? onlyOne(years.filter((y) => oneLine(y.label) === oneLine(label)));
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
          db,
          repo,
          system: createSystemRepository(db),
          poster: createVerificationPoster({ read: readPostingSettings }),
          programVersion: "1.0",
        });
        const { content } = await sie.exportFiscalYear(year.id, "gawd");
        // The script compares this line with what reached it.
        say(`SIE-filen är ${content.length} byte.`);
        return { code: 0, stdout: content };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" }
    );
  } catch (err) {
    // A table or column the program expects is not there: the program is newer
    // than the database, which only the server migrates.
    if (["42P01", "42703"].includes(errorCode(err) ?? "")) {
      say("Databasen hör till en annan version av gawd än programmet. Starta gawd, så görs den om, och försök igen.");
      return { code: 1, stdout: "" };
    }
    throw err;
  }
}

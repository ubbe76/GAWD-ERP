import { runCommand } from "../companies/command.js";
import { firstCompany } from "../companies/company-context.js";
import { sieCommand } from "../companies/sie-command.js";

// Bundled as dist/sie.js (build.mjs) and run by the scripts in a container of
// its own; the file comes on stdout:
//   docker compose run --rm --no-deps -T api node apps/api/dist/sie.js 1 2026 > erp-2026.se
void runCommand((say) => sieCommand(process.argv.slice(2), { first: firstCompany(), say }));

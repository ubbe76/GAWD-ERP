import { fileURLToPath } from "node:url";
import { runCommand } from "../companies/command.js";
import { firstCompany } from "../companies/company-context.js";
import { copyCommand } from "../companies/database-copy.js";

// Bundled as dist/kopia.js (build.mjs) and run by the scripts in a container
// of its own, so it works also when the server does not start:
//   docker compose run --rm --no-deps -T api node apps/api/dist/kopia.js uppgifter erp

// The bundle, apps/api/dist/kopia.js, is one step closer to the root than this
// file (see server.ts).
const toRoot = import.meta.url.endsWith(".ts") ? "../../../.." : "../../..";
const migrationsFolder = fileURLToPath(new URL(`${toRoot}/packages/db/drizzle`, import.meta.url));

void runCommand((say) => copyCommand(process.argv.slice(2), { databaseUrl: firstCompany().databaseUrl, migrationsFolder, say }));

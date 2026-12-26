import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";
import { db } from "@navet/db";
import { runCommand } from "../modules/system/service/command-output.js";
import { offsiteCommand } from "../modules/system/service/offsite-command.js";

// Bundled as dist/extern-kopia.js (build.mjs) and run by the scripts for the
// copies outside the server (scripts/lib/extern.sh), in a container of its own
// or inside the api's:
//   docker compose run --rm --no-deps -T api node apps/api/dist/extern-kopia.js ar

// The bundle, apps/api/dist/extern-kopia.js, is one step closer to the root
// than this file.
const toRoot = import.meta.url.endsWith(".ts") ? "../../../.." : "../../..";
const migrationsFolder = fileURLToPath(new URL(`${toRoot}/packages/db/drizzle`, import.meta.url));

void runCommand((say) =>
  offsiteCommand(process.argv.slice(2), {
    db,
    // The same local fallback as packages/db.
    databaseUrl: process.env.DATABASE_URL ?? "postgresql://erp:erp_dev_password@localhost:5432/erp",
    copyUrl: process.env.PROV_DATABASE_URL,
    migrationsFolder,
    readInput: () => text(process.stdin),
    now: () => new Date(),
    say,
  })
);

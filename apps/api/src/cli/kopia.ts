import { fileURLToPath } from "node:url";
import { runCommand } from "../modules/system/service/command-output.js";
import { copyCommand } from "../modules/system/service/database-copy.js";

// Bundled as dist/kopia.js (build.mjs) and run by scripts/lib/aterstall.sh and
// scripts/lib/titta.sh in a container of its own, so it works also when the
// server does not start:
//   docker compose run --rm --no-deps -T api node apps/api/dist/kopia.js uppgifter erp

// The bundle, apps/api/dist/kopia.js, is one step closer to the root than this
// file.
const toRoot = import.meta.url.endsWith(".ts") ? "../../../.." : "../../..";
const migrationsFolder = fileURLToPath(new URL(`${toRoot}/packages/db/drizzle`, import.meta.url));

// The same local fallback as packages/db.
const databaseUrl = process.env.DATABASE_URL ?? "postgresql://erp:erp_dev_password@localhost:5432/erp";

void runCommand((say) =>
  copyCommand(process.argv.slice(2), { databaseUrl, migrationsFolder, say, viewerPassword: process.env.GAWD_KOPIA_LOSENORD })
);

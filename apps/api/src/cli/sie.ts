import { db } from "@navet/db";
import { sieCommand } from "../modules/economy/service/sie-command.js";
import { runCommand } from "../modules/system/service/command-output.js";

// Bundled as dist/sie.js (build.mjs) and run by scripts/offsite-backup.sh in a
// container of its own; the file comes on stdout:
//   docker compose run --rm --no-deps -T api node apps/api/dist/sie.js 2026/2027 > 2026-2027.se
void runCommand((say) => sieCommand(process.argv.slice(2), { db, say }));

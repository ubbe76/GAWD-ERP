import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import { firstCompany } from "./companies/company-context.js";
import { createCompanyFront } from "./companies/company-front.js";
import { listCompanies } from "./companies/company-list.js";
import { createCompanyRuntime, type CompanyRuntime } from "./companies/company-runtime.js";
import { onUnreadableSecret } from "./modules/system/repository/secret-settings.js";
import { assertSecretsKey } from "./modules/system/service/secrets-key.js";

// The API's process: one HTTP server (company-front.ts), and behind it one
// app per company (company-runtime.ts) — one company in most installations.

const port = Number(process.env.API_PORT ?? 4000);
// npm sets npm_package_version with `npm run dev`; build.mjs bakes in the other.
const version = process.env.APP_VERSION ?? process.env.npm_package_version ?? null;
// Written here and not in packages/db: the same three steps up from
// apps/api/src/server.ts and from the bundle, apps/api/dist/server.js.
const migrationsFolder = fileURLToPath(new URL("../../../packages/db/drizzle", import.meta.url));

// From source (`npm run dev:api`, tsx watch) only an empty database is migrated:
// a branch's migrations, or one still being written, must not run in a database
// in use because a file was saved. The image and `npm start` run them all.
const migrate = import.meta.url.endsWith(".ts") ? "empty" : "all";

// The process's own log lines, in the apps' format (Fastify's logger; this
// instance never listens).
const { log } = Fastify({ logger: true });

// Hemligheterna i databasen: SECRETS_KEY is checked before anything is
// opened — a missing (in production) or malformed key stops the start with
// the instruction, instead of the first saved password failing later.
try {
  const key = assertSecretsKey();
  log.info(
    { fingerprint: key.fingerprint, development: key.development },
    key.development ? "SECRETS_KEY not set — using the development key" : "SECRETS_KEY loaded"
  );
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}
onUnreadableSecret((place) => log.warn({ place }, "secret could not be decrypted with SECRETS_KEY — read as not set"));

let companies: CompanyRuntime | null = null;
// Listening from the first moment: while the databases are migrated the calls
// get 503 (and /health says so) instead of no answer.
const front = createCompanyFront(
  { find: (code) => companies?.find(code) ?? null, list: () => companies?.list() ?? [], healthy: () => companies?.healthy() ?? false },
  version,
  // As in app.ts (@fastify/cors).
  process.env.WEB_ORIGIN ?? "http://localhost:3000"
);

// A fresh installation: print the one-time code /register asks for. Plain
// console output, not the JSON log, so it reads well in `docker compose logs`.
// A code fixed with SETUP_CODE is already in .env and is not echoed.
// Never fatal: a failed lookup must not take the server down after listen.
// The first company only: a further one gets its users when it is created.
async function printSetupCode() {
  const app = companies?.find(firstCompany().code)?.app;
  if (!app) return;
  try {
    if (!(await app.setup.needsSetup())) return;
  } catch (err) {
    log.error(err, "could not check whether the first user exists");
    return;
  }
  const { code, fromEnvironment } = app.setup.code;
  const line = "=".repeat(64);
  console.log(
    [
      line,
      "gawd|ERP har inga användare än. Skapa det första kontot",
      "(administratör) på /register med engångskoden.",
      fromEnvironment
        ? "Engångskoden är SETUP_CODE i .env."
        : `Engångskod: ${code}   (en ny kod skrivs vid varje omstart)`,
      line,
    ].join("\n")
  );
}

// `docker compose stop` (and an update) sends SIGTERM and kills after ten
// seconds: let the calls under way finish, then the background jobs, then
// close the databases — all before that. The calls get most of the time: one
// that is cut has often saved its change, and the user then makes it twice.
let stopping = false;
async function stop(signal: string) {
  if (stopping) return;
  stopping = true;
  log.info({ signal }, "stopping");
  setTimeout(() => {
    log.warn("not everything had closed after nine seconds");
    process.exit(1);
  }, 9_000).unref();
  const answered = new Promise<void>((resolve) => front.close(() => resolve()));
  // Again and again: the web keeps its connections open between the calls.
  const sweep = setInterval(() => front.closeIdleConnections(), 100);
  await Promise.race([answered, new Promise((resolve) => setTimeout(resolve, 7_000))]);
  clearInterval(sweep);
  await companies?.stop().catch((err) => log.error(err, "could not close every company"));
  process.exit(0);
}
process.on("SIGTERM", () => void stop("SIGTERM"));
process.on("SIGINT", () => void stop("SIGINT"));

async function start() {
  await new Promise<void>((resolve, reject) => {
    front.once("error", reject);
    front.listen(port, "0.0.0.0", resolve);
  });
  log.info({ port, version }, "listening");
  const first = firstCompany();
  companies = createCompanyRuntime({ companies: await listCompanies(first), migrationsFolder, migrate, log });
  await companies.start();
  await printSetupCode();
}

start().catch((err) => {
  log.error(err, "gawd could not start");
  process.exit(1);
});

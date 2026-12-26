import { db } from "@navet/db";
import { buildApp } from "./app.js";
import { onUnreadableSecret } from "./modules/system/repository/secret-settings.js";
import { assertSecretsKey } from "./modules/system/service/secrets-key.js";
import { printSetupCode, sealSecretsAtStart, startBackgroundJobs, type BackgroundJobs } from "./start-up.js";

const port = Number(process.env.API_PORT ?? 4000);

// Hemligheterna i databasen: SECRETS_KEY is checked before anything is
// built — a missing (in production) or malformed key stops the start with
// the instruction, instead of the first saved password failing later.
let secretsKeyInfo: ReturnType<typeof assertSecretsKey>;
try {
  secretsKeyInfo = assertSecretsKey();
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}

const app = buildApp();
onUnreadableSecret((place) => app.log.warn({ place }, "secret could not be decrypted with SECRETS_KEY — read as not set"));

// Fastify refuses addHook once listening, so the hook is registered up front
// and reads the jobs through a reference assigned after listen succeeds.
let jobs: BackgroundJobs | null = null;
app.addHook("onClose", async () => {
  await jobs?.stop();
});

sealSecretsAtStart(app, db, secretsKeyInfo)
  .then(() => app.listen({ port, host: "0.0.0.0" }))
  .then(() => {
    jobs = startBackgroundJobs(app);
    return printSetupCode(app);
  })
  .catch((err) => {
    app.log.error(err);
    process.exit(1);
  });

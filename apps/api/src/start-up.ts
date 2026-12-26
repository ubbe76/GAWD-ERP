import type { Db } from "@navet/db";
import type { buildApp } from "./app.js";
import { sealStoredSecrets } from "./modules/system/repository/secret-settings.js";
import { OLD_COPY } from "./modules/system/service/old-copy.js";
import type { assertSecretsKey } from "./modules/system/service/secrets-key.js";
import { startScheduler } from "./scheduler.js";

type App = ReturnType<typeof buildApp>;

// What the server does by itself, besides answering. Used by server.ts only,
// never by buildApp: the tests get no background jobs. An old copy (`gawd
// titta`) does none of it: a job would empty the mailboxes, send, and change
// what the copy is there to show.

// Before it listens: secrets still stored in plain text (saved before
// encryption, or a restored older dump) are sealed once.
export async function sealSecretsAtStart(app: App, db: Db, key: ReturnType<typeof assertSecretsKey>): Promise<void> {
  if (OLD_COPY) return;
  app.log.info(
    { fingerprint: key.fingerprint, development: key.development },
    key.development ? "SECRETS_KEY not set — using the development key" : "SECRETS_KEY loaded"
  );
  const sealed = await sealStoredSecrets(db);
  if (sealed.settings > 0 || sealed.plugins > 0) app.log.info(sealed, "sealed secrets stored in plain text");
}

export interface BackgroundJobs {
  stop(): Promise<void>;
}

// Once it listens.
export function startBackgroundJobs(app: App): BackgroundJobs {
  if (OLD_COPY) {
    app.log.info("GAWD_KOPIA is set: an old copy, no background jobs");
    return { stop: async () => {} };
  }
  const log = (msg: string, extra?: unknown) => app.log.error(extra ?? {}, msg);
  const schedulers = [
    startScheduler(
      [
        { name: "freight_tracking", run: () => app.freightTracking.runTrackingIfDue() },
        // E-faktura: polls the live transmissions at the access point.
        { name: "einvoice_status", run: () => app.einvoiceStatus.runStatusIfDue() },
        // E-faktura, mottagning: received documents at the access point
        // into the Fakturainkorg (lease einvoice_receive_lease_until).
        { name: "einvoice_receive", run: () => app.einvoiceReceive.runReceiveIfDue() },
        // Aviseringar: the daily sammanställning, once per recipient and
        // working day after Skicka sammanställningen klockan.
        { name: "alert_digest", run: () => app.alertDigest.runDigestIfDue() },
        // Prisjustering: the planned adjustments whose Gäller från has come.
        // FOR UPDATE SKIP LOCKED + the status is the reservation, so a second
        // process ticking at the same time applies nothing twice.
        { name: "price_adjustments", run: () => app.priceAdjustments.runDue() },
      ],
      { log }
    ),
    // Tillägg: the webhook outbox, on its own 15-second tick; an emit also
    // nudges a run shortly after its commit.
    startScheduler([{ name: "plugin_webhooks", run: () => app.pluginDispatcher.run() }], { intervalMs: 15_000, firstDelayMs: 15_000, log }),
    // Återkommande verifikat: once an hour, every active post's due months.
    // The run log's unique (post, month) is the reservation, so a second
    // process ticking at the same time creates nothing twice.
    startScheduler(
      [
        { name: "recurring_verifications", run: () => app.recurringVerifications.runDue() },
        // Importloggen: the lists of changes older than twelve months are
        // removed (the rows stay). One idempotent UPDATE — no lease needed.
        { name: "import_log_retention", run: () => app.importLog.purgeOldChanges() },
      ],
      { intervalMs: 60 * 60_000, firstDelayMs: 90_000, log }
    ),
    // Fakturaskanning: the e-mail box, on a one-minute tick so Intervall
    // (1–60 minutes) holds; the job itself checks the interval, whether the
    // box is turned on and its lease (invoice_scan_mail_lease_until).
    startScheduler(
      [
        { name: "invoice_scan_mail", run: () => app.invoiceScanMail.runMailIfDue() },
        // Ordererkännanden: their own box, the same job (invoice_scan_oc_mail_*).
        { name: "order_confirmation_mail", run: () => app.orderConfirmationMail.runMailIfDue() },
      ],
      { intervalMs: 60_000, firstDelayMs: 75_000, log }
    ),
  ];
  app.pluginDispatcher.enableKick();
  return {
    async stop() {
      app.pluginDispatcher.disableKick();
      await Promise.all(schedulers.map((scheduler) => scheduler.stop()));
      await app.pluginDispatcher.idle();
    },
  };
}

// A fresh installation: print the one-time code /register asks for. Plain
// console output, not the JSON log, so it reads well in `docker compose logs`.
// A code fixed with SETUP_CODE is already in .env and is not echoed.
// Never fatal: a failed lookup must not take the server down after listen.
export async function printSetupCode(app: App): Promise<void> {
  if (OLD_COPY) return;
  try {
    if (!(await app.setup.needsSetup())) return;
  } catch (err) {
    app.log.error(err, "could not check whether the first user exists");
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

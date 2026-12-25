import type { FastifyInstance } from "fastify";
import { startScheduler } from "../scheduler.js";

// One company's background jobs. Started by the company runtime when its
// database is open, never by buildApp, so the tests run none. The jobs' own
// leases and run stamps are rows in the company's database.
//
// offsetMs: further companies start a little later, so they do not all tick
// at the same moment.
export function startCompanySchedulers(app: FastifyInstance, offsetMs = 0) {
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
      { firstDelayMs: 60_000 + offsetMs, log }
    ),
    // Tillägg: the webhook outbox, on its own 15-second tick; an emit also
    // nudges a run shortly after its commit (enableKick below).
    startScheduler([{ name: "plugin_webhooks", run: () => app.pluginDispatcher.run() }], {
      intervalMs: 15_000,
      firstDelayMs: 15_000 + offsetMs,
      log,
    }),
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
      { intervalMs: 60 * 60_000, firstDelayMs: 90_000 + offsetMs, log }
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
      { intervalMs: 60_000, firstDelayMs: 75_000 + offsetMs, log }
    ),
  ];
  app.pluginDispatcher.enableKick();

  return {
    // Before the company's pool closes: no new ticks, and the ones that are
    // running are waited for.
    async stop() {
      app.pluginDispatcher.disableKick();
      await Promise.all(schedulers.map((s) => s.stop()));
      await app.pluginDispatcher.idle();
    },
  };
}

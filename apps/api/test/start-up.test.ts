import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { db, systemSettings } from "@navet/db";
import { buildApp } from "../src/app.js";
import * as scheduler from "../src/scheduler.js";
import { isSealed } from "../src/modules/system/service/secret-box.js";
import { assertSecretsKey } from "../src/modules/system/service/secrets-key.js";
import { printSetupCode, sealSecretsAtStart, startBackgroundJobs } from "../src/start-up.js";

// What server.ts does besides answering. That an old copy does none of it
// (old-copy.test.ts) proves nothing unless gawd does.

const TRUNCATE = sql`TRUNCATE users, system_settings CASCADE`;
const app = buildApp();

beforeEach(() => db.execute(TRUNCATE));
afterEach(async () => {
  vi.restoreAllMocks();
  await db.execute(TRUNCATE);
});

it("starts every job once, and stops them", async () => {
  await app.ready();
  const stop = vi.fn(async () => {});
  const start = vi.spyOn(scheduler, "startScheduler").mockReturnValue({ tick: async () => {}, stop });
  const kick = vi.spyOn(app.pluginDispatcher, "enableKick");
  const jobs = startBackgroundJobs(app);
  expect(start.mock.calls.flatMap(([list]) => list.map((job) => job.name))).toEqual([
    "freight_tracking",
    "einvoice_status",
    "einvoice_receive",
    "alert_digest",
    "price_adjustments",
    "plugin_webhooks",
    "recurring_verifications",
    "import_log_retention",
    "invoice_scan_mail",
    "order_confirmation_mail",
  ]);
  expect(kick).toHaveBeenCalledOnce();
  await jobs.stop();
  expect(stop).toHaveBeenCalledTimes(start.mock.calls.length);
});

it("seals the secrets in plain text, and prints the code while there is no user", async () => {
  await db.insert(systemSettings).values({ key: "smtp_password", value: "i klartext" });
  await sealSecretsAtStart(app, db, assertSecretsKey());
  const [row] = await db.select().from(systemSettings);
  expect(isSealed(row!.value)).toBe(true);

  const printed = vi.spyOn(console, "log").mockImplementation(() => {});
  await printSetupCode(app);
  expect(printed.mock.calls.join("\n")).toContain("/register");
});

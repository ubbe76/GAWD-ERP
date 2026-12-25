import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { startCompanySchedulers } from "../src/companies/company-schedulers.js";

// Which background jobs a company runs, and when. Every other test builds
// its app without them, so a job left out here would be missed by nobody.

const JOBS = {
  "freightTracking.runTrackingIfDue": 60_000,
  "einvoiceStatus.runStatusIfDue": 60_000,
  "einvoiceReceive.runReceiveIfDue": 60_000,
  "alertDigest.runDigestIfDue": 60_000,
  "priceAdjustments.runDue": 60_000,
  "pluginDispatcher.run": 15_000,
  "recurringVerifications.runDue": 90_000,
  "importLog.purgeOldChanges": 90_000,
  "invoiceScanMail.runMailIfDue": 75_000,
  "orderConfirmationMail.runMailIfDue": 75_000,
} as const;
const EVERY: Partial<Record<keyof typeof JOBS, number>> = {
  "pluginDispatcher.run": 15_000,
  "recurringVerifications.runDue": 3_600_000,
  "importLog.purgeOldChanges": 3_600_000,
  "invoiceScanMail.runMailIfDue": 60_000,
  "orderConfirmationMail.runMailIfDue": 60_000,
};

function fakeApp() {
  const runs = new Map<string, ReturnType<typeof vi.fn>>();
  const app: Record<string, Record<string, unknown>> = { log: { error: vi.fn() } };
  for (const name of Object.keys(JOBS)) {
    const [service, method] = name.split(".") as [string, string];
    runs.set(name, vi.fn(async () => {}));
    (app[service] ??= {})[method] = runs.get(name);
  }
  const kicks = { enableKick: vi.fn(), disableKick: vi.fn(), idle: vi.fn(async () => {}) };
  Object.assign(app.pluginDispatcher!, kicks);
  return { app: app as unknown as FastifyInstance, runs, kicks };
}

describe("a company's background jobs", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs each job after its delay plus the company's own, and again at its interval", async () => {
    const offset = 7_000;
    const { app, runs, kicks } = fakeApp();
    const jobs = startCompanySchedulers(app, offset);
    expect(kicks.enableKick).toHaveBeenCalledTimes(1);
    const first = new Map<string, number[]>([...runs.keys()].map((name) => [name, []]));
    const start = Date.now();
    for (const [name, run] of runs) run.mockImplementation(async () => void first.get(name)!.push(Date.now() - start));
    await vi.advanceTimersByTimeAsync(2 * 3_600_000);
    for (const [name, delay] of Object.entries(JOBS)) {
      const at = first.get(name)!;
      expect(at.slice(0, 2), name).toEqual([delay + offset, delay + offset + (EVERY[name as keyof typeof JOBS] ?? 300_000)]);
    }
    await jobs.stop();
  });

  it("stops them all, and waits for the one that is running", async () => {
    const { app, runs, kicks } = fakeApp();
    let finish = () => {};
    runs.get("priceAdjustments.runDue")!.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    const jobs = startCompanySchedulers(app);
    await vi.advanceTimersByTimeAsync(61_000);
    let stopped = false;
    const stopping = jobs.stop().then(() => (stopped = true));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(stopped).toBe(false);
    finish();
    await stopping;
    expect(kicks.disableKick).toHaveBeenCalledTimes(1);
    expect(kicks.idle).toHaveBeenCalledTimes(1);
    for (const run of runs.values()) run.mockClear();
    await vi.advanceTimersByTimeAsync(2 * 3_600_000);
    for (const [name, run] of runs) expect(run, name).not.toHaveBeenCalled();
  });
});

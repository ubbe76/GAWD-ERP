import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { companyInfo, createDb, runMigrations, systemSettings, type Db } from "@navet/db";
import { buildApp, type BuildAppOptions } from "../app.js";
import { createLoginThrottle } from "../modules/auth/service/login-throttle.js";
import { sealStoredSecrets } from "../modules/system/repository/secret-settings.js";
import { decodePublicBaseUrl, PUBLIC_BASE_URL_KEY } from "../modules/system/service/alert-settings.js";
import { FIRST_COMPANY_CODE, type CompanyContext } from "./company-context.js";
import { startCompanySchedulers } from "./company-schedulers.js";

// One company from closed to serving: migrate its database, seal its secrets,
// build its app, start its background jobs — and back again. Used by
// server.ts only.
//
// A company that cannot be opened (a failed migration, a damaged database)
// is closed by itself: its calls get 503, the others go on, and it is tried
// again every minute. Only when NO company opens does the start fail, and
// server.ts ends the process as it always did: `docker compose up` then stops
// at once, and `gawd uppdatera` with it — before it removes the previous
// version's images.

export type CompanyState = "starting" | "open" | "failed";

export interface RunningCompany {
  readonly context: CompanyContext;
  readonly state: CompanyState;
  // Set while state is "open".
  readonly app: FastifyInstance | null;
}

interface Slot {
  context: CompanyContext;
  index: number;
  state: CompanyState;
  app: FastifyInstance | null;
  // Set together with app.
  database: Db | null;
  // company_info.id: random per database since the first migration and never
  // changed, so it tells a copy from a company of its own.
  installationId: string | null;
  close: (() => Promise<void>) | null;
  // The last reason logged: the same failure every minute is one line.
  reason: string | null;
}

// Only ever logged, so no error class (those need a text in the web).
const copyOf = (database: string, original: string) =>
  new Error(`the database ${database} is a copy of ${original} (the same company_info.id): two companies cannot share one identity`);

const RETRY_MS = 60_000;
const JOB_OFFSET_MS = 7_000;
// With several companies, one whose database somebody else holds a lock in is
// closed and tried again in a minute: the others, and /health, do not wait for
// it. The only company waits as long as it takes, as it always did.
const LOCK_TIMEOUT_MS = 30_000;
// How long one company's plugin page waits for another company's database.
const ADDRESS_TIMEOUT_MS = 2_000;

async function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer within ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

export function createCompanyRuntime(deps: {
  companies: CompanyContext[];
  // packages/db/drizzle. Given by server.ts: the bundle cannot find it itself.
  migrationsFolder: string;
  // "empty": a database in use with migrations to run is not opened — see
  // server.ts.
  migrate?: "all" | "empty";
  log: Pick<FastifyBaseLogger, "info" | "warn" | "error">;
  // The tests' seams (a fake mail transport …), the same for every company.
  appOptions?: Omit<BuildAppOptions, "company" | "ipThrottle" | "otherAddresses">;
  // The tests run no background jobs.
  startJobs?: boolean;
  retryMs?: number;
  lockTimeoutMs?: number;
}) {
  const { log } = deps;
  const slots = new Map<string, Slot>(
    deps.companies.map((context, index) => [
      context.code,
      { context, index, state: "starting", app: null, database: null, installationId: null, close: null, reason: null },
    ])
  );
  // One counter per client address for the whole installation. The counter per
  // e-mail address stays each company's own: a successful login clears it, so
  // a shared one could be cleared from another company between the guesses.
  const ipThrottle = createLoginThrottle({ maxFailures: 30 });
  // Each company's gawds adress as last read: known also while the company is
  // closed, once its database has answered.
  const addresses = new Map<string, string>();
  let retryTimer: NodeJS.Timeout | null = null;
  let stopped = false;

  async function readAddress(slot: Slot, database: Db): Promise<void> {
    const [row] = await within(
      ADDRESS_TIMEOUT_MS,
      database.select({ value: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, PUBLIC_BASE_URL_KEY)).execute()
    );
    addresses.set(slot.context.code, decodePublicBaseUrl(row?.value));
  }

  async function addressesOf(): Promise<string[]> {
    await Promise.all(
      [...slots.values()].map(async (slot) => {
        if (!slot.database) return;
        await readAddress(slot, slot.database).catch((err) =>
          log.warn({ company: slot.context.code, err }, "could not read the company's address — using the last known one")
        );
      })
    );
    return [...addresses.values()].filter((address) => address !== "");
  }

  async function open(slot: Slot): Promise<void> {
    const { context } = slot;
    const database = createDb(context.databaseUrl);
    let app: FastifyInstance | null = null;
    try {
      // Before anything that can fail: the browser sends this company's
      // cookie to its address also while it is closed. An empty database has
      // none to read, and one that is away fails below.
      await readAddress(slot, database.db).catch(() => {});
      const migrated = await runMigrations(context.databaseUrl, {
        folder: deps.migrationsFolder,
        onlyEmpty: deps.migrate === "empty",
        lockTimeoutMs: slots.size === 1 ? undefined : deps.lockTimeoutMs ?? LOCK_TIMEOUT_MS,
      });
      if (migrated.newerDatabase) {
        log.warn({ company: context.code }, "the database has changes from a newer version of gawd than this one");
      }
      const [info] = await database.db.select({ id: companyInfo.id }).from(companyInfo).limit(1);
      const id = info?.id ?? null;
      const twin = [...slots.values()].find((s) => s !== slot && s.app !== null && id !== null && s.installationId === id);
      // The first company is the original, whichever opened first.
      if (twin && context.code !== FIRST_COMPANY_CODE) {
        throw copyOf(context.databaseName, twin.context.databaseName);
      }

      // Secrets still stored in plain text (saved before encryption, or a
      // restored older dump) are sealed before the company is served.
      const { unreadable, ...sealed } = await sealStoredSecrets(database.db);
      if (sealed.settings > 0 || sealed.plugins > 0) log.info({ company: context.code, ...sealed }, "sealed secrets stored in plain text");
      if (unreadable.length > 0) {
        log.warn({ company: context.code, places: unreadable }, "secrets could not be decrypted with SECRETS_KEY — read as not set");
      }

      app = buildApp(database.db, { ...deps.appOptions, company: context, ipThrottle, otherAddresses: addressesOf });
      await app.ready();
      // Not before: a first company that fails above leaves its copy open.
      if (twin) await closeSlot(twin, copyOf(twin.context.databaseName, context.databaseName));
      const jobs = deps.startJobs === false ? null : startCompanySchedulers(app, slot.index * JOB_OFFSET_MS);
      const opened = app;
      slot.close = async () => {
        await jobs?.stop();
        await opened.close();
        await database.close();
      };
      slot.app = app;
      slot.database = database.db;
      slot.installationId = id;
      slot.state = "open";
      slot.reason = null;
      log.info({ company: context.code, database: context.databaseName, migrations: migrated.applied }, "company open");
    } catch (err) {
      await app?.close().catch(() => {});
      await database.close().catch(() => {});
      throw err;
    }
  }

  function failed(slot: Slot, err: unknown) {
    slot.state = "failed";
    const reason = err instanceof Error ? err.message : String(err);
    if (reason === slot.reason) return;
    slot.reason = reason;
    log.error({ company: slot.context.code, database: slot.context.databaseName, err }, "the company could not be opened — trying again every minute");
  }

  async function closeSlot(slot: Slot, why?: Error): Promise<void> {
    const close = slot.close;
    slot.close = null;
    slot.app = null;
    slot.database = null;
    slot.installationId = null;
    if (why) failed(slot, why);
    await close?.();
  }

  // One company at a time: migrations are the heaviest thing a small server
  // does, and the first company comes first.
  async function openClosed(): Promise<void> {
    for (const slot of slots.values()) {
      if (slot.state === "open" || stopped) continue;
      await open(slot).catch((err) => failed(slot, err));
    }
  }

  const openCount = () => [...slots.values()].filter((s) => s.state === "open").length;

  function scheduleRetry() {
    if (stopped || openCount() === slots.size) return;
    retryTimer = setTimeout(() => {
      running = openClosed().finally(scheduleRetry);
    }, deps.retryMs ?? RETRY_MS);
    retryTimer.unref();
  }

  let running: Promise<void> = Promise.resolve();
  let tried = false;

  return {
    // Every company tried once. Throws when none could be opened.
    async start(): Promise<void> {
      running = openClosed();
      await running;
      if (stopped) return;
      if (openCount() === 0) throw new Error("no company's database could be opened");
      tried = true;
      scheduleRetry();
    },

    // True when every company has been tried once and at least one is open —
    // GET /health.
    healthy: () => tried && openCount() > 0,

    find(code: string): RunningCompany | null {
      return slots.get(code) ?? null;
    },

    // Every company's address, for the tests; the apps get it from here too.
    addresses: addressesOf,

    list(): RunningCompany[] {
      return [...slots.values()];
    },

    // Server shutdown: the jobs first, then the apps (which wait for their
    // own work), then the pools. The open companies do not wait for one whose
    // migration is running; that one is closed when it has opened.
    async stop(): Promise<void> {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      const closeAll = () => Promise.all([...slots.values()].map((slot) => closeSlot(slot)));
      await closeAll();
      await running.catch(() => {});
      await closeAll();
    },
  };
}

export type CompanyRuntime = ReturnType<typeof createCompanyRuntime>;

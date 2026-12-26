import { asc, eq, min, sql } from "drizzle-orm";
import { fiscalYears, systemSettings, users, type Db } from "@navet/db";
import { readOffsiteState, type ClosedYear, type OffsiteFacts, type OffsiteState } from "../service/offsite-backup.js";
import { openSetting, upsertSetting } from "./secret-settings.js";

// Säkerhetskopian utanför servern: ONE setting holds all of it, so the page,
// the alert and the script never read half of one report and half of another.
export const OFFSITE_BACKUP_KEY = "offsite_backup";

type Reader = Pick<Db, "select">;

async function readState(db: Reader): Promise<OffsiteState | null> {
  const [row] = await db.select({ value: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, OFFSITE_BACKUP_KEY));
  return readOffsiteState(openSetting(OFFSITE_BACKUP_KEY, row?.value));
}

// The closed fiscal years, oldest first.
export async function listClosedYears(db: Db): Promise<ClosedYear[]> {
  const rows = await db
    .select({ label: fiscalYears.label, startDate: fiscalYears.startDate, endDate: fiscalYears.endDate, closedAt: fiscalYears.closedAt })
    .from(fiscalYears)
    .where(eq(fiscalYears.status, "closed"))
    .orderBy(asc(fiscalYears.startDate));
  // The table's own check: closed <=> closed_at.
  return rows.map((row) => ({ ...row, closedAt: row.closedAt! }));
}

export async function readOffsiteFacts(db: Db): Promise<OffsiteFacts> {
  const [state, closedYears, [first]] = await Promise.all([
    readState(db),
    listClosedYears(db),
    // Removed accounts too: a removed row is still there.
    db.select({ at: min(users.createdAt) }).from(users),
  ]);
  return { state, closedYears, firstUserAt: first?.at ?? null };
}

// The script and the page both decide from what they replace, so they take
// turns. next: the new state, null to forget the one there is, or "keep".
// Answers whether anything was changed.
export async function changeOffsiteState(db: Db, next: (current: OffsiteState | null) => OffsiteState | null | "keep"): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${OFFSITE_BACKUP_KEY}))`);
    const state = next(await readState(tx));
    if (state === "keep") return false;
    if (state === null) await tx.delete(systemSettings).where(eq(systemSettings.key, OFFSITE_BACKUP_KEY));
    else await upsertSetting(tx, OFFSITE_BACKUP_KEY, JSON.stringify(state));
    return true;
  });
}

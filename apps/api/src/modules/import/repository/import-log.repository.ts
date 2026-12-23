// Importloggen (import_log, migration 0258): one row per committed file and
// the händelselogg's row for it. Plain functions taking `Db | Tx` — the
// write runs inside the import's own transaction (import-run.ts), so a
// failed import leaves neither.
import { and, count, desc, eq, getTableColumns, ilike, isNotNull, lt, sql } from "drizzle-orm";
import { auditLog, importLog, users, type Db, type Tx } from "@navet/db";
import {
  ilikePattern,
  type ImportChange,
  type ImportChangeSummary,
  type ImportEntity,
  type ImportLogListQuery,
} from "@navet/shared";

export interface ImportLogEntry {
  entity: ImportEntity;
  userId: string | null;
  fileName: string | null;
  rowCount: number;
  skipped: number;
  changeSummary: ImportChangeSummary;
  changes: ImportChange[];
  options: Record<string, unknown>;
}

// The list's row: everything but the list of changes.
export interface ImportLogRow {
  id: string;
  createdAt: Date;
  createdBy: string | null;
  createdByName: string | null;
  entity: string;
  fileName: string | null;
  rowCount: number;
  createdCount: number;
  changedCount: number;
  removedCount: number;
  unchangedCount: number;
  skippedCount: number;
  options: unknown;
  /** The list of changes is still there (not yet removed by the retention job). */
  hasChanges: boolean;
}

export interface ImportLogDetail extends ImportLogRow {
  /** null = removed after IMPORT_LOG_CHANGES_MONTHS months. */
  changes: ImportChange[] | null;
}

const { changes: _changes, ...summaryColumns } = getTableColumns(importLog);
const rowColumns = {
  ...summaryColumns,
  createdByName: users.name,
  hasChanges: sql<boolean>`${importLog.changes} IS NOT NULL`,
};

// Where a file run in rounds has come (import-rounds.ts), kept in the row's
// `options.round`: fewer parts done than there are = the import stopped.
export interface ImportLogRound {
  done: number;
  total: number;
  /** The rows saved so far, and the file's. */
  rows: number;
  fileRows: number;
}
// What the parts so far have done together.
export type ImportLogTotal = Pick<ImportLogEntry, "skipped" | "changeSummary" | "changes">;

const countColumns = ({ skipped, changeSummary, changes }: ImportLogTotal) => ({
  createdCount: changeSummary.created,
  changedCount: changeSummary.changed,
  removedCount: changeSummary.removed,
  unchangedCount: changeSummary.unchanged,
  skippedCount: skipped,
  changes,
});

// The log row and the händelselogg row. The event carries the counts only —
// the changed values (which may be personal data) live in import_log alone,
// where the retention job removes them.
export async function insertImportLog(tx: Db | Tx, entry: ImportLogEntry): Promise<string> {
  const id = await insertLogRow(tx, entry);
  await insertImportEvent(tx, id, entry);
  return id;
}

// One part of a big file, in the part's own transaction: ONE log row per
// file, which says how far it came. The event is the part's own.
export async function writeImportLogRound(
  tx: Db | Tx,
  logId: string | null,
  part: ImportLogEntry,
  round: ImportLogRound,
  total: ImportLogTotal
): Promise<string> {
  const options = { ...part.options, round };
  let id = logId;
  if (id === null) {
    id = await insertLogRow(tx, { ...part, ...total, rowCount: round.rows, options });
  } else {
    await tx
      .update(importLog)
      .set({ ...countColumns(total), rowCount: round.rows, options })
      .where(eq(importLog.id, id));
  }
  await insertImportEvent(tx, id, part, `${round.done}/${round.total}`);
  return id;
}

async function insertLogRow(tx: Db | Tx, entry: ImportLogEntry): Promise<string> {
  const [row] = await tx
    .insert(importLog)
    .values({
      createdBy: entry.userId,
      entity: entry.entity,
      fileName: entry.fileName,
      rowCount: entry.rowCount,
      options: entry.options,
      ...countColumns(entry),
    })
    .returning({ id: importLog.id });
  return row!.id;
}

async function insertImportEvent(tx: Db | Tx, id: string, entry: ImportLogEntry, part?: string): Promise<void> {
  await tx.insert(auditLog).values({
    entityType: "import",
    entityId: id,
    action: "committed",
    detail: {
      entity: entry.entity,
      fileName: entry.fileName,
      rowCount: entry.rowCount,
      ...entry.changeSummary,
      skipped: entry.skipped,
      ...(part !== undefined ? { part } : {}),
    },
    userId: entry.userId,
  });
}

export async function listImportLog(db: Db | Tx, query: ImportLogListQuery): Promise<{ rows: ImportLogRow[]; total: number }> {
  const conditions = [];
  if (query.search) conditions.push(ilike(importLog.fileName, ilikePattern(query.search)));
  if (query.entity) conditions.push(eq(importLog.entity, query.entity));
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const [rows, totals] = await Promise.all([
    db
      .select(rowColumns)
      .from(importLog)
      .leftJoin(users, eq(users.id, importLog.createdBy))
      .where(where)
      .orderBy(desc(importLog.createdAt), desc(importLog.id))
      .limit(query.limit)
      .offset(query.offset),
    db.select({ total: count() }).from(importLog).where(where),
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}

export async function getImportLog(db: Db | Tx, id: string): Promise<ImportLogDetail | null> {
  const [row] = await db
    .select({ ...rowColumns, changes: importLog.changes })
    .from(importLog)
    .leftJoin(users, eq(users.id, importLog.createdBy))
    .where(eq(importLog.id, id));
  if (!row) return null;
  return { ...row, changes: row.changes as ImportChange[] | null };
}

// The retention job: the lists older than `before` are removed, the rows
// stay. Idempotent, so two processes ticking at once do no harm.
export async function purgeImportLogChanges(db: Db | Tx, before: Date): Promise<number> {
  const purged = await db
    .update(importLog)
    .set({ changes: null })
    .where(and(isNotNull(importLog.changes), lt(importLog.createdAt, before)))
    .returning({ id: importLog.id });
  return purged.length;
}

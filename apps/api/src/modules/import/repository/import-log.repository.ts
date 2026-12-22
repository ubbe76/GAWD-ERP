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

// The log row and the händelselogg row. The event carries the counts only —
// the changed values (which may be personal data) live in import_log alone,
// where the retention job removes them.
export async function insertImportLog(tx: Db | Tx, entry: ImportLogEntry): Promise<string> {
  const [row] = await tx
    .insert(importLog)
    .values({
      createdBy: entry.userId,
      entity: entry.entity,
      fileName: entry.fileName,
      rowCount: entry.rowCount,
      createdCount: entry.changeSummary.created,
      changedCount: entry.changeSummary.changed,
      removedCount: entry.changeSummary.removed,
      unchangedCount: entry.changeSummary.unchanged,
      skippedCount: entry.skipped,
      options: entry.options,
      changes: entry.changes,
    })
    .returning({ id: importLog.id });
  const id = row!.id;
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
    },
    userId: entry.userId,
  });
  return id;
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

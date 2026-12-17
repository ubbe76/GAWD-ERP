import { and, asc, count, desc, eq, getTableColumns, ilike, inArray, lte, notInArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import {
  articleCodes,
  articleGroups,
  customers,
  priceAdjustmentRows,
  priceAdjustments,
  priceLists,
  suppliers,
  users,
  type Db,
  type Tx,
} from "@navet/db";
import {
  ilikePattern,
  type ListPriceAdjustmentsQuery,
  type PriceAdjustmentRowCounts,
  type PriceAdjustmentRowOutcome,
  type PriceAdjustmentRowReason,
  type PriceAdjustmentSelection,
  type PriceAdjustmentSelectionNames,
} from "@navet/shared";
import { listSortOrder } from "../../system/repository/list-sort.js";

// Prisjustering — the adjustments and their rows. Plain functions taking
// `Db | Tx`; the service owns the transactions. The prices themselves are
// read by price-selection.ts and written by price-writers.ts.

export type PriceAdjustmentRecord = typeof priceAdjustments.$inferSelect;
export type PriceAdjustmentRowRecord = typeof priceAdjustmentRows.$inferSelect;
export type PriceAdjustmentRowInsert = Omit<typeof priceAdjustmentRows.$inferInsert, "adjustmentId">;
export type PriceAdjustmentWithNames = PriceAdjustmentRecord & {
  createdByName: string | null;
  appliedByName: string | null;
  cancelledByName: string | null;
  undoneByName: string | null;
};

export const PRICE_ADJUSTMENT_SERIES = "price_adjustment";

const createdUsers = alias(users, "pa_created_users");
const appliedUsers = alias(users, "pa_applied_users");
const cancelledUsers = alias(users, "pa_cancelled_users");
const undoneUsers = alias(users, "pa_undone_users");

function withNames(executor: Db | Tx) {
  return executor
    .select({
      ...getTableColumns(priceAdjustments),
      createdByName: createdUsers.name,
      appliedByName: appliedUsers.name,
      cancelledByName: cancelledUsers.name,
      undoneByName: undoneUsers.name,
    })
    .from(priceAdjustments)
    .leftJoin(createdUsers, eq(createdUsers.id, priceAdjustments.createdBy))
    .leftJoin(appliedUsers, eq(appliedUsers.id, priceAdjustments.appliedBy))
    .leftJoin(cancelledUsers, eq(cancelledUsers.id, priceAdjustments.cancelledBy))
    .leftJoin(undoneUsers, eq(undoneUsers.id, priceAdjustments.undoneBy));
}

export async function listAdjustments(
  executor: Db | Tx,
  query: ListPriceAdjustmentsQuery
): Promise<{ rows: PriceAdjustmentWithNames[]; total: number }> {
  const conditions = [];
  if (query.search) conditions.push(ilike(priceAdjustments.number, ilikePattern(query.search)));
  if (query.status) conditions.push(eq(priceAdjustments.status, query.status));
  if (query.kind) conditions.push(eq(priceAdjustments.kind, query.kind));
  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const [rows, totals] = await Promise.all([
    withNames(executor)
      .where(where)
      .orderBy(
        ...listSortOrder(
          query.sort,
          {
            // Created order = PJ-number order ("PJ-10000" sorts before "PJ-2000" as text).
            number: priceAdjustments.createdAt,
            kind: priceAdjustments.kind,
            validFrom: priceAdjustments.validFrom,
            status: priceAdjustments.status,
            createdAt: priceAdjustments.createdAt,
          },
          // The log: newest first.
          [desc(priceAdjustments.createdAt)],
          priceAdjustments.id
        )
      )
      .limit(query.limit)
      .offset(query.offset),
    executor.select({ total: count() }).from(priceAdjustments).where(where),
  ]);
  return { rows, total: Number(totals[0]?.total ?? 0) };
}

export async function findAdjustment(executor: Db | Tx, id: string): Promise<PriceAdjustmentWithNames | null> {
  const [row] = await withNames(executor).where(eq(priceAdjustments.id, id));
  return row ?? null;
}

// Every status change starts here: the adjustment's row lock, then the
// status is tested on the locked row.
export async function lockAdjustment(tx: Tx, id: string): Promise<PriceAdjustmentRecord | null> {
  const [row] = await tx.select().from(priceAdjustments).where(eq(priceAdjustments.id, id)).for("update");
  return row ?? null;
}

// The job's reservation: the oldest planned adjustment whose day has come
// and that no other transaction holds. SKIP LOCKED + the status condition —
// a second process takes the next one, and one that was applied meanwhile
// is no longer planned when its lock is free.
export async function lockNextDue(tx: Tx, today: string, exclude: string[]): Promise<PriceAdjustmentRecord | null> {
  const [row] = await tx
    .select()
    .from(priceAdjustments)
    .where(
      and(
        eq(priceAdjustments.status, "planned"),
        lte(priceAdjustments.validFrom, today),
        exclude.length > 0 ? notInArray(priceAdjustments.id, exclude) : undefined
      )
    )
    .orderBy(asc(priceAdjustments.validFrom), asc(priceAdjustments.createdAt), asc(priceAdjustments.id))
    .limit(1)
    .for("update", { skipLocked: true });
  return row ?? null;
}

export async function insertAdjustment(tx: Tx, values: typeof priceAdjustments.$inferInsert): Promise<PriceAdjustmentRecord> {
  const [row] = await tx.insert(priceAdjustments).values(values).returning();
  return row!;
}

const INSERT_CHUNK = 500;

export async function insertRows(tx: Tx, adjustmentId: string, rows: PriceAdjustmentRowInsert[]): Promise<void> {
  for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
    await tx.insert(priceAdjustmentRows).values(rows.slice(i, i + INSERT_CHUNK).map((row) => ({ ...row, adjustmentId })));
  }
}

export async function listRows(executor: Db | Tx, adjustmentId: string): Promise<PriceAdjustmentRowRecord[]> {
  return executor
    .select()
    .from(priceAdjustmentRows)
    .where(eq(priceAdjustmentRows.adjustmentId, adjustmentId))
    .orderBy(
      asc(priceAdjustmentRows.articleNumber),
      asc(priceAdjustmentRows.partnerName),
      asc(priceAdjustmentRows.fromQuantity),
      asc(priceAdjustmentRows.id)
    );
}

export async function setRowOutcome(
  tx: Tx,
  rowIds: string[],
  outcome: PriceAdjustmentRowOutcome,
  reason: PriceAdjustmentRowReason | null
): Promise<void> {
  if (rowIds.length === 0) return;
  await tx.update(priceAdjustmentRows).set({ outcome, reason }).where(inArray(priceAdjustmentRows.id, rowIds));
}

export async function updateAdjustment(
  tx: Tx,
  id: string,
  values: Partial<
    Pick<PriceAdjustmentRecord, "status" | "appliedBy" | "appliedAt" | "cancelledBy" | "cancelledAt" | "undoneBy" | "undoneAt">
  >
): Promise<void> {
  await tx.update(priceAdjustments).set(values).where(eq(priceAdjustments.id, id));
}

const EMPTY_COUNTS: PriceAdjustmentRowCounts = { pending: 0, applied: 0, skipped: 0, undone: 0, undoSkipped: 0 };
const COUNT_KEY: Record<PriceAdjustmentRowOutcome, keyof PriceAdjustmentRowCounts> = {
  pending: "pending",
  applied: "applied",
  skipped: "skipped",
  undone: "undone",
  undo_skipped: "undoSkipped",
};

// Rows per outcome for each adjustment — derived, never stored.
export async function rowCounts(executor: Db | Tx, adjustmentIds: string[]): Promise<Map<string, PriceAdjustmentRowCounts>> {
  const result = new Map<string, PriceAdjustmentRowCounts>(adjustmentIds.map((id) => [id, { ...EMPTY_COUNTS }]));
  if (adjustmentIds.length === 0) return result;
  const rows = await executor
    .select({ adjustmentId: priceAdjustmentRows.adjustmentId, outcome: priceAdjustmentRows.outcome, n: count() })
    .from(priceAdjustmentRows)
    .where(inArray(priceAdjustmentRows.adjustmentId, adjustmentIds))
    .groupBy(priceAdjustmentRows.adjustmentId, priceAdjustmentRows.outcome);
  for (const row of rows) {
    result.get(row.adjustmentId)![COUNT_KEY[row.outcome as PriceAdjustmentRowOutcome]] = Number(row.n);
  }
  return result;
}

// The names behind the selections' ids, read live in one query per register.
export async function selectionNames(
  executor: Db | Tx,
  selections: PriceAdjustmentSelection[]
): Promise<(selection: PriceAdjustmentSelection) => PriceAdjustmentSelectionNames> {
  const ids = (pick: (s: PriceAdjustmentSelection) => (string | undefined)[]) => [
    ...new Set(selections.flatMap(pick).filter((v): v is string => v !== undefined)),
  ];
  const names = async (table: typeof suppliers | typeof articleGroups | typeof articleCodes | typeof priceLists | typeof customers, wanted: string[]) => {
    if (wanted.length === 0) return new Map<string, string>();
    const rows = await executor.select({ id: table.id, name: table.name }).from(table).where(inArray(table.id, wanted));
    return new Map(rows.map((r) => [r.id, r.name]));
  };
  const [supplierNames, groupNames, codeNames, listNames, customerNames] = await Promise.all([
    names(suppliers, ids((s) => [s.supplierId])),
    names(articleGroups, ids((s) => s.articleGroupIds ?? [])),
    names(articleCodes, ids((s) => [s.articleCodeId])),
    names(priceLists, ids((s) => [s.priceListId])),
    names(customers, ids((s) => [s.customerId])),
  ]);
  return (s) => ({
    supplier: s.supplierId ? supplierNames.get(s.supplierId) ?? null : null,
    articleGroups: (s.articleGroupIds ?? []).map((id) => groupNames.get(id)).filter((n): n is string => n !== undefined),
    articleCode: s.articleCodeId ? codeNames.get(s.articleCodeId) ?? null : null,
    priceList: s.priceListId ? listNames.get(s.priceListId) ?? null : null,
    customer: s.customerId ? customerNames.get(s.customerId) ?? null : null,
  });
}


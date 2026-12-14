import { and, asc, count, desc, eq, getTableColumns, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import {
  fiscalYears,
  leasingContractFiles,
  leasingContracts,
  recurringVerificationRuns,
  recurringVerifications,
  suppliers,
  verificationSeries,
  verificationTemplates,
  verifications,
  type Db,
  type Tx,
} from "@navet/db";
import { ilikePattern, type ListLeasingContractsQuery } from "@navet/shared";
import { listSortOrder } from "../../system/repository/list-sort.js";
import { leasingStatusCondition } from "./leasing-status.js";

// Leasingavtal — reads and writes. Plain functions taking `Db | Tx` (the
// fixed-asset repository's convention); the service owns the transactions.
// Nothing here derives an amount or a status: the payment plan is
// leasing-calc.ts's, the status filter leasing-status.ts's.

export type LeasingContractRow = typeof leasingContracts.$inferSelect;
export type LeasingContractWithSupplier = LeasingContractRow & { supplierName: string | null };
export type LeasingContractListRecord = LeasingContractWithSupplier & { fileCount: number };
// end_date/notice_date are generated — never written.
export type LeasingContractWrite = Omit<typeof leasingContracts.$inferInsert, "endDate" | "noticeDate">;

export const LEASING_RECURRING_UNIQUE = "leasing_contracts_recurring_unique";

const { data: _data, ...fileColumns } = getTableColumns(leasingContractFiles);
export type LeasingContractFileRow = Omit<typeof leasingContractFiles.$inferSelect, "data">;

const fileCountSql = sql<number>`(SELECT count(*)::int FROM leasing_contract_files f WHERE f.contract_id = ${leasingContracts.id})`;
// Per månad as SQL — only for the sort; the figure itself is perMonthOf.
const perMonthSql = sql`${leasingContracts.paymentAmount} / (CASE ${leasingContracts.paymentInterval} WHEN 'quarter' THEN 3 WHEN 'year' THEN 12 ELSE 1 END)`;

export async function listContracts(
  executor: Db | Tx,
  query: ListLeasingContractsQuery,
  window: { today: string; horizon: string }
): Promise<{ rows: LeasingContractListRecord[]; total: number }> {
  const conditions = [];
  if (query.search) {
    const pattern = ilikePattern(query.search);
    conditions.push(
      or(
        ilike(leasingContracts.contractNumber, pattern),
        ilike(leasingContracts.objectName, pattern),
        ilike(leasingContracts.identifier, pattern),
        ilike(leasingContracts.supplierContractNumber, pattern),
        ilike(suppliers.name, pattern)
      )
    );
  }
  if (query.status) conditions.push(leasingStatusCondition(query.status, window.today, window.horizon));
  if (query.objectType) conditions.push(eq(leasingContracts.objectType, query.objectType));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, totals] = await Promise.all([
    executor
      .select({ ...getTableColumns(leasingContracts), supplierName: suppliers.name, fileCount: fileCountSql })
      .from(leasingContracts)
      .leftJoin(suppliers, eq(suppliers.id, leasingContracts.supplierId))
      .where(where)
      .orderBy(
        ...listSortOrder(
          query.sort,
          {
            // Created order = LE-number order ("LE-10" sorts before "LE-2" as text).
            contractNumber: leasingContracts.createdAt,
            objectName: leasingContracts.objectName,
            objectType: leasingContracts.objectType,
            supplierName: suppliers.name,
            startDate: leasingContracts.startDate,
            endDate: leasingContracts.endDate,
            perMonth: perMonthSql,
            residualValue: leasingContracts.residualValue,
          },
          [asc(leasingContracts.createdAt)],
          leasingContracts.id
        )
      )
      .limit(query.limit)
      .offset(query.offset),
    executor
      .select({ total: count() })
      .from(leasingContracts)
      .leftJoin(suppliers, eq(suppliers.id, leasingContracts.supplierId))
      .where(where),
  ]);
  return { rows: rows.map((r) => ({ ...r, fileCount: Number(r.fileCount) })), total: Number(totals[0]?.total ?? 0) };
}

// Every contract that is not ended — the summary's base, independent of the
// list's filter and page.
export async function listOpenContracts(executor: Db | Tx): Promise<LeasingContractRow[]> {
  return executor.select().from(leasingContracts).where(isNull(leasingContracts.endedOn));
}

export async function findContract(executor: Db | Tx, id: string): Promise<LeasingContractWithSupplier | null> {
  const [row] = await executor
    .select({ ...getTableColumns(leasingContracts), supplierName: suppliers.name })
    .from(leasingContracts)
    .leftJoin(suppliers, eq(suppliers.id, leasingContracts.supplierId))
    .where(eq(leasingContracts.id, id));
  return row ?? null;
}

// Row lock for every write on a contract: PATCH merges with the locked row,
// Avsluta/Öppna igen test the state on it.
export async function findContractForUpdate(tx: Tx, id: string): Promise<LeasingContractRow | null> {
  const [row] = await tx.select().from(leasingContracts).where(eq(leasingContracts.id, id)).for("update");
  return row ?? null;
}

export async function insertContract(tx: Tx, values: LeasingContractWrite): Promise<LeasingContractRow> {
  const [row] = await tx.insert(leasingContracts).values(values).returning();
  return row!;
}

export async function updateContract(tx: Tx, id: string, values: Partial<LeasingContractWrite>): Promise<LeasingContractRow> {
  const [row] = await tx
    .update(leasingContracts)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(leasingContracts.id, id))
    .returning();
  return row!;
}

// The files go with the contract (ON DELETE CASCADE).
export async function deleteContract(tx: Tx, id: string): Promise<void> {
  await tx.delete(leasingContracts).where(eq(leasingContracts.id, id));
}

export async function supplierExists(executor: Db | Tx, id: string): Promise<boolean> {
  const [row] = await executor.select({ id: suppliers.id }).from(suppliers).where(eq(suppliers.id, id));
  return row !== undefined;
}

export async function recurringExists(executor: Db | Tx, id: string): Promise<boolean> {
  const [row] = await executor.select({ id: recurringVerifications.id }).from(recurringVerifications).where(eq(recurringVerifications.id, id));
  return row !== undefined;
}

// The contract an återkommande verifikat already belongs to.
export async function contractOfRecurring(executor: Db | Tx, recurringId: string): Promise<{ id: string; contractNumber: string } | null> {
  const [row] = await executor
    .select({ id: leasingContracts.id, contractNumber: leasingContracts.contractNumber })
    .from(leasingContracts)
    .where(eq(leasingContracts.recurringVerificationId, recurringId));
  return row ?? null;
}

export interface LeasingRecurringPost {
  id: string;
  templateId: string;
  templateName: string;
  dayOfMonth: number | null;
  mode: "draft" | "book";
  startMonth: string;
  endMonth: string | null;
  active: boolean;
}

const recurringSelection = {
  id: recurringVerifications.id,
  templateId: recurringVerifications.templateId,
  templateName: verificationTemplates.name,
  dayOfMonth: recurringVerifications.dayOfMonth,
  mode: recurringVerifications.mode,
  startMonth: recurringVerifications.startMonth,
  endMonth: recurringVerifications.endMonth,
  active: recurringVerifications.active,
};

export async function findRecurring(executor: Db | Tx, id: string): Promise<LeasingRecurringPost | null> {
  const [row] = await executor
    .select(recurringSelection)
    .from(recurringVerifications)
    .innerJoin(verificationTemplates, eq(verificationTemplates.id, recurringVerifications.templateId))
    .where(eq(recurringVerifications.id, id));
  return row ?? null;
}

export interface LeasingRecurringOption extends LeasingRecurringPost {
  // The contract the post already belongs to; null = free.
  contractId: string | null;
  contractNumber: string | null;
}

// The card's picker: every återkommande verifikat with the contract it is
// linked to, so the web can leave out the ones that belong to another.
export async function listRecurringOptions(executor: Db | Tx): Promise<LeasingRecurringOption[]> {
  return executor
    .select({ ...recurringSelection, contractId: leasingContracts.id, contractNumber: leasingContracts.contractNumber })
    .from(recurringVerifications)
    .innerJoin(verificationTemplates, eq(verificationTemplates.id, recurringVerifications.templateId))
    .leftJoin(leasingContracts, eq(leasingContracts.recurringVerificationId, recurringVerifications.id))
    .orderBy(asc(verificationTemplates.name), asc(recurringVerifications.startMonth), asc(recurringVerifications.id));
}

export interface LeasingRecurringRunRow {
  id: string;
  month: string;
  status: "created" | "failed" | "skipped";
  error: string | null;
  verificationId: string | null;
  verificationNumber: string | null;
  verificationStatus: "draft" | "booked" | null;
  amount: number | null;
}

// The post's runs, newest month first, each with its verification's number
// (series-year-number once booked), status and debit total.
export async function listRecurringRuns(executor: Db | Tx, recurringId: string): Promise<LeasingRecurringRunRow[]> {
  const rows = await executor
    .select({
      id: recurringVerificationRuns.id,
      month: recurringVerificationRuns.month,
      status: recurringVerificationRuns.status,
      error: recurringVerificationRuns.error,
      verificationId: recurringVerificationRuns.verificationId,
      verificationStatus: verifications.status,
      number: verifications.verificationNumber,
      seriesCode: verificationSeries.code,
      yearLabel: fiscalYears.label,
      amount: sql<string | null>`(SELECT sum(r.debit) FROM verification_rows r WHERE r.verification_id = ${recurringVerificationRuns.verificationId})`,
    })
    .from(recurringVerificationRuns)
    .leftJoin(verifications, eq(verifications.id, recurringVerificationRuns.verificationId))
    .leftJoin(verificationSeries, eq(verificationSeries.id, verifications.seriesId))
    .leftJoin(fiscalYears, eq(fiscalYears.id, verifications.fiscalYearId))
    .where(eq(recurringVerificationRuns.recurringId, recurringId))
    .orderBy(desc(recurringVerificationRuns.month), desc(recurringVerificationRuns.createdAt));
  return rows.map((r) => ({
    id: r.id,
    month: r.month,
    status: r.status,
    error: r.error,
    verificationId: r.verificationId,
    verificationNumber: r.verificationStatus === "booked" && r.number !== null ? `${r.seriesCode}-${r.yearLabel}-${r.number}` : null,
    verificationStatus: r.verificationStatus,
    amount: r.verificationId === null ? null : Number(r.amount ?? 0),
  }));
}

// --- files (listings never select data) ---

export async function listFiles(executor: Db | Tx, contractId: string): Promise<LeasingContractFileRow[]> {
  return executor
    .select(fileColumns)
    .from(leasingContractFiles)
    .where(eq(leasingContractFiles.contractId, contractId))
    .orderBy(asc(leasingContractFiles.createdAt), asc(leasingContractFiles.id));
}

export async function insertFile(
  tx: Tx,
  contractId: string,
  file: { filename: string; contentType: string; sizeBytes: number; sha256: string; data: Buffer },
  userId: string | null
): Promise<LeasingContractFileRow> {
  const [row] = await tx.insert(leasingContractFiles).values({ contractId, ...file, uploadedBy: userId }).returning(fileColumns);
  return row!;
}

export async function findFile(executor: Db | Tx, contractId: string, fileId: string) {
  const [row] = await executor
    .select()
    .from(leasingContractFiles)
    .where(and(eq(leasingContractFiles.id, fileId), eq(leasingContractFiles.contractId, contractId)));
  return row ?? null;
}

export async function deleteFile(tx: Tx, contractId: string, fileId: string): Promise<{ filename: string; sha256: string } | null> {
  const [row] = await tx
    .delete(leasingContractFiles)
    .where(and(eq(leasingContractFiles.id, fileId), eq(leasingContractFiles.contractId, contractId)))
    .returning({ filename: leasingContractFiles.filename, sha256: leasingContractFiles.sha256 });
  return row ?? null;
}

// For the deleted-contract audit entry: what went with it.
export async function fileNames(executor: Db | Tx, contractIds: string[]): Promise<string[]> {
  if (contractIds.length === 0) return [];
  const rows = await executor
    .select({ filename: leasingContractFiles.filename })
    .from(leasingContractFiles)
    .where(inArray(leasingContractFiles.contractId, contractIds))
    .orderBy(asc(leasingContractFiles.createdAt));
  return rows.map((r) => r.filename);
}

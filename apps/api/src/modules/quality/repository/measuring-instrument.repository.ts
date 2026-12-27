import { and, asc, count, desc, eq, getTableColumns, ilike, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { employees, instrumentAssignments, instrumentCalibrations, instrumentFiles, measuringInstruments, type Db, type Tx } from "@navet/db";
import { ilikePattern, type ListMeasuringInstrumentsQuery } from "@navet/shared";
import { listSortOrder } from "../../system/repository/list-sort.js";
import type { LatestCalibration, LatestCalibrationRow } from "../service/instrument-status.js";
import { instrumentStatusCondition, instrumentStatusSql, latestCalibration, LATEST_CALIBRATION_FIRST, nextDueSql, openAssignment } from "./instrument-status-sql.js";

// Mätinstrument — reads and writes. Plain functions taking `Db | Tx`; the
// service owns the transactions and names each row's status. Nothing here
// decides anything.

export type InstrumentRow = typeof measuringInstruments.$inferSelect;
export type InstrumentWrite = Omit<typeof measuringInstruments.$inferInsert, "id" | "createdAt" | "updatedAt">;
export type CalibrationRow = typeof instrumentCalibrations.$inferSelect;
export type CalibrationWrite = Omit<typeof instrumentCalibrations.$inferInsert, "id" | "createdAt">;

export const INSTRUMENT_NUMBER_UNIQUE = "measuring_instruments_number_unique";

const { data: _data, ...fileColumns } = getTableColumns(instrumentFiles);
export type InstrumentFileRow = Omit<typeof instrumentFiles.$inferSelect, "data">;

export interface InstrumentRecord {
  instrument: InstrumentRow;
  latest: LatestCalibrationRow | null;
  holder: { employeeId: string; employeeNumber: string; name: string; active: boolean; assignedOn: string } | null;
}

// "MI-2" before "MI-10": the number's text, then the digits it ends with.
const numberOrder = [
  sql`regexp_replace(${measuringInstruments.number}, '[0-9]+$', '')`,
  sql`coalesce(substring(${measuringInstruments.number} from '[0-9]+$'), '0')::numeric`,
  measuringInstruments.number,
];

// Every instrument with its latest calibration and its holder.
function instrumentsWithState(executor: Db | Tx) {
  const latest = latestCalibration(executor);
  const query = executor
    .select({
      instrument: getTableColumns(measuringInstruments),
      latestResult: latest.result,
      latestCalibratedOn: latest.calibratedOn,
      latestNextDueOn: latest.nextDueOn,
      latestDeviation: latest.deviation,
      holderId: employees.id,
      holderNumber: employees.employeeNumber,
      holderName: employees.name,
      holderActive: employees.active,
      assignedOn: instrumentAssignments.assignedOn,
    })
    .from(measuringInstruments)
    .leftJoinLateral(latest, sql`true`)
    .leftJoin(instrumentAssignments, openAssignment)
    .leftJoin(employees, eq(employees.id, instrumentAssignments.employeeId))
    .$dynamic();
  return { latest, query };
}

type StateRow = Awaited<ReturnType<typeof instrumentsWithState>["query"]>[number];

function toRecord(row: StateRow): InstrumentRecord {
  return {
    instrument: row.instrument,
    latest:
      row.latestResult === null || row.latestCalibratedOn === null
        ? null
        : { result: row.latestResult, calibratedOn: row.latestCalibratedOn, nextDueOn: row.latestNextDueOn, deviation: row.latestDeviation },
    holder:
      row.holderId === null
        ? null
        : { employeeId: row.holderId, employeeNumber: row.holderNumber!, name: row.holderName!, active: row.holderActive!, assignedOn: row.assignedOn! },
  };
}

export async function listInstruments(
  executor: Db | Tx,
  query: ListMeasuringInstrumentsQuery,
  window: { today: string; horizon: string }
): Promise<{ rows: InstrumentRecord[]; total: number }> {
  const { latest, query: rowsQuery } = instrumentsWithState(executor);
  const conditions = [];
  if (query.search) {
    const pattern = ilikePattern(query.search);
    conditions.push(
      or(
        ilike(measuringInstruments.number, pattern),
        ilike(measuringInstruments.name, pattern),
        ilike(measuringInstruments.type, pattern),
        ilike(measuringInstruments.manufacturer, pattern),
        ilike(measuringInstruments.model, pattern),
        ilike(measuringInstruments.serialNumber, pattern),
        ilike(measuringInstruments.location, pattern),
        ilike(employees.name, pattern),
        ilike(employees.employeeNumber, pattern)
      )
    );
  }
  if (query.status) conditions.push(instrumentStatusCondition(query.status, latest, window.today, window.horizon));
  if (query.type) conditions.push(eq(measuringInstruments.type, query.type));
  if (query.employeeId) conditions.push(eq(instrumentAssignments.employeeId, query.employeeId));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, totals] = await Promise.all([
    rowsQuery
      .where(where)
      .orderBy(
        ...listSortOrder(
          query.sort,
          {
            number: numberOrder,
            name: measuringInstruments.name,
            type: measuringInstruments.type,
            holderName: employees.name,
            location: measuringInstruments.location,
            lastCalibratedOn: latest.calibratedOn,
            nextDueOn: nextDueSql(latest),
            // The most urgent first.
            status: sql`array_position(ARRAY['rejected', 'uncalibrated', 'overdue', 'due_soon', 'ok', 'not_required', 'blocked', 'retired'], ${instrumentStatusSql(latest, window.today, window.horizon)})`,
          },
          numberOrder.map((e) => sql`${e} asc`),
          measuringInstruments.id
        )
      )
      .limit(query.limit)
      .offset(query.offset),
    executor
      .select({ total: count() })
      .from(measuringInstruments)
      .leftJoinLateral(latest, sql`true`)
      .leftJoin(instrumentAssignments, openAssignment)
      .leftJoin(employees, eq(employees.id, instrumentAssignments.employeeId))
      .where(where),
  ]);
  return { rows: rows.map(toRecord), total: Number(totals[0]?.total ?? 0) };
}

export async function findInstrument(executor: Db | Tx, id: string): Promise<InstrumentRecord | null> {
  const [row] = await instrumentsWithState(executor).query.where(eq(measuringInstruments.id, id));
  return row ? toRecord(row) : null;
}

// The import's and its export's read: every instrument (or the given ones),
// the retired too, by number.
export async function listInstrumentRecords(executor: Db | Tx, ids?: readonly string[]): Promise<InstrumentRecord[]> {
  const { query } = instrumentsWithState(executor);
  const rows = await query.where(ids ? inArray(measuringInstruments.id, [...ids]) : undefined).orderBy(...numberOrder, measuringInstruments.id);
  return rows.map(toRecord);
}

// The row lock every write on an instrument takes first — its calibrations,
// assignments and files are only written under it.
export async function findInstrumentForUpdate(tx: Tx, id: string): Promise<InstrumentRow | null> {
  const [row] = await tx.select().from(measuringInstruments).where(eq(measuringInstruments.id, id)).for("update");
  return row ?? null;
}

// …and of several, in id order.
export async function lockInstruments(tx: Tx, ids: readonly string[]): Promise<InstrumentRow[]> {
  return tx
    .select()
    .from(measuringInstruments)
    .where(inArray(measuringInstruments.id, [...ids]))
    .orderBy(asc(measuringInstruments.id))
    .for("update");
}

export async function insertInstrument(tx: Tx, values: InstrumentWrite): Promise<InstrumentRow> {
  const [row] = await tx.insert(measuringInstruments).values(values).returning();
  return row!;
}

export async function updateInstrument(tx: Tx, id: string, values: Partial<InstrumentWrite>): Promise<void> {
  await tx
    .update(measuringInstruments)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(measuringInstruments.id, id));
}

export async function deleteInstrument(tx: Tx, id: string): Promise<void> {
  await tx.delete(measuringInstruments).where(eq(measuringInstruments.id, id));
}

// A calibration or an assignment, past or present.
export async function hasHistory(tx: Tx, id: string): Promise<boolean> {
  const [row] = (await tx.execute(sql`
    select exists (select 1 from instrument_calibrations where instrument_id = ${id})
      or exists (select 1 from instrument_assignments where instrument_id = ${id}) as used`)) as unknown as { used: boolean }[];
  return row!.used;
}

// What has been written before, for the form's suggestions and the list's
// Typ filter.
export async function listSuggestions(executor: Db | Tx): Promise<{ types: string[]; performedBy: string[] }> {
  const [types, performedBy] = await Promise.all([
    executor
      .selectDistinct({ value: measuringInstruments.type })
      .from(measuringInstruments)
      .where(isNotNull(measuringInstruments.type))
      .orderBy(asc(measuringInstruments.type)),
    executor
      .selectDistinct({ value: instrumentCalibrations.performedBy })
      .from(instrumentCalibrations)
      .where(isNotNull(instrumentCalibrations.performedBy))
      .orderBy(asc(instrumentCalibrations.performedBy)),
  ]);
  return { types: types.map((r) => r.value!), performedBy: performedBy.map((r) => r.value!) };
}

// --- calibrations ---

// Latest first — the order that decides the status.
export async function listCalibrations(executor: Db | Tx, instrumentId: string): Promise<CalibrationRow[]> {
  return executor
    .select()
    .from(instrumentCalibrations)
    .where(eq(instrumentCalibrations.instrumentId, instrumentId))
    .orderBy(...LATEST_CALIBRATION_FIRST);
}

export async function findCalibration(executor: Db | Tx, instrumentId: string, calibrationId: string): Promise<CalibrationRow | null> {
  const [row] = await executor
    .select()
    .from(instrumentCalibrations)
    .where(and(eq(instrumentCalibrations.id, calibrationId), eq(instrumentCalibrations.instrumentId, instrumentId)));
  return row ?? null;
}

export async function insertCalibration(tx: Tx, values: CalibrationWrite): Promise<CalibrationRow> {
  const [row] = await tx.insert(instrumentCalibrations).values(values).returning();
  return row!;
}

export async function updateCalibration(tx: Tx, calibrationId: string, values: Partial<CalibrationWrite>): Promise<void> {
  await tx.update(instrumentCalibrations).set(values).where(eq(instrumentCalibrations.id, calibrationId));
}

export async function deleteCalibration(tx: Tx, calibrationId: string): Promise<void> {
  await tx.delete(instrumentCalibrations).where(eq(instrumentCalibrations.id, calibrationId));
}

// --- assignments ---

export interface AssignmentRecord {
  id: string;
  employeeId: string | null;
  employeeNumber: string | null;
  employeeName: string | null;
  employeeActive: boolean | null;
  assignedOn: string;
  returnedOn: string | null;
}

// The holder first, then newest first.
export async function listAssignments(executor: Db | Tx, instrumentId: string): Promise<AssignmentRecord[]> {
  return executor
    .select({
      id: instrumentAssignments.id,
      employeeId: instrumentAssignments.employeeId,
      employeeNumber: employees.employeeNumber,
      employeeName: employees.name,
      employeeActive: employees.active,
      assignedOn: instrumentAssignments.assignedOn,
      returnedOn: instrumentAssignments.returnedOn,
    })
    .from(instrumentAssignments)
    .leftJoin(employees, eq(employees.id, instrumentAssignments.employeeId))
    .where(eq(instrumentAssignments.instrumentId, instrumentId))
    .orderBy(
      sql`${instrumentAssignments.returnedOn} desc nulls first`,
      desc(instrumentAssignments.assignedOn),
      desc(instrumentAssignments.createdAt),
      desc(instrumentAssignments.id)
    );
}

// FOR SHARE: an employee being made inactive, anonymized or deleted waits
// (or is waited for), so an instrument is never handed to someone who has
// just been erased — and the erasure reads the assignment it waited for.
export async function lockEmployeeForAssignment(tx: Tx, employeeId: string) {
  const [row] = await tx
    .select({ id: employees.id, employeeNumber: employees.employeeNumber, active: employees.active, anonymizedAt: employees.anonymizedAt })
    .from(employees)
    .where(eq(employees.id, employeeId))
    .for("share");
  return row ?? null;
}

export interface OpenAssignment {
  id: string;
  employeeId: string | null;
  employeeNumber: string | null;
  assignedOn: string;
}

export async function findOpenAssignment(tx: Tx, instrumentId: string): Promise<OpenAssignment | null> {
  const [row] = await tx
    .select({
      id: instrumentAssignments.id,
      employeeId: instrumentAssignments.employeeId,
      employeeNumber: employees.employeeNumber,
      assignedOn: instrumentAssignments.assignedOn,
    })
    .from(instrumentAssignments)
    .leftJoin(employees, eq(employees.id, instrumentAssignments.employeeId))
    .where(and(eq(instrumentAssignments.instrumentId, instrumentId), isNull(instrumentAssignments.returnedOn)));
  return row ?? null;
}

export async function lastReturnedOn(tx: Tx, instrumentId: string): Promise<string | null> {
  const [row] = await tx
    .select({ day: sql<string | null>`max(${instrumentAssignments.returnedOn})::text` })
    .from(instrumentAssignments)
    .where(eq(instrumentAssignments.instrumentId, instrumentId));
  return row?.day ?? null;
}

export async function insertAssignment(
  tx: Tx,
  values: { instrumentId: string; employeeId: string; assignedOn: string; assignedBy: string | null }
): Promise<void> {
  await tx.insert(instrumentAssignments).values(values);
}

export async function closeAssignment(tx: Tx, assignmentId: string, returnedOn: string, returnedBy: string | null): Promise<void> {
  await tx.update(instrumentAssignments).set({ returnedOn, returnedBy }).where(eq(instrumentAssignments.id, assignmentId));
}

export async function employeeExists(executor: Db | Tx, employeeId: string): Promise<boolean> {
  const [row] = await executor.select({ id: employees.id }).from(employees).where(eq(employees.id, employeeId));
  return row !== undefined;
}

export interface EmployeeInstrumentRecord {
  assignmentId: string;
  assignedOn: string;
  returnedOn: string | null;
  instrument: InstrumentRow;
  latest: LatestCalibration | null;
}

// Personalkortet: what the employee has (by number) and has had (latest first).
export async function listEmployeeAssignments(executor: Db | Tx, employeeId: string): Promise<EmployeeInstrumentRecord[]> {
  const latest = latestCalibration(executor);
  const rows = await executor
    .select({
      assignmentId: instrumentAssignments.id,
      assignedOn: instrumentAssignments.assignedOn,
      returnedOn: instrumentAssignments.returnedOn,
      instrument: getTableColumns(measuringInstruments),
      latestResult: latest.result,
      latestCalibratedOn: latest.calibratedOn,
      latestNextDueOn: latest.nextDueOn,
    })
    .from(instrumentAssignments)
    .innerJoin(measuringInstruments, eq(measuringInstruments.id, instrumentAssignments.instrumentId))
    .leftJoinLateral(latest, sql`true`)
    .where(eq(instrumentAssignments.employeeId, employeeId))
    .orderBy(sql`${instrumentAssignments.returnedOn} desc nulls first`, ...numberOrder, desc(instrumentAssignments.createdAt), asc(instrumentAssignments.id));
  return rows.map(({ latestResult, latestCalibratedOn, latestNextDueOn, ...row }) => ({
    ...row,
    latest: latestResult === null || latestCalibratedOn === null ? null : { result: latestResult, calibratedOn: latestCalibratedOn, nextDueOn: latestNextDueOn },
  }));
}

// --- files (listings never select data) ---

export async function listFiles(executor: Db | Tx, instrumentId: string): Promise<InstrumentFileRow[]> {
  return executor
    .select(fileColumns)
    .from(instrumentFiles)
    .where(eq(instrumentFiles.instrumentId, instrumentId))
    .orderBy(asc(instrumentFiles.createdAt), asc(instrumentFiles.id));
}

export async function insertFile(
  tx: Tx,
  values: {
    instrumentId: string;
    calibrationId: string | null;
    filename: string;
    contentType: string;
    sizeBytes: number;
    sha256: string;
    data: Buffer;
    uploadedBy: string | null;
  }
): Promise<InstrumentFileRow> {
  const [row] = await tx.insert(instrumentFiles).values(values).returning(fileColumns);
  return row!;
}

export async function findFile(executor: Db | Tx, instrumentId: string, fileId: string) {
  const [row] = await executor
    .select()
    .from(instrumentFiles)
    .where(and(eq(instrumentFiles.id, fileId), eq(instrumentFiles.instrumentId, instrumentId)));
  return row ?? null;
}

export async function deleteFile(tx: Tx, instrumentId: string, fileId: string): Promise<{ filename: string; sha256: string; calibrationId: string | null } | null> {
  const [row] = await tx
    .delete(instrumentFiles)
    .where(and(eq(instrumentFiles.id, fileId), eq(instrumentFiles.instrumentId, instrumentId)))
    .returning({ filename: instrumentFiles.filename, sha256: instrumentFiles.sha256, calibrationId: instrumentFiles.calibrationId });
  return row ?? null;
}

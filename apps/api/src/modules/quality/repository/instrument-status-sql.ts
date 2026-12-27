import { and, desc, eq, isNull, sql, type SQL } from "drizzle-orm";
import { employees, instrumentAssignments, instrumentCalibrations, measuringInstruments, systemSettings, type Db, type Tx } from "@navet/db";
import { MEASURING_INSTRUMENT_ATTENTION_STATUSES, type InstrumentCalibrationResult, type MeasuringInstrumentStatusFilter } from "@navet/shared";
import { ALERT_CALIBRATION_DAYS_KEY, decodeAlertCalibrationDays } from "../../system/service/alert-settings.js";
import { addDays } from "../../system/service/delivery-days.js";

// Mätinstrument — the SQL twin of service/instrument-status.ts and the ONE
// definition of Senaste kalibrering, shared by the register's list, the
// employee's list and the avisering (alerts.repository.ts), so the list
// filtered on `attention` is the alert's rows. A leaf (`Db | Tx`).

// Senaste kalibrering: the largest calibrated_on, then created_at, then id.
export const LATEST_CALIBRATION_FIRST = [
  desc(instrumentCalibrations.calibratedOn),
  desc(instrumentCalibrations.createdAt),
  desc(instrumentCalibrations.id),
];

// …as a LATERAL join on measuring_instruments.
export function latestCalibration(db: Db | Tx) {
  return db
    .select({
      result: instrumentCalibrations.result,
      calibratedOn: instrumentCalibrations.calibratedOn,
      nextDueOn: instrumentCalibrations.nextDueOn,
      deviation: instrumentCalibrations.deviation,
    })
    .from(instrumentCalibrations)
    .where(eq(instrumentCalibrations.instrumentId, measuringInstruments.id))
    .orderBy(...LATEST_CALIBRATION_FIRST)
    .limit(1)
    .as("latest_calibration");
}
type Latest = ReturnType<typeof latestCalibration>;

const day = (value: string) => sql`${value}::date`;

// Null after a rejected calibration, as nextDueOf.
export function nextDueSql(latest: Latest): SQL {
  return sql`(CASE WHEN ${latest.result} <> 'rejected' THEN coalesce(${latest.nextDueOn}, (${latest.calibratedOn} + make_interval(months => ${measuringInstruments.calibrationIntervalMonths}))::date) END)`;
}

// The first that applies, in the pure rule's order.
export function instrumentStatusSql(latest: Latest, today: string, horizon: string): SQL {
  const nextDue = nextDueSql(latest);
  return sql`(CASE
    WHEN ${measuringInstruments.retiredOn} IS NOT NULL THEN 'retired'
    WHEN ${measuringInstruments.blockedOn} IS NOT NULL THEN 'blocked'
    WHEN ${latest.result} = 'rejected' THEN 'rejected'
    WHEN ${measuringInstruments.calibrationIntervalMonths} IS NULL AND ${latest.nextDueOn} IS NULL THEN 'not_required'
    WHEN ${nextDue} IS NULL THEN 'uncalibrated'
    WHEN ${nextDue} < ${day(today)} THEN 'overdue'
    WHEN ${nextDue} <= ${day(horizon)} THEN 'due_soon'
    ELSE 'ok' END)`;
}

export function instrumentStatusCondition(filter: MeasuringInstrumentStatusFilter, latest: Latest, today: string, horizon: string): SQL {
  if (filter === "open") return isNull(measuringInstruments.retiredOn);
  const status = instrumentStatusSql(latest, today, horizon);
  if (filter === "attention") {
    return sql`${status} IN (${sql.join(MEASURING_INSTRUMENT_ATTENTION_STATUSES.map((s) => sql`${s}`), sql`, `)})`;
  }
  return sql`${status} = ${filter}`;
}

// The holder: the assignment without a returned_on.
export const openAssignment = and(eq(instrumentAssignments.instrumentId, measuringInstruments.id), isNull(instrumentAssignments.returnedOn));

// The window's end: the Stockholm day `today` + the setting.
export async function calibrationHorizon(db: Db | Tx, today: string): Promise<string> {
  const [row] = await db.select({ value: systemSettings.value }).from(systemSettings).where(eq(systemSettings.key, ALERT_CALIBRATION_DAYS_KEY));
  return addDays(today, decodeAlertCalibrationDays(row?.value));
}

export interface InstrumentAttentionRow {
  instrumentId: string;
  number: string;
  name: string;
  calibrationIntervalMonths: number | null;
  latest: { result: InstrumentCalibrationResult; calibratedOn: string; nextDueOn: string | null } | null;
  holderNumber: string | null;
  holderName: string | null;
}

// The instruments the alert shows — the list's `status=attention`.
export async function listInstrumentAttention(db: Db | Tx, today: string, horizon: string): Promise<InstrumentAttentionRow[]> {
  const latest = latestCalibration(db);
  const rows = await db
    .select({
      instrumentId: measuringInstruments.id,
      number: measuringInstruments.number,
      name: measuringInstruments.name,
      calibrationIntervalMonths: measuringInstruments.calibrationIntervalMonths,
      result: latest.result,
      calibratedOn: latest.calibratedOn,
      nextDueOn: latest.nextDueOn,
      holderNumber: employees.employeeNumber,
      holderName: employees.name,
    })
    .from(measuringInstruments)
    .leftJoinLateral(latest, sql`true`)
    .leftJoin(instrumentAssignments, openAssignment)
    .leftJoin(employees, eq(employees.id, instrumentAssignments.employeeId))
    .where(instrumentStatusCondition("attention", latest, today, horizon))
    .orderBy(measuringInstruments.number, measuringInstruments.id);
  return rows.map(({ result, calibratedOn, nextDueOn, ...row }) => ({
    ...row,
    latest: result === null || calibratedOn === null ? null : { result, calibratedOn, nextDueOn },
  }));
}

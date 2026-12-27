// Mätinstrument as an import file: the reads behind the planner and the
// export, and the commit. The instruments, their calibrations and their
// assignments are written by the quality module's own functions, and logged
// as its service logs them (entity measuring_instrument) — in the import's
// transaction and with the importing user.
//
// Locks: the instruments the file names FOR UPDATE in id order, then each new
// holder's employee row (assignInstrumentInTx) — the register's own order. An
// instrument is compared under its lock: only what differs is written, and a
// calibration that somebody else registered since the plan still decides
// whether the file's is the latest.
import { asc } from "drizzle-orm";
import { auditLog, employees, type Db, type Tx } from "@navet/db";
import {
  InstrumentEmployeeInactiveError,
  MeasuringInstrumentRetiredError,
} from "../../quality/service/measuring-instrument.errors.js";
import * as instruments from "../../quality/repository/measuring-instrument.repository.js";
import {
  addCalibrationInTx,
  assignInstrumentInTx,
  insertInstrumentInTx,
  type AssignmentChange,
} from "../../quality/service/measuring-instrument-tx.js";
import { stockholmToday } from "../../system/service/delivery-days.js";
import { EmployeeNotFoundError } from "../../timereport/service/timereport.service.js";
import { ImportRegisterConflictError } from "../service/import.service.js";
import {
  assignmentText,
  calibrationText,
  type InstrumentHolderCandidate,
  type MeasuringInstrumentImportPlan,
  type MeasuringInstrumentPatch,
  type MeasuringInstrumentRecord,
} from "../service/measuring-instruments.js";

const CHUNK = 500;
const chunks = <T>(items: readonly T[]): T[][] => {
  const parts: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) parts.push(items.slice(i, i + CHUNK));
  return parts;
};
const AGAIN = "förhandsgranska filen igen";

function importRecord({ instrument, latest, holder }: instruments.InstrumentRecord): MeasuringInstrumentRecord {
  return { ...instrument, latest, holder };
}

export function createMeasuringInstrumentReads(db: Db | Tx) {
  return {
    async measuringInstrumentRecords(): Promise<MeasuringInstrumentRecord[]> {
      return (await instruments.listInstrumentRecords(db)).map(importRecord);
    },

    async instrumentHolderCandidates(): Promise<InstrumentHolderCandidate[]> {
      const rows = await db
        .select({
          id: employees.id,
          employeeNumber: employees.employeeNumber,
          name: employees.name,
          active: employees.active,
          anonymizedAt: employees.anonymizedAt,
        })
        .from(employees)
        .orderBy(asc(employees.employeeNumber));
      return rows.map(({ active, anonymizedAt, ...row }) => ({ ...row, available: active && anonymizedAt === null }));
    },
  };
}

export function createMeasuringInstrumentImportRepository(db: Db | Tx) {
  return {
    ...createMeasuringInstrumentReads(db),

    async executeMeasuringInstrumentPlan(plan: MeasuringInstrumentImportPlan, userId: string | null = null) {
      const ctx = { userId, today: stockholmToday() };
      const calibrations: string[] = [];
      const assignments: string[] = [];
      try {
        await db.transaction(async (tx) => {
          const log: (typeof auditLog.$inferInsert)[] = [];
          const logged = (instrument: instruments.InstrumentRow, action: string, detail: Record<string, unknown>) =>
            log.push({ entityType: "measuring_instrument", entityId: instrument.id, action, detail: { number: instrument.number, ...detail }, userId });
          const assign = async (instrument: instruments.InstrumentRow, employeeId: string): Promise<AssignmentChange> => {
            const change = await assignInstrumentInTx(tx, instrument, { employeeId }, ctx);
            assignments.push(assignmentText(instrument.number, change.employeeNumber, change.from?.employeeNumber ?? null));
            return change;
          };

          const locked = new Map<string, instruments.InstrumentRow>();
          const current = new Map<string, instruments.InstrumentRecord>();
          for (const ids of chunks(plan.updates.map((update) => update.id).sort())) {
            for (const row of await instruments.lockInstruments(tx, ids)) locked.set(row.id, row);
            for (const record of await instruments.listInstrumentRecords(tx, ids)) current.set(record.instrument.id, record);
          }

          for (const update of plan.updates) {
            const instrument = locked.get(update.id);
            const record = current.get(update.id);
            if (!instrument || !record) throw new ImportRegisterConflictError(`Mätinstrumentet ${update.number} finns inte längre — ${AGAIN}`);
            const fields = (Object.keys(update.patch) as (keyof MeasuringInstrumentPatch)[]).filter((field) => update.patch[field] !== instrument[field]);
            if (fields.length > 0) {
              await instruments.updateInstrument(tx, instrument.id, Object.fromEntries(fields.map((field) => [field, update.patch[field]])));
              logged(instrument, "updated", {
                changes: Object.fromEntries(fields.map((field) => [field, { before: instrument[field], after: update.patch[field] }])),
              });
            }
            const { calibration, holder } = update;
            if (calibration && (record.latest === null || calibration.calibratedOn > record.latest.calibratedOn)) {
              const row = await addCalibrationInTx(tx, instrument, calibration, ctx);
              calibrations.push(calibrationText(instrument.number, row));
              logged(instrument, "calibration_added", {
                calibrationId: row.id,
                calibratedOn: row.calibratedOn,
                result: row.result,
                deviation: row.deviation,
                certificateNumber: row.certificateNumber,
              });
            }
            if (holder && holder.employeeId !== record.holder?.employeeId) {
              const { from, ...change } = await assign(instrument, holder.employeeId);
              logged(instrument, "assigned", { ...change, ...(from ? { fromEmployeeNumber: from.employeeNumber } : {}) });
            }
          }

          for (const { number, values, calibration, holder } of plan.creates) {
            const instrument = await insertInstrumentInTx(tx, { number, ...values }, ctx);
            if (calibration) {
              await addCalibrationInTx(tx, instrument, calibration, ctx);
              calibrations.push(calibrationText(number, calibration));
            }
            const change = holder ? await assign(instrument, holder.employeeId) : null;
            logged(instrument, "created", {
              name: instrument.name,
              ...(calibration ? { lastCalibratedOn: calibration.calibratedOn, result: calibration.result, deviation: calibration.deviation } : {}),
              ...(change ? { employeeId: change.employeeId, employeeNumber: change.employeeNumber } : {}),
            });
          }
          for (const part of chunks(log)) await tx.insert(auditLog).values(part);
        });
      } catch (err) {
        // The planner refuses these; here they happened since.
        if (err instanceof MeasuringInstrumentRetiredError) {
          throw new ImportRegisterConflictError(`Ett mätinstrument i filen kasserades medan importen pågick — ${AGAIN}`);
        }
        if (err instanceof InstrumentEmployeeInactiveError || err instanceof EmployeeNotFoundError) {
          throw new ImportRegisterConflictError(`En innehavare i filen togs bort eller blev inaktiv medan importen pågick — ${AGAIN}`);
        }
        throw err;
      }
      return {
        created: plan.creates.length,
        updated: plan.updates.length,
        registersCreated: { units: [] as string[], articleGroups: [] as string[], calibrations, assignments },
      };
    },
  };
}

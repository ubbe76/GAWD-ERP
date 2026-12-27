import { createHash } from "node:crypto";
import type { Db, Tx } from "@navet/db";
import type {
  AssignMeasuringInstrumentInput,
  BlockMeasuringInstrumentInput,
  CreateInstrumentCalibrationInput,
  CreateMeasuringInstrumentInput,
  EmployeeInstrument,
  EmployeeInstruments,
  InstrumentCalibration,
  InstrumentFile,
  ListMeasuringInstrumentsQuery,
  MeasuringInstrumentDetail,
  MeasuringInstrumentFields,
  MeasuringInstrumentSuggestions,
  RetireMeasuringInstrumentInput,
  ReturnMeasuringInstrumentInput,
  UpdateInstrumentCalibrationInput,
  UpdateMeasuringInstrumentInput,
} from "@navet/shared";
import { hasSignature } from "../../purchase/service/invoice-scan/file-signature.js";
import type { AuditWriter } from "../../system/repository/audit.repository.js";
import { isUniqueViolation } from "../../system/service/db-errors.js";
import { stockholmToday } from "../../system/service/delivery-days.js";
import { SeriesExhaustedError } from "../../system/service/number-series.js";
import { EmployeeNotFoundError } from "../../timereport/service/timereport.service.js";
import { INSTRUMENT_SERIES_KEY } from "../repository/instrument-number.js";
import { calibrationHorizon } from "../repository/instrument-status-sql.js";
import * as repo from "../repository/measuring-instrument.repository.js";
import { instrumentStatus, nextDueOf, rejectionOf, type InstrumentState } from "./instrument-status.js";
import {
  addCalibrationInTx,
  assertCalibrationDates,
  assertNotFuture,
  assignInstrumentInTx,
  insertInstrumentInTx,
  type AssignmentChange,
  type InstrumentWriteContext,
} from "./measuring-instrument-tx.js";
import {
  DuplicateMeasuringInstrumentNumberError,
  InstrumentCalibrationNotFoundError,
  InstrumentFileNotFoundError,
  InstrumentHolderChangedError,
  InstrumentNotAssignedError,
  InvalidInstrumentDateError,
  InvalidInstrumentFileTypeError,
  MeasuringInstrumentAlreadyBlockedError,
  MeasuringInstrumentInUseError,
  MeasuringInstrumentNotBlockedError,
  MeasuringInstrumentNotFoundError,
  MeasuringInstrumentNotRetiredError,
  MeasuringInstrumentRetiredError,
} from "./measuring-instrument.errors.js";

// Mätinstrument med kalibrering (Kvalitet). Every write locks the instrument
// row first and tests its rules on the locked row; what it did is written to
// the audit log after the commit (entity measuring_instrument, id = the
// instrument's uuid, since the number can be changed; the number is in every
// entry's detail). The log names an employee by number only, never by name:
// it must survive Radera and Anonymisera.

export * from "./measuring-instrument.errors.js";

// Same types and limit as the deviation files.
export const INSTRUMENT_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export const MAX_INSTRUMENT_FILE_BYTES = 20 * 1024 * 1024;

const AUDIT_ENTITY = "measuring_instrument";
// Creates that lost the race for a number to one typed by hand.
const NUMBER_RETRIES = 5;

export interface MeasuringInstrumentServiceDeps {
  db: Db;
  audit: AuditWriter;
  // Today as a Stockholm day; the tests pin it.
  today?: () => string;
}

// The service's answers carry Date objects where the JSON (and the shared
// types) carry ISO strings.
type WithDates<T, K extends keyof T> = Omit<T, K> & Record<K, Date>;
export type InstrumentFileView = WithDates<InstrumentFile, "createdAt">;
export type InstrumentCalibrationView = Omit<WithDates<InstrumentCalibration, "createdAt">, "files"> & { files: InstrumentFileView[] };
export type MeasuringInstrumentView = WithDates<MeasuringInstrumentFields, "createdAt" | "updatedAt">;
export type MeasuringInstrumentDetailView = Omit<WithDates<MeasuringInstrumentDetail, "createdAt" | "updatedAt">, "calibrations" | "files"> & {
  calibrations: InstrumentCalibrationView[];
  files: InstrumentFileView[];
};

const INSTRUMENT_FIELDS = [
  "number",
  "name",
  "type",
  "manufacturer",
  "model",
  "serialNumber",
  "measuringRange",
  "resolution",
  "location",
  "note",
  "calibrationIntervalMonths",
  "permittedDeviation",
  "deviationUnit",
] as const satisfies readonly (keyof UpdateMeasuringInstrumentInput)[];
const CALIBRATION_FIELDS = [
  "calibratedOn",
  "result",
  "deviation",
  "performedBy",
  "certificateNumber",
  "nextDueOn",
  "note",
] as const satisfies readonly (keyof UpdateInstrumentCalibrationInput)[];

type Changes = Record<string, { before: unknown; after: unknown }>;

// What a PATCH changes on the locked row: only those fields are written and
// logged.
function changesOf<K extends string>(fields: readonly K[], row: Record<K, unknown>, input: Partial<Record<K, unknown>>): { changes: Changes; write: Partial<Record<K, unknown>> } {
  const changes: Changes = {};
  const write: Partial<Record<K, unknown>> = {};
  for (const field of fields) {
    const next = input[field];
    if (next === undefined || next === row[field]) continue;
    changes[field] = { before: row[field], after: next };
    write[field] = next;
  }
  return { changes, write };
}

export function createMeasuringInstrumentService(deps: MeasuringInstrumentServiceDeps) {
  const { db, audit } = deps;
  const todayFn = deps.today ?? stockholmToday;

  async function window(): Promise<{ today: string; horizon: string }> {
    const today = todayFn();
    return { today, horizon: await calibrationHorizon(db, today) };
  }

  const stateOf = (instrument: repo.InstrumentRow, latest: InstrumentState["latest"]): InstrumentState => ({
    retiredOn: instrument.retiredOn,
    blockedOn: instrument.blockedOn,
    calibrationIntervalMonths: instrument.calibrationIntervalMonths,
    latest,
  });

  function view(record: repo.InstrumentRecord, w: { today: string; horizon: string }): MeasuringInstrumentView {
    const { instrument, latest, holder } = record;
    return {
      ...instrument,
      status: instrumentStatus(stateOf(instrument, latest), w.today, w.horizon),
      lastCalibratedOn: latest?.calibratedOn ?? null,
      lastResult: latest?.result ?? null,
      lastDeviation: latest?.deviation ?? null,
      nextDueOn: nextDueOf(latest, instrument.calibrationIntervalMonths),
      holder,
    };
  }

  async function detail(id: string): Promise<MeasuringInstrumentDetailView> {
    const record = await repo.findInstrument(db, id);
    if (!record) throw new MeasuringInstrumentNotFoundError(id);
    const [w, calibrations, assignments, files] = await Promise.all([
      window(),
      repo.listCalibrations(db, id),
      repo.listAssignments(db, id),
      repo.listFiles(db, id),
    ]);
    return {
      ...view(record, w),
      calibrations: calibrations.map((c) => ({ ...c, files: files.filter((f) => f.calibrationId === c.id) })),
      assignments,
      files: files.filter((f) => f.calibrationId === null),
      rejection: rejectionOf(calibrations, assignments),
    };
  }

  async function lockInstrument(tx: Tx, id: string): Promise<repo.InstrumentRow> {
    const row = await repo.findInstrumentForUpdate(tx, id);
    if (!row) throw new MeasuringInstrumentNotFoundError(id);
    return row;
  }

  async function lockCalibration(tx: Tx, id: string, calibrationId: string) {
    const instrument = await lockInstrument(tx, id);
    const calibration = await repo.findCalibration(tx, id, calibrationId);
    if (!calibration) throw new InstrumentCalibrationNotFoundError(calibrationId);
    return { instrument, calibration };
  }

  // Closes the holder's row on `day`; null = nobody has it. `assignmentId` =
  // the row the user meant, when it has to be that one.
  async function returnInTx(
    tx: Tx,
    instrument: repo.InstrumentRow,
    field: "returnedOn" | "retiredOn",
    day: string,
    userId: string,
    assignmentId?: string
  ) {
    const open = await repo.findOpenAssignment(tx, instrument.id);
    if (!open) return null;
    if (assignmentId !== undefined && assignmentId !== open.id) throw new InstrumentHolderChangedError(instrument.number);
    if (day < open.assignedOn) throw new InvalidInstrumentDateError(field, "too_early", open.assignedOn);
    await repo.closeAssignment(tx, open.id, day, userId);
    return { employeeId: open.employeeId, employeeNumber: open.employeeNumber };
  }

  const log = (instrument: { id: string; number: string }, action: string, more: Record<string, unknown>, userId: string) =>
    audit.log({ entityType: AUDIT_ENTITY, entityId: instrument.id, action, detail: { number: instrument.number, ...more }, userId });

  async function createOnce(input: CreateMeasuringInstrumentInput, ctx: InstrumentWriteContext) {
    return db.transaction(async (tx) => {
      const instrument = await insertInstrumentInTx(tx, input, ctx);
      if (input.lastCalibratedOn != null) {
        await addCalibrationInTx(tx, instrument, { calibratedOn: input.lastCalibratedOn, result: "approved" }, ctx);
      }
      const holder: AssignmentChange | null =
        input.employeeId != null ? await assignInstrumentInTx(tx, instrument, { employeeId: input.employeeId }, ctx) : null;
      return { instrument, holder };
    });
  }

  return {
    async list(query: ListMeasuringInstrumentsQuery): Promise<{ rows: MeasuringInstrumentView[]; total: number }> {
      const w = await window();
      const page = await repo.listInstruments(db, query, w);
      return { rows: page.rows.map((r) => view(r, w)), total: page.total };
    },

    get: detail,

    async suggestions(): Promise<MeasuringInstrumentSuggestions> {
      return repo.listSuggestions(db);
    },

    // With a number of its own a collision is the user's to resolve (409);
    // a series number that met one typed at the same moment is drawn again.
    async create(input: CreateMeasuringInstrumentInput, userId: string): Promise<MeasuringInstrumentDetailView> {
      const ctx = { userId, today: todayFn() };
      if (input.lastCalibratedOn != null) assertNotFuture("lastCalibratedOn", input.lastCalibratedOn, ctx.today);
      let created: Awaited<ReturnType<typeof createOnce>> | null = null;
      for (let attempt = 0; created === null; attempt++) {
        try {
          created = await createOnce(input, ctx);
        } catch (err) {
          if (!isUniqueViolation(err, repo.INSTRUMENT_NUMBER_UNIQUE)) throw err;
          if (input.number != null) throw new DuplicateMeasuringInstrumentNumberError(input.number);
          if (attempt >= NUMBER_RETRIES) throw new SeriesExhaustedError(INSTRUMENT_SERIES_KEY);
        }
      }
      const { instrument, holder } = created;
      await log(
        instrument,
        "created",
        {
          name: instrument.name,
          ...(input.lastCalibratedOn != null ? { lastCalibratedOn: input.lastCalibratedOn } : {}),
          ...(holder ? { employeeId: holder.employeeId, employeeNumber: holder.employeeNumber } : {}),
        },
        userId
      );
      return detail(instrument.id);
    },

    async update(id: string, input: UpdateMeasuringInstrumentInput, userId: string): Promise<MeasuringInstrumentDetailView> {
      let outcome: { number: string; changes: Changes };
      try {
        outcome = await db.transaction(async (tx) => {
          const existing = await lockInstrument(tx, id);
          const { changes, write } = changesOf(INSTRUMENT_FIELDS, existing, input);
          if (Object.keys(changes).length > 0) await repo.updateInstrument(tx, id, write as Partial<repo.InstrumentWrite>);
          return { number: input.number ?? existing.number, changes };
        });
      } catch (err) {
        if (isUniqueViolation(err, repo.INSTRUMENT_NUMBER_UNIQUE)) throw new DuplicateMeasuringInstrumentNumberError(input.number!);
        throw err;
      }
      if (Object.keys(outcome.changes).length > 0) await log({ id, number: outcome.number }, "updated", { changes: outcome.changes }, userId);
      return detail(id);
    },

    // Only an instrument without a history; its own files go with it.
    async delete(id: string, userId: string): Promise<void> {
      const removed = await db.transaction(async (tx) => {
        const existing = await lockInstrument(tx, id);
        if (await repo.hasHistory(tx, id)) throw new MeasuringInstrumentInUseError(existing.number);
        const files = await repo.listFiles(tx, id);
        await repo.deleteInstrument(tx, id);
        return { existing, files };
      });
      await log(removed.existing, "deleted", { name: removed.existing.name, files: removed.files.map((f) => f.filename) }, userId);
    },

    // --- the holder ---

    async assign(id: string, input: AssignMeasuringInstrumentInput, userId: string): Promise<MeasuringInstrumentDetailView> {
      const { instrument, change } = await db.transaction(async (tx) => {
        const locked = await lockInstrument(tx, id);
        return { instrument: locked, change: await assignInstrumentInTx(tx, locked, input, { userId, today: todayFn() }) };
      });
      await log(
        instrument,
        "assigned",
        {
          employeeId: change.employeeId,
          employeeNumber: change.employeeNumber,
          assignedOn: change.assignedOn,
          ...(change.from ? { fromEmployeeNumber: change.from.employeeNumber } : {}),
        },
        userId
      );
      return detail(id);
    },

    async return(id: string, input: ReturnMeasuringInstrumentInput, userId: string): Promise<MeasuringInstrumentDetailView> {
      const { instrument, returnedOn, holder } = await db.transaction(async (tx) => {
        const locked = await lockInstrument(tx, id);
        const today = todayFn();
        const day = input.returnedOn ?? today;
        assertNotFuture("returnedOn", day, today);
        const from = await returnInTx(tx, locked, "returnedOn", day, userId, input.assignmentId);
        if (!from) throw new InstrumentNotAssignedError(locked.number);
        return { instrument: locked, returnedOn: day, holder: from };
      });
      await log(instrument, "returned", { ...holder, returnedOn }, userId);
      return detail(id);
    },

    async listForEmployee(employeeId: string): Promise<EmployeeInstruments> {
      if (!(await repo.employeeExists(db, employeeId))) throw new EmployeeNotFoundError(employeeId);
      const [w, rows] = await Promise.all([window(), repo.listEmployeeAssignments(db, employeeId)]);
      const items: EmployeeInstrument[] = rows.map((r) => ({
        assignmentId: r.assignmentId,
        instrumentId: r.instrument.id,
        number: r.instrument.number,
        name: r.instrument.name,
        type: r.instrument.type,
        status: instrumentStatus(stateOf(r.instrument, r.latest), w.today, w.horizon),
        nextDueOn: nextDueOf(r.latest, r.instrument.calibrationIntervalMonths),
        assignedOn: r.assignedOn,
        returnedOn: r.returnedOn,
      }));
      return { current: items.filter((i) => i.returnedOn === null), previous: items.filter((i) => i.returnedOn !== null) };
    },

    // --- Spärra / Häv spärr, Kassera / Ta i bruk igen ---

    async block(id: string, input: BlockMeasuringInstrumentInput, userId: string): Promise<MeasuringInstrumentDetailView> {
      const { instrument, blockedOn } = await db.transaction(async (tx) => {
        const locked = await lockInstrument(tx, id);
        if (locked.retiredOn !== null) throw new MeasuringInstrumentRetiredError(locked.number);
        if (locked.blockedOn !== null) throw new MeasuringInstrumentAlreadyBlockedError(locked.number);
        const today = todayFn();
        const day = input.blockedOn ?? today;
        assertNotFuture("blockedOn", day, today);
        await repo.updateInstrument(tx, id, { blockedOn: day, blockReason: input.reason });
        return { instrument: locked, blockedOn: day };
      });
      await log(instrument, "blocked", { blockedOn, reason: input.reason }, userId);
      return detail(id);
    },

    async unblock(id: string, userId: string): Promise<MeasuringInstrumentDetailView> {
      const before = await db.transaction(async (tx) => {
        const locked = await lockInstrument(tx, id);
        if (locked.retiredOn !== null) throw new MeasuringInstrumentRetiredError(locked.number);
        if (locked.blockedOn === null) throw new MeasuringInstrumentNotBlockedError(locked.number);
        await repo.updateInstrument(tx, id, { blockedOn: null, blockReason: null });
        return locked;
      });
      await log(before, "unblocked", { blockedOn: before.blockedOn, reason: before.blockReason }, userId);
      return detail(id);
    },

    // Kassera takes the instrument back from its holder on the same day.
    async retire(id: string, input: RetireMeasuringInstrumentInput, userId: string): Promise<MeasuringInstrumentDetailView> {
      const { instrument, retiredOn, holder } = await db.transaction(async (tx) => {
        const locked = await lockInstrument(tx, id);
        if (locked.retiredOn !== null) throw new MeasuringInstrumentRetiredError(locked.number);
        const today = todayFn();
        const day = input.retiredOn ?? today;
        assertNotFuture("retiredOn", day, today);
        const from = await returnInTx(tx, locked, "retiredOn", day, userId);
        await repo.updateInstrument(tx, id, { retiredOn: day, retireReason: input.reason });
        return { instrument: locked, retiredOn: day, holder: from };
      });
      await log(instrument, "retired", { retiredOn, reason: input.reason, ...(holder ?? {}) }, userId);
      return detail(id);
    },

    // Ta i bruk igen: without a holder; a spärr from before is still there.
    async restore(id: string, userId: string): Promise<MeasuringInstrumentDetailView> {
      const before = await db.transaction(async (tx) => {
        const locked = await lockInstrument(tx, id);
        if (locked.retiredOn === null) throw new MeasuringInstrumentNotRetiredError(locked.number);
        await repo.updateInstrument(tx, id, { retiredOn: null, retireReason: null });
        return locked;
      });
      await log(before, "taken_into_use", { retiredOn: before.retiredOn, reason: before.retireReason }, userId);
      return detail(id);
    },

    // --- calibrations ---

    // The card, plus the new calibration's id for the certificate's upload.
    async addCalibration(id: string, input: CreateInstrumentCalibrationInput, userId: string): Promise<MeasuringInstrumentDetailView & { calibrationId: string }> {
      const { instrument, calibration } = await db.transaction(async (tx) => {
        const locked = await lockInstrument(tx, id);
        return { instrument: locked, calibration: await addCalibrationInTx(tx, locked, input, { userId, today: todayFn() }) };
      });
      await log(
        instrument,
        "calibration_added",
        {
          calibrationId: calibration.id,
          calibratedOn: calibration.calibratedOn,
          result: calibration.result,
          deviation: calibration.deviation,
          certificateNumber: calibration.certificateNumber,
        },
        userId
      );
      return { ...(await detail(id)), calibrationId: calibration.id };
    },

    // Tested on the locked row, like the instrument's own PATCH.
    async updateCalibration(id: string, calibrationId: string, input: UpdateInstrumentCalibrationInput, userId: string): Promise<MeasuringInstrumentDetailView> {
      const { instrument, calibratedOn, changes } = await db.transaction(async (tx) => {
        const { instrument: locked, calibration } = await lockCalibration(tx, id, calibrationId);
        const diff = changesOf(CALIBRATION_FIELDS, calibration, input);
        if (Object.keys(diff.changes).length > 0) {
          const merged = { ...calibration, ...diff.write } as repo.CalibrationRow;
          assertCalibrationDates(merged, todayFn());
          await repo.updateCalibration(tx, calibrationId, diff.write as Partial<repo.CalibrationWrite>);
        }
        return { instrument: locked, calibratedOn: calibration.calibratedOn, changes: diff.changes };
      });
      if (Object.keys(changes).length > 0) await log(instrument, "calibration_updated", { calibrationId, calibratedOn, changes }, userId);
      return detail(id);
    },

    // The certificates go with the calibration.
    async deleteCalibration(id: string, calibrationId: string, userId: string): Promise<MeasuringInstrumentDetailView> {
      const { instrument, calibration, files } = await db.transaction(async (tx) => {
        const locked = await lockCalibration(tx, id, calibrationId);
        const certificates = (await repo.listFiles(tx, id)).filter((f) => f.calibrationId === calibrationId);
        await repo.deleteCalibration(tx, calibrationId);
        return { ...locked, files: certificates };
      });
      await log(
        instrument,
        "calibration_deleted",
        {
          calibratedOn: calibration.calibratedOn,
          result: calibration.result,
          deviation: calibration.deviation,
          performedBy: calibration.performedBy,
          certificateNumber: calibration.certificateNumber,
          files: files.map((f) => f.filename),
        },
        userId
      );
      return detail(id);
    },

    // --- files ---

    // calibrationId null = the instrument's own file, otherwise a certificate.
    async addFile(
      id: string,
      calibrationId: string | null,
      file: { filename: string; contentType: string; data: Buffer },
      userId: string
    ): Promise<InstrumentFileView> {
      if (!(INSTRUMENT_FILE_TYPES as readonly string[]).includes(file.contentType) || !hasSignature(file.contentType, file.data)) {
        throw new InvalidInstrumentFileTypeError(file.contentType);
      }
      const sha256 = createHash("sha256").update(file.data).digest("hex");
      const filename = file.filename.slice(0, 255);
      const { instrument, row } = await db.transaction(async (tx) => {
        const locked = calibrationId === null ? await lockInstrument(tx, id) : (await lockCalibration(tx, id, calibrationId)).instrument;
        const inserted = await repo.insertFile(tx, {
          instrumentId: id,
          calibrationId,
          filename,
          contentType: file.contentType,
          sizeBytes: file.data.length,
          sha256,
          data: file.data,
          uploadedBy: userId,
        });
        return { instrument: locked, row: inserted };
      });
      await log(instrument, "file_added", { fileId: row.id, filename, sizeBytes: row.sizeBytes, sha256, ...(calibrationId ? { calibrationId } : {}) }, userId);
      return row;
    },

    async downloadFile(id: string, fileId: string) {
      const file = await repo.findFile(db, id, fileId);
      if (!file) throw new InstrumentFileNotFoundError(fileId);
      return file;
    },

    async removeFile(id: string, fileId: string, userId: string): Promise<void> {
      const { instrument, removed } = await db.transaction(async (tx) => {
        const locked = await lockInstrument(tx, id);
        const deleted = await repo.deleteFile(tx, id, fileId);
        if (!deleted) throw new InstrumentFileNotFoundError(fileId);
        return { instrument: locked, removed: deleted };
      });
      await log(
        instrument,
        "file_deleted",
        { fileId, filename: removed.filename, sha256: removed.sha256, ...(removed.calibrationId ? { calibrationId: removed.calibrationId } : {}) },
        userId
      );
    },
  };
}

export type MeasuringInstrumentService = ReturnType<typeof createMeasuringInstrumentService>;

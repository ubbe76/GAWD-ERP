import type { Tx } from "@navet/db";
import { calibrationDatesProblem, type CreateInstrumentCalibrationInput, type CreateMeasuringInstrumentInput } from "@navet/shared";
import { addDays } from "../../system/service/delivery-days.js";
import { EmployeeNotFoundError } from "../../timereport/service/timereport.service.js";
import { issueInstrumentNumber } from "../repository/instrument-number.js";
import * as repo from "../repository/measuring-instrument.repository.js";
import {
  InstrumentAlreadyAssignedError,
  InstrumentEmployeeInactiveError,
  InvalidInstrumentDateError,
  MeasuringInstrumentRetiredError,
  type InstrumentDateField,
} from "./measuring-instrument.errors.js";

// Mätinstrument — the writes that more than one caller makes in its own
// transaction (the register's service, the import). The rules live here, so
// every way in follows them. An `instrument` argument is the row read with
// findInstrumentForUpdate (or just inserted) in the same transaction.

export interface InstrumentWriteContext {
  userId: string | null;
  // Today as a Stockholm day.
  today: string;
}

export function assertNotFuture(field: InstrumentDateField, day: string, today: string): void {
  if (day > today) throw new InvalidInstrumentDateError(field, "future", today);
}

export function assertCalibrationDates(values: { calibratedOn: string; nextDueOn?: string | null }, today: string): void {
  assertNotFuture("calibratedOn", values.calibratedOn, today);
  if (calibrationDatesProblem(values)) throw new InvalidInstrumentDateError("nextDueOn", "too_early", addDays(values.calibratedOn, 1));
}

// Without a number of its own the instrument takes the next free one in the
// MI series. A number that is already taken is the unique violation
// repo.INSTRUMENT_NUMBER_UNIQUE — the caller maps or retries it.
export async function insertInstrumentInTx(
  tx: Tx,
  input: Omit<CreateMeasuringInstrumentInput, "lastCalibratedOn" | "employeeId">,
  ctx: InstrumentWriteContext
): Promise<repo.InstrumentRow> {
  return repo.insertInstrument(tx, {
    number: input.number ?? (await issueInstrumentNumber(tx)),
    name: input.name,
    type: input.type ?? null,
    manufacturer: input.manufacturer ?? null,
    model: input.model ?? null,
    serialNumber: input.serialNumber ?? null,
    measuringRange: input.measuringRange ?? null,
    resolution: input.resolution ?? null,
    location: input.location ?? null,
    note: input.note ?? null,
    calibrationIntervalMonths: input.calibrationIntervalMonths ?? null,
    permittedDeviation: input.permittedDeviation ?? null,
    deviationUnit: input.deviationUnit ?? null,
    createdBy: ctx.userId,
  });
}

// Registrera kalibrering. A rejected one changes the status only (derived):
// the holder keeps the instrument until somebody decides.
export async function addCalibrationInTx(
  tx: Tx,
  instrument: repo.InstrumentRow,
  input: CreateInstrumentCalibrationInput,
  ctx: InstrumentWriteContext
): Promise<repo.CalibrationRow> {
  if (instrument.retiredOn !== null) throw new MeasuringInstrumentRetiredError(instrument.number);
  assertCalibrationDates(input, ctx.today);
  return repo.insertCalibration(tx, {
    instrumentId: instrument.id,
    calibratedOn: input.calibratedOn,
    result: input.result,
    deviation: input.deviation ?? null,
    performedBy: input.performedBy ?? null,
    certificateNumber: input.certificateNumber ?? null,
    nextDueOn: input.nextDueOn ?? null,
    note: input.note ?? null,
    createdBy: ctx.userId,
  });
}

export interface AssignmentChange {
  employeeId: string;
  employeeNumber: string;
  assignedOn: string;
  // Byt innehavare: who had it until then.
  from: { employeeId: string | null; employeeNumber: string | null } | null;
}

// Tilldela / Byt innehavare: closes the holder's row on the new one's first
// day. Allowed for a blocked, rejected or overdue instrument (the web asks
// first), never for a retired one. The day may not overlap an earlier
// assignment — an instrument has one holder at a time, in the history too.
export async function assignInstrumentInTx(
  tx: Tx,
  instrument: repo.InstrumentRow,
  input: { employeeId: string; assignedOn?: string },
  ctx: InstrumentWriteContext
): Promise<AssignmentChange> {
  if (instrument.retiredOn !== null) throw new MeasuringInstrumentRetiredError(instrument.number);
  const employee = await repo.lockEmployeeForAssignment(tx, input.employeeId);
  if (!employee) throw new EmployeeNotFoundError(input.employeeId);
  if (!employee.active || employee.anonymizedAt !== null) throw new InstrumentEmployeeInactiveError(input.employeeId);
  const open = await repo.findOpenAssignment(tx, instrument.id);
  if (open?.employeeId === input.employeeId) throw new InstrumentAlreadyAssignedError(instrument.number);
  const assignedOn = input.assignedOn ?? ctx.today;
  assertNotFuture("assignedOn", assignedOn, ctx.today);
  const earliest = open ? open.assignedOn : await repo.lastReturnedOn(tx, instrument.id);
  if (earliest !== null && assignedOn < earliest) throw new InvalidInstrumentDateError("assignedOn", "too_early", earliest);
  if (open) await repo.closeAssignment(tx, open.id, assignedOn, ctx.userId);
  await repo.insertAssignment(tx, { instrumentId: instrument.id, employeeId: employee.id, assignedOn, assignedBy: ctx.userId });
  return {
    employeeId: employee.id,
    employeeNumber: employee.employeeNumber,
    assignedOn,
    from: open ? { employeeId: open.employeeId, employeeNumber: open.employeeNumber } : null,
  };
}

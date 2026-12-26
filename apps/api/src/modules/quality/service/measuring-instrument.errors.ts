// Mätinstrument — the register's domain errors. The route maps them to a
// status; the code is derived from the class name (error-body.ts) and the
// Swedish text lives in the web's dictionary (lib/errorMessages.ts).

// 404
export class MeasuringInstrumentNotFoundError extends Error {
  constructor(id: string) {
    super(`Measuring instrument ${id} not found`);
    this.name = "MeasuringInstrumentNotFoundError";
  }
}

// 409: another instrument already has the number the user chose.
export class DuplicateMeasuringInstrumentNumberError extends Error {
  constructor(number: string) {
    super(`Measuring instrument number ${number} is already taken`);
    this.name = "DuplicateMeasuringInstrumentNumberError";
  }
}

// 409: an instrument with calibrations or assignments is retired, not deleted.
export class MeasuringInstrumentInUseError extends Error {
  constructor(number: string) {
    super(`Measuring instrument ${number} has calibrations or assignments and cannot be deleted — retire it instead`);
    this.name = "MeasuringInstrumentInUseError";
  }
}

// 409: the instrument is kasserat — Ta i bruk igen first.
export class MeasuringInstrumentRetiredError extends Error {
  constructor(number: string) {
    super(`Measuring instrument ${number} is retired`);
    this.name = "MeasuringInstrumentRetiredError";
  }
}

// 409: Ta i bruk igen on an instrument that is not retired.
export class MeasuringInstrumentNotRetiredError extends Error {
  constructor(number: string) {
    super(`Measuring instrument ${number} is not retired`);
    this.name = "MeasuringInstrumentNotRetiredError";
  }
}

// 409: Spärra on an instrument that is already blocked.
export class MeasuringInstrumentAlreadyBlockedError extends Error {
  constructor(number: string) {
    super(`Measuring instrument ${number} is already blocked`);
    this.name = "MeasuringInstrumentAlreadyBlockedError";
  }
}

// 409: Häv spärr on an instrument that is not blocked.
export class MeasuringInstrumentNotBlockedError extends Error {
  constructor(number: string) {
    super(`Measuring instrument ${number} is not blocked`);
    this.name = "MeasuringInstrumentNotBlockedError";
  }
}

// 409: Tilldela to the employee who already has it.
export class InstrumentAlreadyAssignedError extends Error {
  constructor(number: string) {
    super(`Measuring instrument ${number} is already assigned to the employee`);
    this.name = "InstrumentAlreadyAssignedError";
  }
}

// 409: Återlämna an instrument nobody has.
export class InstrumentNotAssignedError extends Error {
  constructor(number: string) {
    super(`Measuring instrument ${number} is not assigned to anyone`);
    this.name = "InstrumentNotAssignedError";
  }
}

// 409: Återlämna names the holding the user saw, and it is not the open one.
export class InstrumentHolderChangedError extends Error {
  constructor(number: string) {
    super(`Measuring instrument ${number} has another holder now`);
    this.name = "InstrumentHolderChangedError";
  }
}

// 400: an inactive or anonymized employee gets no instrument.
export class InstrumentEmployeeInactiveError extends Error {
  constructor(employeeId: string) {
    super(`Employee ${employeeId} is inactive and cannot be assigned an instrument`);
    this.name = "InstrumentEmployeeInactiveError";
  }
}

export type InstrumentDateField = "assignedOn" | "returnedOn" | "blockedOn" | "retiredOn" | "calibratedOn" | "lastCalibratedOn" | "nextDueOn";

// 400: a day in the future, or before the day it has to follow. `limit` is
// the latest (future) or the earliest (too_early) day the field takes.
export class InvalidInstrumentDateError extends Error {
  constructor(
    readonly field: InstrumentDateField,
    readonly reason: "future" | "too_early",
    readonly limit: string
  ) {
    super(reason === "future" ? `${field} must not be after ${limit}` : `${field} must not be before ${limit}`);
    this.name = "InvalidInstrumentDateError";
  }
}

// 404
export class InstrumentCalibrationNotFoundError extends Error {
  constructor(id: string) {
    super(`Calibration ${id} not found on the measuring instrument`);
    this.name = "InstrumentCalibrationNotFoundError";
  }
}

// 404
export class InstrumentFileNotFoundError extends Error {
  constructor(id: string) {
    super(`File ${id} not found on the measuring instrument`);
    this.name = "InstrumentFileNotFoundError";
  }
}

// 400: only PDF, JPEG and PNG whose first bytes match the type.
export class InvalidInstrumentFileTypeError extends Error {
  constructor(contentType: string) {
    super(`File type ${contentType} is not supported — upload PDF, JPEG or PNG`);
    this.name = "InvalidInstrumentFileTypeError";
  }
}

// 400: the file is over 20 MB (@fastify/multipart's FST_REQ_FILE_TOO_LARGE,
// or a truncated stream, mapped by the route).
export class InstrumentFileTooLargeError extends Error {
  constructor() {
    super("The file is too large — at most 20 MB");
    this.name = "InstrumentFileTooLargeError";
  }
}

import { z } from "zod";
import { businessDateSchema } from "./business-date.js";
import { blankSafe, numericMax, numericStep, optionalText } from "./coerce.js";
import { listQuerySchema, sortParam } from "./list.js";

// Mätinstrument med kalibrering (Kvalitet, migration 0262). The status, the
// next calibration and the holder are derived at read time (the pure rule is
// apps/api/src/modules/quality/service/instrument-status.ts); the web keeps
// its own copy of the labels.

export const INSTRUMENT_CALIBRATION_RESULTS = ["approved", "adjusted", "rejected"] as const;
export const instrumentCalibrationResultSchema = z.enum(INSTRUMENT_CALIBRATION_RESULTS);
export type InstrumentCalibrationResult = z.infer<typeof instrumentCalibrationResultSchema>;
export const INSTRUMENT_CALIBRATION_RESULT_LABELS: Record<InstrumentCalibrationResult, string> = {
  approved: "Godkänd",
  adjusted: "Godkänd efter justering",
  rejected: "Underkänd",
};

// Derived, never stored — in the rule's order, the first that applies.
export const MEASURING_INSTRUMENT_STATUSES = [
  "retired",
  "blocked",
  "rejected",
  "not_required",
  "uncalibrated",
  "overdue",
  "due_soon",
  "ok",
] as const;
export type MeasuringInstrumentStatus = (typeof MEASURING_INSTRUMENT_STATUSES)[number];
export const MEASURING_INSTRUMENT_STATUS_LABELS: Record<MeasuringInstrumentStatus, string> = {
  retired: "Kasserad",
  blocked: "Spärrad",
  rejected: "Underkänd",
  not_required: "Kalibreras inte",
  uncalibrated: "Ej kalibrerad",
  overdue: "Förfallen",
  due_soon: "Kalibreras snart",
  ok: "Kalibrerad",
};

// Att åtgärda = exactly the alert's rows. A blocked or retired instrument is
// never among them: somebody has already decided about it.
export const MEASURING_INSTRUMENT_ATTENTION_STATUSES = [
  "rejected",
  "uncalibrated",
  "overdue",
  "due_soon",
] as const satisfies readonly MeasuringInstrumentStatus[];

// The list's status filter: the eight statuses plus `attention` and `open`
// (everything not retired — the list page's default).
export const MEASURING_INSTRUMENT_STATUS_FILTERS = [...MEASURING_INSTRUMENT_STATUSES, "attention", "open"] as const;
export const measuringInstrumentStatusFilterSchema = z.enum(MEASURING_INSTRUMENT_STATUS_FILTERS);
export type MeasuringInstrumentStatusFilter = z.infer<typeof measuringInstrumentStatusFilterSchema>;

export const MEASURING_INSTRUMENT_NUMBER_MAX = 30;
export const CALIBRATION_INTERVAL_MONTHS_MAX = 120;

// Avvikelse and Tillåten avvikelse: numeric(12, 6), in the instrument's own
// unit (Enhet för avvikelse).
export const DEVIATION_MAX = numericMax(12, 6);
export const DEVIATION_STEP = numericStep(6);
export const DEVIATION_UNIT_MAX = 20;

// Whether a calibration's deviation is more than the instrument may have —
// the ONE comparison (the web mirrors it). Always against what the instrument
// says now. It proposes a result and is said beside it, but it never decides
// one: the status follows the result alone.
export function exceedsPermittedDeviation(deviation: number | null, permitted: number | null): boolean {
  return deviation !== null && permitted !== null && Math.abs(deviation) > permitted;
}

const instrumentFields = {
  number: z.string().trim().min(1).max(MEASURING_INSTRUMENT_NUMBER_MAX),
  // Benämning.
  name: z.string().trim().min(1).max(200),
  type: optionalText(100),
  manufacturer: optionalText(100),
  model: optionalText(100),
  serialNumber: optionalText(100),
  // Mätområde / Upplösning.
  measuringRange: optionalText(100),
  resolution: optionalText(100),
  // Förvaras.
  location: optionalText(100),
  note: optionalText(5000),
  // null = Kalibreras inte.
  calibrationIntervalMonths: blankSafe(z.coerce.number().int().min(1).max(CALIBRATION_INTERVAL_MONTHS_MAX)).nullable(),
  // Tillåten avvikelse (±); null = not given.
  permittedDeviation: blankSafe(z.coerce.number().min(DEVIATION_STEP).max(DEVIATION_MAX)).nullable(),
  deviationUnit: optionalText(DEVIATION_UNIT_MAX),
};

export const createMeasuringInstrumentSchema = z.object({
  // Blank = the next free number in the MI series.
  number: optionalText(MEASURING_INSTRUMENT_NUMBER_MAX).optional(),
  name: instrumentFields.name,
  type: instrumentFields.type.optional(),
  manufacturer: instrumentFields.manufacturer.optional(),
  model: instrumentFields.model.optional(),
  serialNumber: instrumentFields.serialNumber.optional(),
  measuringRange: instrumentFields.measuringRange.optional(),
  resolution: instrumentFields.resolution.optional(),
  location: instrumentFields.location.optional(),
  note: instrumentFields.note.optional(),
  calibrationIntervalMonths: instrumentFields.calibrationIntervalMonths.optional(),
  permittedDeviation: instrumentFields.permittedDeviation.optional(),
  deviationUnit: instrumentFields.deviationUnit.optional(),
  // Senast kalibrerad: becomes an approved calibration in the same transaction.
  lastCalibratedOn: businessDateSchema.nullable().optional(),
  // Innehavare: becomes an assignment from today in the same transaction.
  employeeId: z.string().uuid().nullable().optional(),
});
export type CreateMeasuringInstrumentInput = z.infer<typeof createMeasuringInstrumentSchema>;

export const updateMeasuringInstrumentSchema = z
  .object(instrumentFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");
export type UpdateMeasuringInstrumentInput = z.infer<typeof updateMeasuringInstrumentSchema>;

const calibrationFields = {
  calibratedOn: businessDateSchema,
  result: instrumentCalibrationResultSchema,
  // Avvikelse, with its sign; null = not measured.
  deviation: blankSafe(z.coerce.number().min(-DEVIATION_MAX).max(DEVIATION_MAX)).nullable(),
  // Utförd av.
  performedBy: optionalText(200),
  // Intygsnummer.
  certificateNumber: optionalText(100),
  // Nästa kalibrering; null = according to the instrument's interval.
  nextDueOn: businessDateSchema.nullable(),
  note: optionalText(5000),
};

// Also a CHECK in the table. The service's rule, not the schemas': a PATCH is
// tested on the merged row, and both answer invalid-instrument-date, which
// says which day is wrong (assertCalibrationDates).
export function calibrationDatesProblem(values: { calibratedOn: string; nextDueOn?: string | null }): string | null {
  return values.nextDueOn != null && values.nextDueOn <= values.calibratedOn ? "nextDueOn must be after calibratedOn" : null;
}

// Registrera kalibrering. That the day is not in the future is the service's
// rule too (today is a Stockholm day, which a schema does not know).
export const createInstrumentCalibrationSchema = z.object({
  ...calibrationFields,
  deviation: calibrationFields.deviation.optional(),
  performedBy: calibrationFields.performedBy.optional(),
  certificateNumber: calibrationFields.certificateNumber.optional(),
  nextDueOn: calibrationFields.nextDueOn.optional(),
  note: calibrationFields.note.optional(),
});
export type CreateInstrumentCalibrationInput = z.infer<typeof createInstrumentCalibrationSchema>;

export const updateInstrumentCalibrationSchema = z
  .object(calibrationFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");
export type UpdateInstrumentCalibrationInput = z.infer<typeof updateInstrumentCalibrationSchema>;

// Tilldela / Byt innehavare and Återlämna; the day defaults to today.
export const assignMeasuringInstrumentSchema = z.object({
  employeeId: z.string().uuid(),
  assignedOn: businessDateSchema.optional(),
});
export type AssignMeasuringInstrumentInput = z.infer<typeof assignMeasuringInstrumentSchema>;

export const returnMeasuringInstrumentSchema = z.object({
  returnedOn: businessDateSchema.optional(),
  // The holding the user saw: refused when somebody else has got the
  // instrument since. Without it whoever has it returns it.
  assignmentId: z.string().uuid().optional(),
});
export type ReturnMeasuringInstrumentInput = z.infer<typeof returnMeasuringInstrumentSchema>;

const reasonSchema = z.string().trim().min(1).max(500);

// Spärra and Kassera; the day defaults to today.
export const blockMeasuringInstrumentSchema = z.object({
  reason: reasonSchema,
  blockedOn: businessDateSchema.optional(),
});
export type BlockMeasuringInstrumentInput = z.infer<typeof blockMeasuringInstrumentSchema>;

export const retireMeasuringInstrumentSchema = z.object({
  reason: reasonSchema,
  retiredOn: businessDateSchema.optional(),
});
export type RetireMeasuringInstrumentInput = z.infer<typeof retireMeasuringInstrumentSchema>;

export const listMeasuringInstrumentsQuerySchema = listQuerySchema.extend({
  status: measuringInstrumentStatusFilterSchema.optional(),
  // Typ, exactly as written on the instruments (GET …/suggestions).
  type: z.string().trim().min(1).max(100).optional(),
  // Innehavare: the instruments the employee has now.
  employeeId: z.string().uuid().optional(),
  sort: sortParam(["number", "name", "type", "holderName", "location", "lastCalibratedOn", "nextDueOn", "status"]),
});
export type ListMeasuringInstrumentsQuery = z.infer<typeof listMeasuringInstrumentsQuerySchema>;

// --- The API's answers (the web mirrors these in its own types) ---

// Who has the instrument now: employee number and name, as the employee
// directory gives them. `active` false = har slutat.
export interface InstrumentHolder {
  employeeId: string;
  employeeNumber: string;
  name: string;
  active: boolean;
  assignedOn: string;
}

export interface MeasuringInstrumentFields {
  id: string;
  number: string;
  name: string;
  type: string | null;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  measuringRange: string | null;
  resolution: string | null;
  location: string | null;
  note: string | null;
  calibrationIntervalMonths: number | null;
  permittedDeviation: number | null;
  deviationUnit: string | null;
  blockedOn: string | null;
  blockReason: string | null;
  retiredOn: string | null;
  retireReason: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  // Derived.
  status: MeasuringInstrumentStatus;
  // The latest calibration, whatever its result.
  lastCalibratedOn: string | null;
  lastResult: InstrumentCalibrationResult | null;
  lastDeviation: number | null;
  // The latest calibration's own date, otherwise its day + the interval; null
  // when it is rejected.
  nextDueOn: string | null;
  holder: InstrumentHolder | null;
}

export type MeasuringInstrumentListRow = MeasuringInstrumentFields;

export interface MeasuringInstrumentList {
  rows: MeasuringInstrumentListRow[];
  total: number;
}

export interface InstrumentFile {
  id: string;
  instrumentId: string;
  // null = the instrument's own file, otherwise the calibration's certificate.
  calibrationId: string | null;
  filename: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  uploadedBy: string | null;
  createdAt: string;
}

export interface InstrumentCalibration {
  id: string;
  instrumentId: string;
  calibratedOn: string;
  result: InstrumentCalibrationResult;
  deviation: number | null;
  performedBy: string | null;
  certificateNumber: string | null;
  // As given; null = according to the interval.
  nextDueOn: string | null;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  files: InstrumentFile[];
}

export interface InstrumentAssignment {
  id: string;
  // null (with the number and the name) = the employee has been deleted.
  employeeId: string | null;
  employeeNumber: string | null;
  employeeName: string | null;
  employeeActive: boolean | null;
  assignedOn: string;
  // null = has it now.
  returnedOn: string | null;
}

// Only while the latest calibration is rejected: who has had the instrument
// since the last approved one (that day included).
export interface InstrumentRejection {
  // The last approved calibration's day; null = never approved.
  approvedOn: string | null;
  assignments: InstrumentAssignment[];
}

export interface MeasuringInstrumentDetail extends MeasuringInstrumentFields {
  // Latest first; the first one decides the status.
  calibrations: InstrumentCalibration[];
  // Newest first; the first one without a returnedOn is the holder.
  assignments: InstrumentAssignment[];
  // The instrument's own files, not the certificates.
  files: InstrumentFile[];
  rejection: InstrumentRejection | null;
}

// GET /measuring-instruments/suggestions: what has been written before.
export interface MeasuringInstrumentSuggestions {
  types: string[];
  performedBy: string[];
}

// GET /employees/:id/measuring-instruments (Personalkortet).
export interface EmployeeInstrument {
  assignmentId: string;
  instrumentId: string;
  number: string;
  name: string;
  type: string | null;
  status: MeasuringInstrumentStatus;
  nextDueOn: string | null;
  assignedOn: string;
  returnedOn: string | null;
}

export interface EmployeeInstruments {
  current: EmployeeInstrument[];
  previous: EmployeeInstrument[];
}

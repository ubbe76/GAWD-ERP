// Mirror of @navet/shared's measuring instrument types and labels (the web
// cannot import @navet/shared — Turbopack vs .js-suffix imports). Source of
// truth: packages/shared/src/measuring-instrument.ts. The texts below the
// mirror (what a status says in words, the question before an assignment)
// are the web's own. Pure, and not a client file: the pages call it too.
import type { Status } from "../components/ui/StatusPill";

export const INSTRUMENT_CALIBRATION_RESULTS = ["approved", "adjusted", "rejected"] as const;
export type InstrumentCalibrationResult = (typeof INSTRUMENT_CALIBRATION_RESULTS)[number];
export const INSTRUMENT_CALIBRATION_RESULT_LABELS: Record<InstrumentCalibrationResult, string> = {
  approved: "Godkänd",
  adjusted: "Godkänd efter justering",
  rejected: "Underkänd",
};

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

export const MEASURING_INSTRUMENT_ATTENTION_STATUSES: readonly MeasuringInstrumentStatus[] = [
  "rejected",
  "uncalibrated",
  "overdue",
  "due_soon",
];

export const MEASURING_INSTRUMENT_NUMBER_MAX = 30;
export const CALIBRATION_INTERVAL_MONTHS_MAX = 120;
export const DEVIATION_MAX = 999999.999999;
export const DEVIATION_UNIT_MAX = 20;

// More off than the instrument may be — against what it says now.
export function exceedsPermittedDeviation(deviation: number | null, permitted: number | null): boolean {
  return deviation !== null && permitted !== null && Math.abs(deviation) > permitted;
}

export interface InstrumentHolder {
  employeeId: string;
  employeeNumber: string;
  name: string;
  // false = har slutat.
  active: boolean;
  assignedOn: string;
}

export interface MeasuringInstrument {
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
  // ± in deviationUnit, the calibrations' unit too.
  permittedDeviation: number | null;
  deviationUnit: string | null;
  blockedOn: string | null;
  blockReason: string | null;
  retiredOn: string | null;
  retireReason: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  status: MeasuringInstrumentStatus;
  lastCalibratedOn: string | null;
  lastResult: InstrumentCalibrationResult | null;
  lastDeviation: number | null;
  // null also when the latest calibration is rejected.
  nextDueOn: string | null;
  holder: InstrumentHolder | null;
}

export interface MeasuringInstrumentList {
  rows: MeasuringInstrument[];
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
  // With its sign, before any adjustment; null = not measured.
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
  returnedOn: string | null;
}

export interface MeasuringInstrumentDetail extends MeasuringInstrument {
  // Latest first; the first one decides the status.
  calibrations: InstrumentCalibration[];
  // Newest first; the first one without a returnedOn is the holder.
  assignments: InstrumentAssignment[];
  files: InstrumentFile[];
  // Only while the latest calibration is rejected: who has had the
  // instrument since the last approved one (null = never approved).
  rejection: { approvedOn: string | null; assignments: InstrumentAssignment[] } | null;
}

export interface MeasuringInstrumentSuggestions {
  types: string[];
  performedBy: string[];
}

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

// --- the web's own ---

export const instrumentHref = (id: string) => `/kvalitet/matinstrument/${id}`;

// En färg per betydelse: red = may not be measured with until it is
// calibrated, yellow = soon. Spärrad and Kasserad are neutral — somebody has
// already decided about them.
export const INSTRUMENT_PILL: Record<MeasuringInstrumentStatus, Status> = {
  retired: "draft",
  blocked: "draft",
  rejected: "stopped",
  not_required: "draft",
  uncalibrated: "stopped",
  overdue: "stopped",
  due_soon: "delayed",
  ok: "running",
};

export const needsAttention = (status: MeasuringInstrumentStatus) => MEASURING_INSTRUMENT_ATTENTION_STATUSES.includes(status);

type StatusFacts = Pick<
  MeasuringInstrument,
  | "status"
  | "nextDueOn"
  | "lastCalibratedOn"
  | "lastResult"
  | "lastDeviation"
  | "permittedDeviation"
  | "deviationUnit"
  | "blockedOn"
  | "blockReason"
  | "retiredOn"
  | "retireReason"
>;

type DeviationFacts = Pick<MeasuringInstrument, "permittedDeviation" | "deviationUnit">;

// "0,02 mm", "−3 %", "0,2°" — as many decimals as it was given with.
export function deviationText(value: number, unit: string | null): string {
  return `${value.toLocaleString("sv-SE", { maximumFractionDigits: 6 })}${unit && unit !== "°" ? ` ${unit}` : (unit ?? "")}`;
}

// "±0,03 mm"; null = none is given.
export function permittedDeviationText(i: DeviationFacts): string | null {
  return i.permittedDeviation === null ? null : `±${deviationText(i.permittedDeviation, i.deviationUnit)}`;
}

// "Mer än tillåtna ±0,03 mm" under a deviation that is; null = nothing to say.
export function exceededText(deviation: number | null, i: DeviationFacts): string | null {
  return exceedsPermittedDeviation(deviation, i.permittedDeviation) ? `Mer än tillåtna ${permittedDeviationText(i)}` : null;
}

// Godkänd although the instrument is more off than it may be: asked about
// before it is saved. An adjusted one is not — its deviation is from before
// the adjustment. null = nothing to ask.
export function approveQuestion(result: InstrumentCalibrationResult, deviation: number | null, i: DeviationFacts): string | null {
  if (result !== "approved" || !exceedsPermittedDeviation(deviation, i.permittedDeviation)) return null;
  return `Avvikelsen ${deviationText(deviation!, i.deviationUnit)} är mer än tillåtna ${permittedDeviationText(i)}. Vill du ändå spara kalibreringen som godkänd?`;
}

// The status in plain words, first on the card.
export function instrumentStatusText(i: StatusFacts): string {
  switch (i.status) {
    case "retired":
      return `Kasserad ${i.retiredOn}`;
    case "blocked":
      return `Spärrad sedan ${i.blockedOn}`;
    case "rejected":
      return `Underkänd ${i.lastCalibratedOn}`;
    case "overdue":
      return `Förfallen sedan ${i.nextDueOn}`;
    case "due_soon":
    case "ok":
      return `Kalibreras senast ${i.nextDueOn}`;
    default:
      return MEASURING_INSTRUMENT_STATUS_LABELS[i.status];
  }
}

// The line under it: why it is blocked or retired, and the calibration the
// status rests on.
export function instrumentStatusDetail(i: StatusFacts): string {
  const parts: string[] = [];
  if (i.status === "retired" && i.retireReason) parts.push(i.retireReason);
  if (i.status === "blocked" && i.blockReason) parts.push(i.blockReason);
  if (i.lastCalibratedOn === null) parts.push("Ingen kalibrering registrerad");
  // Underkänd already says the day and the result.
  else if (i.status !== "rejected") {
    const result = i.lastResult ? ` (${INSTRUMENT_CALIBRATION_RESULT_LABELS[i.lastResult].toLowerCase()})` : "";
    parts.push(`Senast kalibrerad ${i.lastCalibratedOn}${result}`);
  }
  if (i.lastDeviation !== null) {
    const permitted = permittedDeviationText(i);
    parts.push(`Avvikelse ${deviationText(i.lastDeviation, i.deviationUnit)}${permitted ? ` (tillåtet ${permitted})` : ""}`);
  }
  if (i.status === "blocked" && i.nextDueOn) parts.push(`Kalibreras senast ${i.nextDueOn}`);
  return parts.join(" · ");
}

// Resultat in the card's table: filled only while it is the calibration that
// makes the instrument Underkänd — one that has been followed by an approved
// calibration is history, and asks for nothing.
export function isOpenRejection(instrument: Pick<MeasuringInstrumentDetail, "status" | "calibrations">, calibration: InstrumentCalibration): boolean {
  return instrument.status === "rejected" && calibration.id === instrument.calibrations[0]?.id;
}

// …and Nästa kalibrering there. The latest one's day is worked out by the
// API; an older one's followed the interval of its time.
export function calibrationNextDueText(
  instrument: Pick<MeasuringInstrumentDetail, "nextDueOn" | "calibrations">,
  calibration: InstrumentCalibration
): string {
  if (calibration.result === "rejected") return "–";
  if (calibration.nextDueOn) return calibration.nextDueOn;
  return calibration.id === instrument.calibrations[0]?.id ? (instrument.nextDueOn ?? "–") : "Enligt intervallet";
}

// "1004 Eva Exempel (har slutat)" — as in the list's export.
export function holderText(holder: Pick<InstrumentHolder, "employeeNumber" | "name" | "active">): string {
  return `${holder.employeeNumber} ${holder.name}${holder.active ? "" : " (har slutat)"}`;
}

export function assignmentText(a: Pick<InstrumentAssignment, "employeeNumber" | "employeeName" | "employeeActive">): string {
  if (a.employeeName === null) return "Raderad anställd";
  return holderText({ employeeNumber: a.employeeNumber ?? "", name: a.employeeName, active: a.employeeActive !== false }).trim();
}

// The second line of a hit when an instrument is picked for an employee: who
// has it now, and what is wrong with it if anything is.
export function instrumentPickerText(i: Pick<MeasuringInstrument, "holder"> & StatusFacts, employeeId: string): string {
  const where = !i.holder ? "Ledigt" : i.holder.employeeId === employeeId ? "Har redan" : `Finns hos ${holderText(i.holder)}`;
  return i.status === "blocked" || needsAttention(i.status) ? `${where} · ${instrumentStatusText(i)}` : where;
}

// Assigning a blocked, rejected or overdue instrument is allowed, but asked
// about first. null = nothing to ask.
export function assignQuestion(i: { number: string; name: string } & StatusFacts): string | null {
  if (i.status !== "blocked" && i.status !== "rejected" && i.status !== "overdue") return null;
  const text = instrumentStatusText(i);
  return `${i.number} ${i.name} är ${text.charAt(0).toLowerCase()}${text.slice(1)}. Vill du tilldela det ändå?`;
}

// The list's URL → API status filter: no, an empty or an unknown parameter
// is Ej kasserade (`open`), `all` is no filter (""). The export link uses it
// too, so the file has the list's rows.
export function instrumentListStatus(param: string | string[] | null | undefined): string {
  const value = Array.isArray(param) ? param[0] : param;
  if (value === "all") return "";
  const known = value === "attention" || (MEASURING_INSTRUMENT_STATUSES as readonly (string | null | undefined)[]).includes(value);
  return known ? value! : "open";
}

export function applyInstrumentListStatus(params: URLSearchParams): void {
  const status = instrumentListStatus(params.get("status"));
  if (status) params.set("status", status);
  else params.delete("status");
}

// The list page's request with that rule. Applied after listRequest, which
// must see the address as it is: with `open` already filled in it would take
// the list for filtered and never bring the user's saved filter back.
export function instrumentListSource(source: string): string {
  const [path, query] = source.split("?");
  const params = new URLSearchParams(query);
  applyInstrumentListStatus(params);
  return `${path}?${params.toString()}`;
}

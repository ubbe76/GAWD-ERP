// The register of mätinstrument as an import file: an upsert on Nummer. What
// a number register is not (registers.ts): the last calibration and the
// holder are rows of the instrument's history, so the file only ever ADDS
// one — a calibration (with Resultat, approved when that is empty) when
// Senast kalibrerad is later than the latest one, an assignment when
// Innehavare is somebody else than the holder.
//
// The writes and their rules are the quality module's own
// (measuring-instrument-tx.ts), see repository/measuring-instruments.ts.
// Pure.
import {
  CALIBRATION_INTERVAL_MONTHS_MAX,
  DEVIATION_MAX,
  DEVIATION_UNIT_MAX,
  exceedsPermittedDeviation,
  INSTRUMENT_CALIBRATION_RESULT_LABELS,
  MEASURING_INSTRUMENT_NUMBER_MAX,
  MEASURING_INSTRUMENT_STATUS_LABELS,
  plainDecimal,
  roundToDecimals,
  type InstrumentCalibrationResult,
} from "@navet/shared";
import { instrumentStatus, nextDueOf, type LatestCalibration, type LatestCalibrationRow } from "../../quality/service/instrument-status.js";
import { stockholmToday } from "../../system/service/delivery-days.js";
import { normalizeDecimal } from "./csv.js";
import { IMPORT_FIELD_HELP } from "./field-help.js";
import type { ImportExportBlock } from "./import-export.js";
import {
  resolveColumns,
  skippedRow,
  suggestMapping,
  summarize,
  type ImportRowResult,
  type ImportSummary,
} from "./import.service.js";
import { rowNumberOf, type ImportPlanInput } from "./plan-input.js";
import { findByCode, readRegisterCell, type RegisterCell } from "./register-cells.js";

// The columns that are the instrument's own, as the register's form takes
// them (createMeasuringInstrumentSchema).
const TEXT_CELLS = {
  name: { kind: "text", max: 200 },
  type: { kind: "text", max: 100 },
  manufacturer: { kind: "text", max: 100 },
  model: { kind: "text", max: 100 },
  serialNumber: { kind: "text", max: 100 },
  measuringRange: { kind: "text", max: 100 },
  resolution: { kind: "text", max: 100 },
  location: { kind: "text", max: 100 },
  note: { kind: "text", max: 5000 },
} as const satisfies Record<string, RegisterCell>;
type TextField = keyof typeof TEXT_CELLS;
const TEXT_FIELDS = Object.keys(TEXT_CELLS) as TextField[];

const RESULT_CELL = {
  kind: "choice",
  choices: [
    { value: "approved", label: INSTRUMENT_CALIBRATION_RESULT_LABELS.approved, words: ["Godkänt", "OK"] },
    { value: "adjusted", label: INSTRUMENT_CALIBRATION_RESULT_LABELS.adjusted, words: ["Godkänt efter justering", "Justerad", "Justerat"] },
    { value: "rejected", label: INSTRUMENT_CALIBRATION_RESULT_LABELS.rejected, words: ["Underkänt", "Ej godkänd", "Ej godkänt", "Inte godkänd", "Inte godkänt", "Ej OK"] },
  ],
} as const satisfies RegisterCell;

export type MeasuringInstrumentValues = Record<TextField, string | null> & {
  calibrationIntervalMonths: number | null;
  permittedDeviation: number | null;
  deviationUnit: string | null;
};
export type MeasuringInstrumentPatch = Partial<
  { [K in TextField]: string } & { calibrationIntervalMonths: number; permittedDeviation: number; deviationUnit: string }
>;

export interface MeasuringInstrumentRecord extends MeasuringInstrumentValues {
  id: string;
  number: string;
  blockedOn: string | null;
  retiredOn: string | null;
  latest: LatestCalibrationRow | null;
  holder: { employeeId: string; employeeNumber: string } | null;
}

export interface InstrumentHolderCandidate {
  id: string;
  employeeNumber: string;
  name: string;
  /** Neither inactive nor anonymized. */
  available: boolean;
}

export interface MeasuringInstrumentImportDeps {
  measuringInstrumentRecords(): Promise<MeasuringInstrumentRecord[]>;
  instrumentHolderCandidates(): Promise<InstrumentHolderCandidate[]>;
}

// `null` = the row adds none.
interface InstrumentHistoryPlan {
  calibration: LatestCalibrationRow | null;
  holder: { employeeId: string; employeeNumber: string } | null;
}
export interface MeasuringInstrumentCreatePlan extends InstrumentHistoryPlan {
  number: string;
  values: MeasuringInstrumentPatch & { name: string };
}
export interface MeasuringInstrumentUpdatePlan extends InstrumentHistoryPlan {
  id: string;
  number: string;
  patch: MeasuringInstrumentPatch;
}

export interface MeasuringInstrumentImportPlan {
  rows: ImportRowResult[];
  summary: ImportSummary;
  /** The history rows, as the review's "Skapas samtidigt" names them. */
  willCreate: { units: string[]; articleGroups: string[]; calibrations: string[]; assignments: string[] };
  creates: MeasuringInstrumentCreatePlan[];
  updates: MeasuringInstrumentUpdatePlan[];
  hasErrors: boolean;
}

export const calibrationText = (number: string, { calibratedOn, result }: Pick<LatestCalibration, "calibratedOn" | "result">) =>
  `${number} ${calibratedOn}${result === "rejected" ? " (underkänd)" : ""}`;
export const assignmentText = (number: string, to: string, from: string | null) => `${number} till ${to}${from === null ? "" : ` (från ${from})`}`;

// --- the headings -------------------------------------------------------------

// Written as normalizeHeader leaves them: this file is loaded by
// import.service.ts, whose functions do not exist yet at load.
export const MEASURING_INSTRUMENT_HEADER_ALIASES: Record<string, string> = {
  nummer: "number",
  nr: "number",
  id: "number",
  idnr: "number",
  idnummer: "number",
  instrumentnummer: "number",
  instrumentnr: "number",
  instrumentid: "number",
  matinstrumentnummer: "number",
  matinstrumentnr: "number",
  matdonsnummer: "number",
  matdonsnr: "number",
  markning: "number",
  inventarienummer: "number",
  inventarienr: "number",
  benamning: "name",
  namn: "name",
  instrumentnamn: "name",
  beskrivning: "name",
  instrument: "name",
  matinstrument: "name",
  matdon: "name",
  matverktyg: "name",
  typ: "type",
  instrumenttyp: "type",
  kategori: "type",
  tillverkare: "manufacturer",
  fabrikat: "manufacturer",
  marke: "manufacturer",
  modell: "model",
  modellbeteckning: "model",
  modellnummer: "model",
  modellnr: "model",
  typbeteckning: "model",
  serienummer: "serialNumber",
  serienr: "serialNumber",
  sn: "serialNumber",
  tillverkningsnummer: "serialNumber",
  tillverkningsnr: "serialNumber",
  matomrade: "measuringRange",
  omrade: "measuringRange",
  matintervall: "measuringRange",
  upplosning: "resolution",
  skaldelning: "resolution",
  forvaras: "location",
  forvaring: "location",
  forvaringsplats: "location",
  plats: "location",
  placering: "location",
  kalibreringsintervallmanader: "calibrationIntervalMonths",
  kalibreringsintervallman: "calibrationIntervalMonths",
  kalibreringsintervall: "calibrationIntervalMonths",
  kalintervall: "calibrationIntervalMonths",
  kalintervallman: "calibrationIntervalMonths",
  intervall: "calibrationIntervalMonths",
  intervallman: "calibrationIntervalMonths",
  intervallmanader: "calibrationIntervalMonths",
  tillatenavvikelse: "permittedDeviation",
  tillatenavv: "permittedDeviation",
  tillatetfel: "permittedDeviation",
  maxavvikelse: "permittedDeviation",
  maximalavvikelse: "permittedDeviation",
  storstatillatnaavvikelse: "permittedDeviation",
  tolerans: "permittedDeviation",
  acceptansgrans: "permittedDeviation",
  enhetforavvikelse: "deviationUnit",
  enhet: "deviationUnit",
  matenhet: "deviationUnit",
  senastkalibrerad: "lastCalibratedOn",
  senastkalibrerat: "lastCalibratedOn",
  senastekalibrering: "lastCalibratedOn",
  senastekal: "lastCalibratedOn",
  senastkal: "lastCalibratedOn",
  kalibrerad: "lastCalibratedOn",
  kalibreringsdatum: "lastCalibratedOn",
  kaldatum: "lastCalibratedOn",
  resultat: "calibrationResult",
  kalibreringsresultat: "calibrationResult",
  utfall: "calibrationResult",
  avvikelse: "calibrationDeviation",
  avv: "calibrationDeviation",
  uppmattavvikelse: "calibrationDeviation",
  matfel: "calibrationDeviation",
  matavvikelse: "calibrationDeviation",
  nastakalibrering: "nextDueOn",
  nastakalibreringsdatum: "nextDueOn",
  nastakal: "nextDueOn",
  nastakaldatum: "nextDueOn",
  kalibrerassenast: "nextDueOn",
  innehavareanstallningsnummer: "employeeNumber",
  innehavare: "employeeNumber",
  anstallningsnummer: "employeeNumber",
  anstallningsnr: "employeeNumber",
  anstnr: "employeeNumber",
  agare: "employeeNumber",
  ansvarig: "employeeNumber",
  anvandare: "employeeNumber",
  tilldelad: "employeeNumber",
  utlanadtill: "employeeNumber",
  anteckning: "note",
  anteckningar: "note",
  anmarkning: "note",
  kommentar: "note",
  notering: "note",
};
// "Instrument" is the name in one list and the number in another: the name,
// unless the file has a Benämning too. Innehavare goes before an Ansvarig.
const PREFERRED: Record<string, string> = {
  benamning: "name",
  nummer: "number",
  instrumentnummer: "number",
  instrumentnr: "number",
  innehavare: "employeeNumber",
  anstallningsnummer: "employeeNumber",
  // …and the register's own headings before a Tolerans or a bare Enhet.
  tillatenavvikelse: "permittedDeviation",
  enhetforavvikelse: "deviationUnit",
};
const SECONDARY: Record<string, string> = { instrument: "number", matinstrument: "number", beskrivning: "note" };

export function suggestMeasuringInstrumentMapping(headers: string[]): Record<string, string | null> {
  return suggestMapping(headers, MEASURING_INSTRUMENT_HEADER_ALIASES, SECONDARY, PREFERRED);
}

// The headings no other file has (detect.ts): the calibration's, the
// measuring range and an instrument's own number.
const OWN_FIELDS: readonly string[] = ["calibrationIntervalMonths", "lastCalibratedOn", "nextDueOn"];
export const MEASURING_INSTRUMENT_HEADINGS: ReadonlySet<string> = new Set(
  Object.entries(MEASURING_INSTRUMENT_HEADER_ALIASES)
    .filter(([heading, field]) => (OWN_FIELDS.includes(field) && heading.includes("kal")) || /^(instrument|matinstrument|matdon|matomrade)/.test(heading))
    .map(([heading]) => heading)
);

// --- the plan -----------------------------------------------------------------

// "12", "12 mån" or "1 år", as such lists write it; null = no whole number of
// months the register takes.
function parseInterval(raw: string): number | null {
  const match = /^(\d{1,3})(?:[.,]0+)?\s*(mån(?:ader|ad)?|år)?\.?$/i.exec(raw);
  if (!match) return null;
  const months = Number(match[1]) * (match[2]?.toLowerCase() === "år" ? 12 : 1);
  return months >= 1 && months <= CALIBRATION_INTERVAL_MONTHS_MAX ? months : null;
}

// "0,03", "±0,03 mm" or "-0,02 mm", as such lists write it: the number and
// the unit after it, if any. null = anything else ("1/100 mm").
function parseDeviation(raw: string): { value: number; unit: string | null } | null {
  const match = /^(±|\+\s*\/?\s*[-−–]|[-+−–])?\s*(\d[\d.,\s]*?)\s*([\p{L}%‰°][\p{L}%‰°/²³]*)?$/u.exec(raw);
  const size = match ? normalizeDecimal(match[2]!) : null;
  if (size === null) return null;
  return { value: /^[-−–]$/.test(match![1] ?? "") ? -size : size, unit: match![3] ?? null };
}

// "µm" is written with two different characters.
const sameUnit = (a: string, b: string) => a.normalize("NFKC").toLowerCase() === b.normalize("NFKC").toLowerCase();

const amount = (value: number, unit: string | null) => `${plainDecimal(value).replace(".", ",")}${unit ? ` ${unit}` : ""}`;

// Who a cell names: the employee number, the name when only one has it, or
// both as the register's own list writes them.
function holderEntries(candidates: readonly InstrumentHolderCandidate[]) {
  return candidates.flatMap((employee) => [
    { code: employee.employeeNumber, alias: employee.name, employee },
    { code: `${employee.employeeNumber} ${employee.name}`, employee },
  ]);
}

export async function planMeasuringInstrumentImport(
  input: ImportPlanInput,
  deps: MeasuringInstrumentImportDeps,
  today: string = stockholmToday()
): Promise<MeasuringInstrumentImportPlan> {
  const help = IMPORT_FIELD_HELP.measuringInstruments;
  const labelOf = (field: string) => help.find((h) => h.field === field)!.header;
  const columns = resolveColumns(input.mapping, help.map((h) => h.field), ["number"]);

  const existing = (await deps.measuringInstrumentRecords()).map((record) => ({ code: record.number, record }));
  const byNumber = new Map(existing.map((entry) => [entry.code, entry]));
  const holders = columns.includes("employeeNumber") ? holderEntries(await deps.instrumentHolderCandidates()) : [];

  const rows: ImportRowResult[] = [];
  const creates: MeasuringInstrumentCreatePlan[] = [];
  const updates: MeasuringInstrumentUpdatePlan[] = [];
  const willCreate = { units: [] as string[], articleGroups: [] as string[], calibrations: [] as string[], assignments: [] as string[] };
  const seen = new Map<string, number>();

  input.rows.forEach((cells, index) => {
    const rowNumber = rowNumberOf(input, index);
    const record: Record<string, string> = {};
    columns.forEach((field, i) => {
      if (field) record[field] = (cells[i] ?? "").trim();
    });
    const errors: string[] = [];
    const warnings: string[] = [];
    const refuse = (action: "create" | "update", error: string) =>
      rows.push({ rowNumber, action, errors: [...errors, error], warnings, values: record });

    const number = record["number"] ?? "";
    if (number === "") return refuse("create", "Nummer saknas");
    if (number.length > MEASURING_INSTRUMENT_NUMBER_MAX) {
      return refuse("create", `Fältet 'Nummer' är för långt (max ${MEASURING_INSTRUMENT_NUMBER_MAX} tecken)`);
    }
    const match = byNumber.get(number) ?? findByCode(existing, number);
    if (match === "ambiguous") return refuse("update", `Nummer ${number} är inte entydigt — skriv det exakt som i registret`);
    const found = match?.record ?? null;
    const action = found ? "update" : "create";
    const key = found ? found.id : `new:${number.toLowerCase()}`;
    const first = seen.get(key);
    if (first !== undefined) return refuse(action, `Nummer ${number} står redan på rad ${first} i filen`);
    seen.set(key, rowNumber);
    if (found && input.skipExisting) {
      rows.push(skippedRow(rowNumber, `Mätinstrumentet ${number} finns redan i registret`, record));
      return;
    }

    const patch: MeasuringInstrumentPatch = {};
    for (const field of TEXT_FIELDS) {
      const raw = record[field] ?? "";
      if (raw === "") continue;
      const reading = readRegisterCell(TEXT_CELLS[field], raw, labelOf(field), {});
      if ("error" in reading) errors.push(reading.error);
      else patch[field] = reading.value as string;
    }
    if (!found && !record["name"]) errors.push("Benämning saknas — det krävs för ett nytt mätinstrument");
    if (record["calibrationIntervalMonths"]) {
      const months = parseInterval(record["calibrationIntervalMonths"]);
      if (months === null) {
        errors.push(
          `Ogiltigt värde '${record["calibrationIntervalMonths"]}' i '${labelOf("calibrationIntervalMonths")}' — ange hela månader, 1–${CALIBRATION_INTERVAL_MONTHS_MAX}`
        );
      } else patch.calibrationIntervalMonths = months;
    }
    // --- Tillåten avvikelse, Enhet för avvikelse and Avvikelse ---
    // A unit after the number is the instrument's when the file has no other;
    // one unit for both, so a cell in another one is refused, never converted.
    if (record["deviationUnit"]) {
      const reading = readRegisterCell({ kind: "text", max: DEVIATION_UNIT_MAX }, record["deviationUnit"], labelOf("deviationUnit"), {});
      if ("error" in reading) errors.push(reading.error);
      else patch.deviationUnit = reading.value as string;
    }
    const readDeviation = (field: "permittedDeviation" | "calibrationDeviation"): number | null => {
      const raw = record[field] ?? "";
      if (raw === "") return null;
      const invalid = (hint: string) => {
        errors.push(`Ogiltigt värde '${raw}' i '${labelOf(field)}' — ${hint}`);
        return null;
      };
      const parsed = parseDeviation(raw);
      if (parsed === null) return invalid("ange ett tal, till exempel 0,03");
      const value = roundToDecimals(parsed.value, 6);
      if (field === "permittedDeviation" && value <= 0) return invalid("ange ett tal större än 0");
      if (Math.abs(value) > DEVIATION_MAX) return invalid(`ange högst ${amount(DEVIATION_MAX, null)}`);
      if (parsed.unit !== null) {
        const unit = patch.deviationUnit ?? found?.deviationUnit ?? null;
        if (unit === null) {
          if (parsed.unit.length > DEVIATION_UNIT_MAX) return invalid("ange ett tal, till exempel 0,03");
          patch.deviationUnit = parsed.unit;
        } else if (!sameUnit(unit, parsed.unit)) return invalid(`ange den i ${unit}, som är mätinstrumentets enhet för avvikelse`);
      }
      return value;
    };
    const permitted = readDeviation("permittedDeviation");
    if (permitted !== null) patch.permittedDeviation = permitted;
    const deviation = readDeviation("calibrationDeviation");
    const deviationUnit = patch.deviationUnit ?? found?.deviationUnit ?? null;
    if (permitted !== null && deviationUnit === null) {
      warnings.push(`${labelOf("permittedDeviation")} ${amount(permitted, null)} saknar enhet — skriv den i ${labelOf("deviationUnit")}`);
    }

    const day = (field: "lastCalibratedOn" | "nextDueOn"): string | null => {
      const raw = record[field] ?? "";
      if (raw === "") return null;
      const reading = readRegisterCell({ kind: "day" }, raw, labelOf(field), {});
      if ("value" in reading) return reading.value as string;
      errors.push(reading.error);
      return null;
    };
    const calibratedOn = day("lastCalibratedOn");
    const dueOn = day("nextDueOn");
    let givenResult: InstrumentCalibrationResult | null = null;
    if (record["calibrationResult"]) {
      const reading = readRegisterCell(RESULT_CELL, record["calibrationResult"], labelOf("calibrationResult"), {});
      if ("error" in reading) errors.push(reading.error);
      else givenResult = reading.value as InstrumentCalibrationResult;
    }

    // --- Senast kalibrerad, Resultat, Avvikelse and Nästa kalibrering ---
    const interval = patch.calibrationIntervalMonths ?? found?.calibrationIntervalMonths ?? null;
    const latest = found?.latest ?? null;
    const currentDue = nextDueOf(latest, found?.calibrationIntervalMonths ?? null);
    let calibration: InstrumentHistoryPlan["calibration"] = null;
    if (calibratedOn !== null && calibratedOn > today) {
      errors.push(`Senast kalibrerad ${calibratedOn} är efter dagens datum`);
    } else if (calibratedOn !== null && (latest === null || calibratedOn > latest.calibratedOn)) {
      // An empty Resultat is Godkänd — but not when the file itself says that
      // the instrument was off by more than it may be.
      const allowed = patch.permittedDeviation ?? found?.permittedDeviation ?? null;
      const exceeded = exceedsPermittedDeviation(deviation, allowed);
      const result = givenResult ?? (exceeded ? "rejected" : "approved");
      if (exceeded && result !== "adjusted" && givenResult !== "rejected") {
        warnings.push(
          `Avvikelse ${amount(deviation!, deviationUnit)} är mer än tillåtna ±${amount(allowed!, deviationUnit)} — kalibreringen registreras ${
            result === "rejected" ? "som underkänd eftersom Resultat är tomt" : "ändå som godkänd"
          }`
        );
      }
      const byInterval = nextDueOf({ result, calibratedOn, nextDueOn: null }, interval);
      // An exported row where only Senast kalibrerad was filled in still
      // carries the date the previous calibration gave.
      const left = dueOn !== null && dueOn === currentDue && byInterval !== null;
      if (result === "rejected") {
        if (dueOn !== null) warnings.push(`Nästa kalibrering ${dueOn} läses inte in — en underkänd kalibrering ger ingen nästa dag`);
      } else if (dueOn !== null && !left && dueOn <= calibratedOn) {
        errors.push(`Nästa kalibrering ${dueOn} måste vara efter Senast kalibrerad ${calibratedOn}`);
      } else if (left && dueOn !== byInterval) {
        warnings.push(`Nästa kalibrering ${dueOn} hör till den förra kalibreringen — den nya blir ${byInterval} efter intervallet`);
      }
      // An exported row keeps the previous Resultat when only the date is
      // changed, so both ways are said.
      if (latest?.result === "rejected") {
        warnings.push(
          `Den senaste kalibreringen, ${latest.calibratedOn}, är underkänd — den nya registreras ${result === "rejected" ? "också som underkänd" : "som godkänd"}`
        );
      }
      calibration = { result, calibratedOn, deviation, nextDueOn: result === "rejected" || left || dueOn === byInterval ? null : dueOn };
    } else {
      if (calibratedOn !== null && calibratedOn < latest!.calibratedOn) {
        warnings.push(`Senast kalibrerad ${calibratedOn} är äldre än den senaste kalibreringen, ${latest!.calibratedOn} — ingen kalibrering läggs till`);
      }
      if (dueOn !== null && latest === null) {
        warnings.push("Nästa kalibrering sparas inte utan ett datum i Senast kalibrerad");
      } else if (dueOn !== null && dueOn !== currentDue && dueOn !== nextDueOf(latest, interval)) {
        warnings.push(
          `Nästa kalibrering ${dueOn} läses inte in utan ett nyare datum i Senast kalibrerad — ändra den på mätinstrumentets kalibrering`
        );
      }
      if (deviation !== null && latest === null) {
        warnings.push("Avvikelse sparas inte utan ett datum i Senast kalibrerad");
      } else if (deviation !== null && (calibratedOn === null || calibratedOn === latest!.calibratedOn) && deviation !== latest!.deviation) {
        warnings.push(
          `Avvikelse ${amount(deviation, deviationUnit)} läses inte in utan ett nyare datum i Senast kalibrerad — ändra den på mätinstrumentets kalibrering`
        );
      }
      if (givenResult !== null && latest === null) {
        warnings.push("Resultat sparas inte utan ett datum i Senast kalibrerad");
      } else if (givenResult !== null && (calibratedOn === null || calibratedOn === latest!.calibratedOn) && givenResult !== latest!.result) {
        warnings.push(
          `Resultat ${INSTRUMENT_CALIBRATION_RESULT_LABELS[givenResult]} läses inte in utan ett nyare datum i Senast kalibrerad — ändra det på mätinstrumentets kalibrering`
        );
      }
    }

    // --- Innehavare ---
    let holder: InstrumentHistoryPlan["holder"] = null;
    const holderCell = record["employeeNumber"] ?? "";
    if (holderCell !== "") {
      const entry = findByCode(holders, holderCell);
      if (entry === null) errors.push(`Den anställda ${holderCell} finns inte — ange anställningsnumret på en som finns`);
      else if (entry === "ambiguous") errors.push(`Flera anställda heter ${holderCell} — ange anställningsnumret`);
      else if (entry.employee.id !== found?.holder?.employeeId) {
        const { id, employeeNumber, available } = entry.employee;
        if (available) holder = { employeeId: id, employeeNumber };
        else errors.push(`Den anställda ${employeeNumber} är inaktiv och kan inte få ett mätinstrument`);
      }
    }
    if (found && found.retiredOn !== null && (calibration || holder)) {
      errors.push(`Mätinstrumentet ${number} är kasserat och kan varken kalibreras eller tilldelas — ta det i bruk igen först`);
    }
    // The register's page asks before it hands out such an instrument.
    if (found && holder) {
      const state = {
        retiredOn: null,
        blockedOn: found.blockedOn,
        calibrationIntervalMonths: interval,
        latest: calibration ?? latest,
      };
      const status = instrumentStatus(state, today, today);
      if (status === "blocked" || status === "rejected" || status === "overdue") {
        warnings.push(`Mätinstrumentet har status ${MEASURING_INSTRUMENT_STATUS_LABELS[status]} och tilldelas ändå ${holder.employeeNumber}`);
      }
    }

    rows.push({ rowNumber, action, errors, warnings, values: record });
    if (errors.length > 0) return;
    if (calibration) willCreate.calibrations.push(calibrationText(found?.number ?? number, calibration));
    if (holder) willCreate.assignments.push(assignmentText(found?.number ?? number, holder.employeeNumber, found?.holder?.employeeNumber ?? null));
    if (found) updates.push({ id: found.id, number: found.number, patch, calibration, holder });
    else creates.push({ number, values: { ...patch, name: patch.name! }, calibration, holder });
  });

  return {
    rows,
    summary: summarize(rows),
    willCreate,
    creates,
    updates,
    hasErrors: rows.some((row) => row.errors.length > 0),
  };
}

// --- the export: the same columns, written back -------------------------------

// Nästa kalibrering is the derived one, as the register shows it; read back
// beside the same Senast kalibrerad it changes nothing. Resultat goes with the
// day: without it a rejected instrument would come back as approved. So does
// Avvikelse, in the instrument's own unit beside it.
export function measuringInstrumentExportBlocks(records: readonly MeasuringInstrumentRecord[], activeOnly: boolean): ImportExportBlock[] {
  return records
    .filter((record) => !activeOnly || record.retiredOn === null)
    .map((record) => [
      {
        number: record.number,
        ...Object.fromEntries(TEXT_FIELDS.map((field) => [field, record[field]])),
        calibrationIntervalMonths: record.calibrationIntervalMonths,
        permittedDeviation: record.permittedDeviation,
        deviationUnit: record.deviationUnit,
        lastCalibratedOn: record.latest?.calibratedOn ?? null,
        calibrationResult: record.latest ? INSTRUMENT_CALIBRATION_RESULT_LABELS[record.latest.result] : null,
        calibrationDeviation: record.latest?.deviation ?? null,
        nextDueOn: nextDueOf(record.latest, record.calibrationIntervalMonths),
        employeeNumber: record.holder?.employeeNumber ?? null,
      },
    ]);
}

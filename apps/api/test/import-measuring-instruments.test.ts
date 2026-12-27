import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { asc, eq, sql } from "drizzle-orm";
import {
  auditLog,
  db,
  employees,
  importLog,
  instrumentAssignments,
  instrumentCalibrations,
  measuringInstruments,
  numberSeries,
  users,
} from "@navet/db";
import { importCommitSchema, type ImportCommitInput } from "@navet/shared";
import { createImportRepository } from "../src/modules/import/repository/import.repository.js";
import { createImportRunners } from "../src/modules/import/repository/import-run.js";
import { createImportService, normalizeHeader, type ImportRowResult } from "../src/modules/import/service/import.service.js";
import { detectImportEntity } from "../src/modules/import/service/detect.js";
import {
  MEASURING_INSTRUMENT_HEADER_ALIASES,
  measuringInstrumentExportBlocks,
  planMeasuringInstrumentImport,
  suggestMeasuringInstrumentMapping,
  type InstrumentHolderCandidate,
  type MeasuringInstrumentRecord,
} from "../src/modules/import/service/measuring-instruments.js";
import { addDays, stockholmToday } from "../src/modules/system/service/delivery-days.js";
import { parsed } from "./helpers/parsed.js";
import { waitForLockWaiter } from "./helpers/year-end.js";

// Mätinstrument as an import file: what a row does to the instrument, its
// calibrations and its holder — planned without a database, then written.

const TODAY = "2026-12-26";

function file(fields: string[], rows: string[][], extra: Partial<ImportCommitInput> = {}): ImportCommitInput {
  return parsed(importCommitSchema, { mapping: Object.fromEntries(fields.map((field) => [field, field])), rows, ...extra });
}

const record = (number: string, more: Partial<MeasuringInstrumentRecord> = {}): MeasuringInstrumentRecord => ({
  id: `id-${number}`,
  number,
  name: `Instrument ${number}`,
  type: null,
  manufacturer: null,
  model: null,
  serialNumber: null,
  measuringRange: null,
  resolution: null,
  location: null,
  note: null,
  calibrationIntervalMonths: 12,
  permittedDeviation: null,
  deviationUnit: null,
  blockedOn: null,
  retiredOn: null,
  latest: null,
  holder: null,
  ...more,
});
const approved = (calibratedOn: string, nextDueOn: string | null = null) => ({ result: "approved" as const, calibratedOn, nextDueOn, deviation: null });
const KIM: InstrumentHolderCandidate = { id: "kim", employeeNumber: "101", name: "Kim Exempel", available: true };
const ALEX: InstrumentHolderCandidate = { id: "alex", employeeNumber: "102", name: "Alex Prov", available: true };
const GONE: InstrumentHolderCandidate = { id: "gone", employeeNumber: "103", name: "Sam Test", available: false };

const plan = (input: ImportCommitInput, existing: MeasuringInstrumentRecord[] = [], people = [KIM, ALEX, GONE]) =>
  planMeasuringInstrumentImport(
    input,
    { measuringInstrumentRecords: async () => existing, instrumentHolderCandidates: async () => people },
    TODAY
  );
const messages = (rows: ImportRowResult[]) => rows.map((row) => [row.errors, row.warnings]);

describe("the row's instrument", () => {
  it("a new one needs a number and a benämning, a known one only its number", async () => {
    const result = await plan(
      file(["number", "name", "type"], [["MI-9", "Skjutmått", "Mått"], ["mi-1", "", "Mått"], ["MI-8", "", ""], ["", "Utan nummer", ""], ["x".repeat(31), "Lång", ""]]),
      [record("MI-1")]
    );
    expect(result.rows.map((row) => [row.action, row.errors])).toEqual([
      ["create", []],
      ["update", []],
      ["create", ["Benämning saknas — det krävs för ett nytt mätinstrument"]],
      ["create", ["Nummer saknas"]],
      ["create", ["Fältet 'Nummer' är för långt (max 30 tecken)"]],
    ]);
    expect(result.creates).toEqual([{ number: "MI-9", values: { name: "Skjutmått", type: "Mått" }, calibration: null, holder: null }]);
    // An empty cell is left alone.
    expect(result.updates).toEqual([{ id: "id-MI-1", number: "MI-1", patch: { type: "Mått" }, calibration: null, holder: null }]);
  });

  it("the same number twice, or one that fits two instruments, is refused", async () => {
    const result = await plan(file(["number", "name"], [["A1", "x"], ["a1", "y"], ["B1", "x"], ["b1", "y"]]), [record("B1"), record("b1")]);
    expect(result.rows.map((row) => row.errors)).toEqual([[], ["Nummer a1 står redan på rad 2 i filen"], [], []]);
    const other = await plan(file(["number"], [["bB1"]]), [record("BB1"), record("bb1")]);
    expect(other.rows[0]!.errors).toEqual(["Nummer bB1 är inte entydigt — skriv det exakt som i registret"]);
  });

  it("Hoppa över rader som redan finns", async () => {
    const result = await plan(file(["number", "name"], [["MI-1", "Nytt namn"], ["MI-2", "Ny"]], { skipExisting: true }), [record("MI-1")]);
    expect(result.rows.map((row) => [row.action, row.skipReason])).toEqual([["skip", "Mätinstrumentet MI-1 finns redan i registret"], ["create", undefined]]);
    expect(result.updates).toEqual([]);
  });

  it("reads the interval as such lists write it", async () => {
    const cells = ["12", "12 mån", "24 månader", "1 år", "2 År", "12.0", "0", "121", "11 år", "varje år", "1,5"];
    const result = await plan(file(["number", "name", "calibrationIntervalMonths"], cells.map((cell, i) => [`N${i}`, "x", cell])));
    expect(result.creates.map((create) => create.values.calibrationIntervalMonths)).toEqual([12, 12, 24, 12, 24, 12]);
    expect(result.rows.slice(6).map((row) => row.errors)).toEqual(
      ["0", "121", "11 år", "varje år", "1,5"].map((cell) => [
        `Ogiltigt värde '${cell}' i 'Kalibreringsintervall (månader)' — ange hela månader, 1–120`,
      ])
    );
  });
});

describe("Senast kalibrerad and Nästa kalibrering", () => {
  const calibrated = (number: string, more: Partial<MeasuringInstrumentRecord> = {}) => record(number, { latest: approved("2026-03-10"), ...more });
  const dates = (rows: [string, string, string][]) => file(["number", "name", "lastCalibratedOn", "nextDueOn"], rows.map(([number, last, next]) => [number, "x", last, next]));

  it("only a later date becomes a calibration", async () => {
    const result = await plan(dates([["A", "2026-03-09", ""], ["B", "2026-03-10", "2027-03-10"], ["C", "2026-03-11", ""], ["D", "2026-12-26", ""], ["E", "2026-12-27", ""]]), [
      calibrated("A"), calibrated("B"), calibrated("C"),
    ]);
    expect(messages(result.rows)).toEqual([
      [[], ["Senast kalibrerad 2026-03-09 är äldre än den senaste kalibreringen, 2026-03-10 — ingen kalibrering läggs till"]],
      [[], []],
      [[], []],
      [[], []],
      [["Senast kalibrerad 2026-12-27 är efter dagens datum"], []],
    ]);
    expect(result.updates.map((update) => update.calibration)).toEqual([null, null, { result: "approved", calibratedOn: "2026-03-11", nextDueOn: null, deviation: null }]);
    expect(result.creates.map((create) => create.calibration)).toEqual([{ result: "approved", calibratedOn: "2026-12-26", nextDueOn: null, deviation: null }]);
    // The review's Skapas samtidigt.
    expect(result.willCreate.calibrations).toEqual(["C 2026-03-11", "D 2026-12-26"]);
  });

  it("Nästa kalibrering is kept only when the interval does not say the same", async () => {
    const result = await plan(
      file(
        ["number", "name", "calibrationIntervalMonths", "lastCalibratedOn", "nextDueOn"],
        [
          ["A", "x", "12", "2026-01-31", "2027-01-31"],
          ["B", "x", "12", "2026-01-31", "2026-07-01"],
          ["C", "x", "", "2026-01-31", "2028-01-31"],
          ["D", "x", "12", "2026-01-31", "2026-01-31"],
          ["E", "x", "12", "", "2027-01-31"],
        ]
      )
    );
    expect(result.creates.map((create) => create.calibration)).toEqual([
      { result: "approved", calibratedOn: "2026-01-31", nextDueOn: null, deviation: null },
      { result: "approved", calibratedOn: "2026-01-31", nextDueOn: "2026-07-01", deviation: null },
      { result: "approved", calibratedOn: "2026-01-31", nextDueOn: "2028-01-31", deviation: null },
      null,
    ]);
    expect(messages(result.rows.slice(3))).toEqual([
      [["Nästa kalibrering 2026-01-31 måste vara efter Senast kalibrerad 2026-01-31"], []],
      [[], ["Nästa kalibrering sparas inte utan ett datum i Senast kalibrerad"]],
    ]);
  });

  // The usual edit: the register exported, the new date typed in, and Nästa
  // kalibrering left as it was.
  it("the previous calibration's Nästa kalibrering does not follow the new one", async () => {
    const result = await plan(dates([["A", "2026-12-01", "2027-03-10"], ["B", "2026-12-01", "2026-05-01"], ["C", "2026-12-01", "2026-05-01"]]), [
      calibrated("A"),
      calibrated("B", { latest: approved("2026-03-10", "2026-05-01") }),
      // Without an interval the date is all there is.
      calibrated("C", { calibrationIntervalMonths: null, latest: approved("2026-03-10", "2026-05-01") }),
    ]);
    expect(result.updates.map((update) => update.calibration)).toEqual([
      { result: "approved", calibratedOn: "2026-12-01", nextDueOn: null, deviation: null },
      { result: "approved", calibratedOn: "2026-12-01", nextDueOn: null, deviation: null },
    ]);
    expect(messages(result.rows)).toEqual([
      [[], ["Nästa kalibrering 2027-03-10 hör till den förra kalibreringen — den nya blir 2027-12-01 efter intervallet"]],
      [[], ["Nästa kalibrering 2026-05-01 hör till den förra kalibreringen — den nya blir 2027-12-01 efter intervallet"]],
      [["Nästa kalibrering 2026-05-01 måste vara efter Senast kalibrerad 2026-12-01"], []],
    ]);
  });

  it("says when a Nästa kalibrering is not read, and is quiet when it is what the register shows", async () => {
    const result = await plan(
      file(
        ["number", "calibrationIntervalMonths", "nextDueOn"],
        [["A", "", "2027-03-10"], ["B", "6", "2027-03-10"], ["C", "6", "2026-09-10"], ["D", "", "2027-06-01"]]
      ),
      [calibrated("A"), calibrated("B"), calibrated("C"), calibrated("D")]
    );
    expect(result.rows.map((row) => row.warnings.length)).toEqual([0, 0, 0, 1]);
    expect(result.rows[3]!.warnings[0]).toContain("Nästa kalibrering 2027-06-01 läses inte in utan ett nyare datum");
    expect(result.updates.every((update) => update.calibration === null)).toBe(true);
  });

  it("reads Resultat, and an empty one is Godkänd", async () => {
    const words = ["", "Godkänd", "godkänt", "Godkänd efter justering", "justerad", "UNDERKÄND", "Ej godkänd", "kanske"];
    const result = await plan(file(["number", "name", "lastCalibratedOn", "calibrationResult"], words.map((word, i) => [`N${i}`, "x", "2026-12-01", word])));
    expect(result.creates.map((create) => create.calibration?.result)).toEqual([
      "approved", "approved", "approved", "adjusted", "adjusted", "rejected", "rejected",
    ]);
    expect(result.rows[7]!.errors).toEqual(["Ogiltigt värde 'kanske' i 'Resultat' — ange Godkänd eller Godkänd efter justering eller Underkänd"]);
    // The review's Skapas samtidigt says which ones are rejected.
    expect(result.willCreate.calibrations.slice(4, 6)).toEqual(["N4 2026-12-01", "N5 2026-12-01 (underkänd)"]);
  });

  it("a rejected calibration gives no Nästa kalibrering", async () => {
    const result = await plan(
      file(["number", "calibrationResult", "lastCalibratedOn", "nextDueOn"], [["A", "Underkänd", "2026-12-01", "2027-06-01"], ["B", "Underkänd", "2026-12-01", "2026-01-01"], ["C", "Underkänd", "2026-12-01", ""]]),
      [calibrated("A"), calibrated("B"), calibrated("C")]
    );
    expect(messages(result.rows)).toEqual([
      [[], ["Nästa kalibrering 2027-06-01 läses inte in — en underkänd kalibrering ger ingen nästa dag"]],
      [[], ["Nästa kalibrering 2026-01-01 läses inte in — en underkänd kalibrering ger ingen nästa dag"]],
      [[], []],
    ]);
    expect(result.updates.map((update) => update.calibration)).toEqual(Array(3).fill({ result: "rejected", calibratedOn: "2026-12-01", nextDueOn: null, deviation: null }));
  });

  it("says when a Resultat is not read, and is quiet when it is what the register shows", async () => {
    const result = await plan(
      file(["number", "lastCalibratedOn", "calibrationResult"], [["A", "2026-03-10", "Godkänd"], ["B", "2026-03-10", "Underkänd"], ["C", "", "Underkänd"], ["D", "", "Godkänd"], ["E", "", "Godkänd"]]),
      [calibrated("A"), calibrated("B"), calibrated("C"), calibrated("D"), record("E")]
    );
    const unread = "Resultat Underkänd läses inte in utan ett nyare datum i Senast kalibrerad — ändra det på mätinstrumentets kalibrering";
    expect(result.rows.map((row) => row.warnings)).toEqual([[], [unread], [unread], [], ["Resultat sparas inte utan ett datum i Senast kalibrerad"]]);
    expect(result.updates.every((update) => update.calibration === null)).toBe(true);
  });

  it("says what a rejected instrument becomes", async () => {
    const rejected = (number: string) => record(number, { latest: { ...approved("2026-11-01"), result: "rejected" } });
    const result = await plan(
      file(["number", "lastCalibratedOn", "calibrationResult"], [["A", "2026-12-01", ""], ["B", "2026-12-01", "Underkänd"]]),
      [rejected("A"), rejected("B")]
    );
    expect(result.rows.map((row) => row.warnings)).toEqual([
      ["Den senaste kalibreringen, 2026-11-01, är underkänd — den nya registreras som godkänd"],
      // The exported row's Resultat, left as it was.
      ["Den senaste kalibreringen, 2026-11-01, är underkänd — den nya registreras också som underkänd"],
    ]);
  });
});

describe("Tillåten avvikelse, Enhet för avvikelse and Avvikelse", () => {
  const caliper = (number: string, more: Partial<MeasuringInstrumentRecord> = {}) => record(number, { permittedDeviation: 0.03, deviationUnit: "mm", ...more });

  it("reads the number with ± and a unit, as such lists write it", async () => {
    const cells = ["0,03", "±0,03 mm", "+/- 0,03mm", "+-5 µm", "2 %", "0.5°", "0", "-0,1", "1/100 mm", "ca 0,03", "0,03 mm (vid 20 °C)", "1000000"];
    const result = await plan(file(["number", "name", "permittedDeviation"], cells.map((cell, i) => [`N${i}`, "x", cell])));
    expect(result.creates.map(({ values }) => [values.permittedDeviation, values.deviationUnit])).toEqual([
      [0.03, undefined], [0.03, "mm"], [0.03, "mm"], [5, "µm"], [2, "%"], [0.5, "°"],
    ]);
    expect(result.rows[0]!.warnings).toEqual(["Tillåten avvikelse (±) 0,03 saknar enhet — skriv den i Enhet för avvikelse"]);
    const number = "ange ett tal, till exempel 0,03";
    expect(result.rows.slice(6).map((row) => row.errors)).toEqual(
      [
        ["0", "ange ett tal större än 0"],
        ["-0,1", "ange ett tal större än 0"],
        ["1/100 mm", number],
        ["ca 0,03", number],
        ["0,03 mm (vid 20 °C)", number],
        ["1000000", "ange högst 999999,999999"],
      ].map(([cell, hint]) => [`Ogiltigt värde '${cell}' i 'Tillåten avvikelse (±)' — ${hint}`])
    );
  });

  // One unit for the instrument: another one is never read as if it were it.
  it("refuses a cell in another unit than the instrument's", async () => {
    const result = await plan(
      file(["number", "name", "permittedDeviation", "deviationUnit", "lastCalibratedOn", "calibrationDeviation"], [
        ["A", "x", "30 µm", "mm", "", ""],
        ["B", "", "30 µm", "", "", ""],
        ["C", "x", "0,03 mm", "", "2026-12-01", "20 µm"],
        // The two ways to write µ are the same unit.
        ["D", "x", "30 \u00b5m", "\u03bcm", "2026-12-01", "-20 µm"],
      ]),
      [caliper("B")]
    );
    const other = (cell: string, column: string) => [`Ogiltigt värde '${cell}' i '${column}' — ange den i mm, som är mätinstrumentets enhet för avvikelse`];
    expect(result.rows.map((row) => row.errors)).toEqual([other("30 µm", "Tillåten avvikelse (±)"), other("30 µm", "Tillåten avvikelse (±)"), other("20 µm", "Avvikelse"), []]);
    expect(result.creates).toMatchObject([{ number: "D", values: { permittedDeviation: 30, deviationUnit: "\u03bcm" }, calibration: { deviation: -20, result: "approved" } }]);
  });

  it("an empty Resultat is Underkänd when the deviation is more than allowed; a written one stands", async () => {
    const result = await plan(
      file(["number", "lastCalibratedOn", "calibrationDeviation", "calibrationResult"], [
        ["A", "2026-12-01", "0,03", ""],
        ["B", "2026-12-01", "-0,05", ""],
        ["C", "2026-12-01", "0,05", "Godkänd"],
        ["D", "2026-12-01", "0,05", "Underkänd"],
        ["E", "2026-12-01", "0,05", "Godkänd efter justering"],
        ["F", "2026-12-01", "0,05", ""],
      ]),
      [caliper("A"), caliper("B"), caliper("C"), caliper("D"), caliper("E"), record("F")]
    );
    expect(result.updates.map(({ calibration }) => [calibration?.deviation, calibration?.result])).toEqual([
      [0.03, "approved"], [-0.05, "rejected"], [0.05, "approved"], [0.05, "rejected"], [0.05, "adjusted"], [0.05, "approved"],
    ]);
    expect(result.rows.map((row) => row.warnings)).toEqual([
      [],
      ["Avvikelse -0,05 mm är mer än tillåtna ±0,03 mm — kalibreringen registreras som underkänd eftersom Resultat är tomt"],
      ["Avvikelse 0,05 mm är mer än tillåtna ±0,03 mm — kalibreringen registreras ändå som godkänd"],
      [],
      [],
      [],
    ]);
  });

  it("says when an Avvikelse is not read, and is quiet when it is what the register shows", async () => {
    const measured = (number: string) => caliper(number, { latest: { ...approved("2026-03-10"), deviation: 0.01 } });
    const result = await plan(
      file(["number", "lastCalibratedOn", "calibrationDeviation"], [["A", "2026-03-10", "0,01"], ["B", "2026-03-10", "0,02"], ["C", "", "0,02 mm"], ["D", "", "0,02"]]),
      [measured("A"), measured("B"), measured("C"), caliper("D")]
    );
    const unread = "Avvikelse 0,02 mm läses inte in utan ett nyare datum i Senast kalibrerad — ändra den på mätinstrumentets kalibrering";
    expect(result.rows.map((row) => row.warnings)).toEqual([[], [unread], [unread], ["Avvikelse sparas inte utan ett datum i Senast kalibrerad"]]);
    expect(result.updates.every((update) => update.calibration === null)).toBe(true);
  });
});

describe("the export", () => {
  // Exported here and read back in the same register, or in a new one.
  const roundTrip = async (exported: MeasuringInstrumentRecord, target: MeasuringInstrumentRecord[]) => {
    const [row] = measuringInstrumentExportBlocks([exported], false)[0]!;
    const fields = Object.keys(row!);
    return { row: row!, result: await plan(file(fields, [fields.map((field) => String(row![field] ?? ""))]), target) };
  };

  it("a rejected calibration comes back as rejected, also without an interval", async () => {
    for (const calibrationIntervalMonths of [12, null]) {
      const rejected = record("MI-4", {
        calibrationIntervalMonths,
        latest: { result: "rejected", calibratedOn: "2026-12-21", nextDueOn: "2027-12-21", deviation: null },
        holder: { employeeId: "kim", employeeNumber: "101" },
      });
      const back = await roundTrip(rejected, [rejected]);
      expect(back.row).toMatchObject({ number: "MI-4", lastCalibratedOn: "2026-12-21", calibrationResult: "Underkänd", nextDueOn: null });
      expect(messages(back.result.rows)).toEqual([[[], []]]);
      expect(back.result.updates).toMatchObject([{ calibration: null, holder: null }]);
      const fresh = await roundTrip(rejected, []);
      expect(messages(fresh.result.rows)).toEqual([[[], []]]);
      expect(fresh.result.creates).toMatchObject([{ number: "MI-4", calibration: { result: "rejected", calibratedOn: "2026-12-21", nextDueOn: null } }]);
    }
  });

  it("carries the deviations, a negative one too", async () => {
    const measured = record("MI-6", { permittedDeviation: 2, deviationUnit: "%", latest: { result: "adjusted", calibratedOn: "2026-12-01", nextDueOn: null, deviation: -3.25 } });
    const back = await roundTrip(measured, [measured]);
    expect(back.row).toMatchObject({ permittedDeviation: 2, deviationUnit: "%", calibrationDeviation: -3.25 });
    expect(messages(back.result.rows)).toEqual([[[], []]]);
    const fresh = await roundTrip(measured, []);
    expect(messages(fresh.result.rows)).toEqual([[[], []]]);
    expect(fresh.result.creates).toMatchObject([{ values: { permittedDeviation: 2, deviationUnit: "%" }, calibration: { result: "adjusted", deviation: -3.25 } }]);
  });

  it("carries an adjusted one", async () => {
    const adjusted = record("MI-5", { latest: { result: "adjusted", calibratedOn: "2026-12-01", nextDueOn: null, deviation: null } });
    expect((await roundTrip(adjusted, [adjusted])).result.updates).toMatchObject([{ calibration: null }]);
    expect((await roundTrip(adjusted, [])).result.creates).toMatchObject([{ calibration: { result: "adjusted", calibratedOn: "2026-12-01", nextDueOn: null } }]);
  });
});

describe("Innehavare", () => {
  const holders = (rows: [string, string][]) => file(["number", "name", "employeeNumber"], rows.map(([number, cell]) => [number, "x", cell]));

  it("takes the number, the name or both, and only somebody else is a change", async () => {
    const result = await plan(
      holders([["A", "101"], ["B", "alex prov"], ["C", "102 Alex Prov"], ["D", ""], ["E", "103"], ["F", "102"]]),
      [
        record("A", { holder: { employeeId: "kim", employeeNumber: "101" } }),
        record("B", { holder: { employeeId: "kim", employeeNumber: "101" } }),
        record("C"),
        record("D", { holder: { employeeId: "kim", employeeNumber: "101" } }),
        // Has left, and still has it.
        record("E", { holder: { employeeId: "gone", employeeNumber: "103" } }),
      ]
    );
    expect(messages(result.rows).flat(2)).toEqual([]);
    expect(result.updates.map((update) => update.holder?.employeeNumber ?? null)).toEqual([null, "102", "102", null, null]);
    expect(result.willCreate.assignments).toEqual(["B till 102 (från 101)", "C till 102", "F till 102"]);
  });

  it("refuses an unknown, an ambiguous and an inactive one", async () => {
    const result = await plan(holders([["A", "999"], ["B", "Kim Exempel"], ["C", "103"]]), [], [KIM, { ...KIM, id: "kim2", employeeNumber: "104" }, GONE]);
    expect(result.rows.map((row) => row.errors)).toEqual([
      ["Den anställda 999 finns inte — ange anställningsnumret på en som finns"],
      ["Flera anställda heter Kim Exempel — ange anställningsnumret"],
      ["Den anställda 103 är inaktiv och kan inte få ett mätinstrument"],
    ]);
  });

  it("warns before a blocked, rejected or overdue instrument is handed out", async () => {
    const result = await plan(file(["number", "lastCalibratedOn", "employeeNumber"], [["A", "", "101"], ["B", "", "101"], ["C", "", "101"], ["D", "2026-12-01", "101"]]), [
      record("A", { blockedOn: "2026-01-01" }),
      record("B", { latest: { ...approved("2026-11-01"), result: "rejected" } }),
      record("C", { latest: approved("2025-01-01") }),
      // Overdue until this very row.
      record("D", { latest: approved("2025-01-01") }),
    ]);
    expect(result.rows.map((row) => row.warnings)).toEqual([
      ["Mätinstrumentet har status Spärrad och tilldelas ändå 101"],
      ["Mätinstrumentet har status Underkänd och tilldelas ändå 101"],
      ["Mätinstrumentet har status Förfallen och tilldelas ändå 101"],
      [],
    ]);
  });

  it("a retired instrument takes neither a calibration nor a holder, but its texts", async () => {
    const result = await plan(
      file(["number", "note", "lastCalibratedOn", "employeeNumber"], [["A", "Slitet", "", ""], ["B", "", "2026-12-01", ""], ["C", "", "", "101"]]),
      ["A", "B", "C"].map((number) => record(number, { retiredOn: "2026-06-01" }))
    );
    const refused = (number: string) => [`Mätinstrumentet ${number} är kasserat och kan varken kalibreras eller tilldelas — ta det i bruk igen först`];
    expect(result.rows.map((row) => row.errors)).toEqual([[], refused("B"), refused("C")]);
  });
});

describe("the headings", () => {
  it("the aliases are normalized, so a heading can hit them", () => {
    for (const alias of Object.keys(MEASURING_INSTRUMENT_HEADER_ALIASES)) expect(normalizeHeader(alias)).toBe(alias);
  });

  it("reads the lists people keep today", () => {
    const own = ["Id", "Instrument", "Fabrikat", "Serienr", "Mätområde", "Senaste kal", "Nästa kal", "Ägare"];
    expect(Object.values(suggestMeasuringInstrumentMapping(own))).toEqual([
      "number", "name", "manufacturer", "serialNumber", "measuringRange", "lastCalibratedOn", "nextDueOn", "employeeNumber",
    ]);
    // With a Benämning of its own the Instrument is the number.
    expect(Object.values(suggestMeasuringInstrumentMapping(["Instrument", "Benämning", "Intervall (mån)", "Ansvarig", "Innehavare"]))).toEqual([
      "number", "name", "calibrationIntervalMonths", null, "employeeNumber",
    ]);
    expect(Object.values(suggestMeasuringInstrumentMapping(["Nr", "Mätdon", "Tolerans", "Enhet", "Tillåten avvikelse (±)", "Avvikelse"]))).toEqual([
      "number", "name", null, "deviationUnit", "permittedDeviation", "calibrationDeviation",
    ]);
    expect(Object.values(suggestMeasuringInstrumentMapping(["Märkning", "Namn", "Kal.datum", "Plats", "Anmärkning"]))).toEqual([
      "number", "name", "lastCalibratedOn", "location", "note",
    ]);
  });

  it("recognises them, also beside columns another file is known by", () => {
    for (const headers of [
      ["Id", "Instrument", "Fabrikat", "Serienr", "Senaste kal", "Nästa kal", "Ägare"],
      ["Nummer", "Typ", "Mätområde"],
      ["Nr", "Benämning", "Leverantör", "Nästa kalibrering"],
      ["Instrumentnummer", "Benämning", "Lagerplats", "Anställningsnummer"],
      // No number column: the page asks for it.
      ["Instrument", "Fabrikat", "Senast kalibrerad"],
      // The register's own list, saved with Exportera.
      ["Nummer", "Benämning", "Typ", "Tillverkare", "Modell", "Serienummer", "Mätområde", "Upplösning", "Innehavare", "Förvaras", "Kalibreringsintervall (månader)", "Tillåten avvikelse (±)", "Enhet för avvikelse", "Senast kalibrerad", "Resultat", "Avvikelse", "Nästa kalibrering", "Status"],
    ]) {
      expect(detectImportEntity(headers), headers.join("; ")).toBe("measuringInstruments");
    }
  });

  it("takes no file from another type", () => {
    expect(detectImportEntity(["Artikelnummer", "Benämning", "Mätområde"])).toBe("articles");
    expect(detectImportEntity(["Nummer", "Namn", "Typ", "Timkostnad"])).toBe("workCenters");
    expect(detectImportEntity(["Anställningsnummer", "Namn", "Ansvarig"])).toBe("employees");
    expect(detectImportEntity(["Nr", "Benämning", "Intervall"])).toBeNull();
    expect(detectImportEntity(["Kalibreringsdatum"])).toBeNull();
  });
});

// --- through the service --------------------------------------------------------

const imports = createImportService(createImportRepository(db), createImportRunners(db));
const today = stockholmToday();
const day = (offset: number) => addDays(today, offset);
const TRUNCATE = sql`TRUNCATE measuring_instruments, employees, import_log, audit_log CASCADE`;

let userId: string;
beforeEach(async () => {
  await db.execute(TRUNCATE);
  const [user] = await db
    .insert(users)
    .values({ email: `mi-${crypto.randomUUID()}@example.com`, passwordHash: "x", name: "Importör Exempel", role: "admin" })
    .returning();
  userId = user!.id;
  await db.insert(employees).values([
    { employeeNumber: "101", name: "Kim Exempel" },
    { employeeNumber: "102", name: "Alex Prov" },
  ]);
});
afterAll(async () => {
  await db.execute(TRUNCATE);
});

const FIELDS = ["number", "name", "calibrationIntervalMonths", "lastCalibratedOn", "nextDueOn", "employeeNumber", "calibrationResult"];
const commit = (rows: string[][]) => imports.commit("measuringInstruments", file(FIELDS, rows), { userId });
const instrument = async (number: string) => (await db.select().from(measuringInstruments).where(eq(measuringInstruments.number, number)))[0]!;
const calibrationsOf = async (number: string) =>
  db.select().from(instrumentCalibrations).where(eq(instrumentCalibrations.instrumentId, (await instrument(number)).id)).orderBy(asc(instrumentCalibrations.calibratedOn));
const assignmentsOf = async (number: string) =>
  db
    .select({ employeeNumber: employees.employeeNumber, assignedOn: instrumentAssignments.assignedOn, returnedOn: instrumentAssignments.returnedOn, assignedBy: instrumentAssignments.assignedBy, returnedBy: instrumentAssignments.returnedBy })
    .from(instrumentAssignments)
    .innerJoin(employees, eq(employees.id, instrumentAssignments.employeeId))
    .where(eq(instrumentAssignments.instrumentId, (await instrument(number)).id))
    .orderBy(asc(instrumentAssignments.createdAt));
const events = async () => {
  const rows = await db.select().from(auditLog).where(eq(auditLog.entityType, "measuring_instrument")).orderBy(asc(auditLog.createdAt));
  return rows.map((row) => [row.action, row.detail as Record<string, unknown>] as const);
};

describe("the commit", () => {
  it("creates with an approved calibration and a holder, in the importing user's name", async () => {
    const before = await db.select().from(numberSeries).where(eq(numberSeries.key, "measuring_instrument"));
    const result = await commit([["SKJ-1", "Skjutmått", "12", day(-30), "", "101"], ["TLK-1", "Tolk", "", "", "", ""]]);
    expect(result).toMatchObject({
      created: 2,
      updated: 0,
      registersCreated: { calibrations: [`SKJ-1 ${day(-30)}`], assignments: ["SKJ-1 till 101"] },
    });
    expect(await instrument("SKJ-1")).toMatchObject({ name: "Skjutmått", calibrationIntervalMonths: 12, createdBy: userId });
    expect(await calibrationsOf("SKJ-1")).toMatchObject([{ calibratedOn: day(-30), result: "approved", nextDueOn: null, createdBy: userId }]);
    expect(await assignmentsOf("SKJ-1")).toEqual([{ employeeNumber: "101", assignedOn: today, returnedOn: null, assignedBy: userId, returnedBy: null }]);
    const log = await events();
    expect(log.map(([action]) => action)).toEqual(["created", "created"]);
    expect(log.find(([, detail]) => detail["number"] === "SKJ-1")![1]).toMatchObject({ name: "Skjutmått", lastCalibratedOn: day(-30), employeeNumber: "101" });
    // Never a name of a person, and the numbers of the file leave the series alone.
    expect(JSON.stringify(log)).not.toContain("Kim Exempel");
    expect(await db.select().from(numberSeries).where(eq(numberSeries.key, "measuring_instrument"))).toEqual(before);
  });

  it("adds a calibration and changes the holder, and keeps the history", async () => {
    await commit([["SKJ-1", "Skjutmått", "12", day(-400), "", "101"]]);
    await db.delete(auditLog);
    const result = await commit([["SKJ-1", "Skjutmått 150", "12", day(-10), day(100), "102"]]);
    expect(result).toMatchObject({
      created: 0,
      updated: 1,
      registersCreated: { calibrations: [`SKJ-1 ${day(-10)}`], assignments: ["SKJ-1 till 102 (från 101)"] },
    });
    expect((await calibrationsOf("SKJ-1")).map((row) => [row.calibratedOn, row.nextDueOn])).toEqual([[day(-400), null], [day(-10), day(100)]]);
    expect(await assignmentsOf("SKJ-1")).toEqual([
      { employeeNumber: "101", assignedOn: today, returnedOn: today, assignedBy: userId, returnedBy: userId },
      { employeeNumber: "102", assignedOn: today, returnedOn: null, assignedBy: userId, returnedBy: null },
    ]);
    const log = Object.fromEntries(await events());
    expect(Object.keys(log).sort()).toEqual(["assigned", "calibration_added", "updated"]);
    expect(log["updated"]).toEqual({ number: "SKJ-1", changes: { name: { before: "Skjutmått", after: "Skjutmått 150" } } });
    expect(log["calibration_added"]).toMatchObject({ number: "SKJ-1", calibratedOn: day(-10), result: "approved" });
    expect(log["assigned"]).toMatchObject({ number: "SKJ-1", employeeNumber: "102", assignedOn: today, fromEmployeeNumber: "101" });
  });

  it("writes a rejected calibration as rejected, on a new instrument and a known one", async () => {
    await commit([["SKJ-1", "Skjutmått", "12", day(-400), "", "", ""]]);
    await db.delete(auditLog);
    const result = await commit([["SKJ-1", "", "", day(-10), "", "", "Underkänd"], ["TLK-1", "Tolk", "", day(-5), "", "", "Underkänd"]]);
    expect(result.registersCreated.calibrations).toEqual([`SKJ-1 ${day(-10)} (underkänd)`, `TLK-1 ${day(-5)} (underkänd)`]);
    expect((await calibrationsOf("SKJ-1")).map((row) => row.result)).toEqual(["approved", "rejected"]);
    expect(await calibrationsOf("TLK-1")).toMatchObject([{ result: "rejected", nextDueOn: null }]);
    const log = Object.fromEntries(await events());
    expect(log["calibration_added"]).toMatchObject({ number: "SKJ-1", result: "rejected" });
    expect(log["created"]).toMatchObject({ number: "TLK-1", lastCalibratedOn: day(-5), result: "rejected" });
  });

  it("writes what the instrument may have and the calibration's deviation, once", async () => {
    const fields = ["number", "name", "permittedDeviation", "deviationUnit", "lastCalibratedOn", "calibrationDeviation"];
    const run = (rows: string[][]) => imports.commit("measuringInstruments", file(fields, rows), { userId });
    await run([["SKJ-1", "Skjutmått", "±0,03 mm", "", day(-400), "0,01"]]);
    expect(await instrument("SKJ-1")).toMatchObject({ permittedDeviation: 0.03, deviationUnit: "mm" });
    await db.delete(auditLog);
    const second = [["SKJ-1", "", "0,04", "mm", day(-10), "-0,05"]];
    expect((await run(second)).registersCreated.calibrations).toEqual([`SKJ-1 ${day(-10)} (underkänd)`]);
    expect((await calibrationsOf("SKJ-1")).map((row) => [row.deviation, row.result])).toEqual([[0.01, "approved"], [-0.05, "rejected"]]);
    const log = Object.fromEntries(await events());
    expect(log["updated"]).toEqual({ number: "SKJ-1", changes: { permittedDeviation: { before: 0.03, after: 0.04 } } });
    expect(log["calibration_added"]).toMatchObject({ deviation: -0.05, result: "rejected" });
    await db.delete(auditLog);
    expect((await run(second)).changeSummary).toEqual({ created: 0, changed: 0, removed: 0, unchanged: 1 });
    expect(await events()).toEqual([]);
  });

  it("the same file again writes nothing", async () => {
    const rows = [["SKJ-1", "Skjutmått", "12", day(-30), "", "101"], ["TLK-1", "Tolk", "24", "", "", ""]];
    await commit(rows);
    const state = async () => [
      await db.select().from(measuringInstruments).orderBy(asc(measuringInstruments.number)),
      await calibrationsOf("SKJ-1"),
      await assignmentsOf("SKJ-1"),
      await events(),
    ];
    const before = await state();
    const result = await commit(rows);
    expect(result.registersCreated).toMatchObject({ calibrations: [], assignments: [] });
    expect(result.changeSummary).toEqual({ created: 0, changed: 0, removed: 0, unchanged: 2 });
    expect(await state()).toEqual(before);
  });

  it("the preview writes nothing, and one bad row stops the file", async () => {
    const preview = await imports.previewBatch([{ entity: "measuringInstruments", ...file(FIELDS, [["SKJ-1", "Skjutmått", "", day(-1), "", "101"]]) }]);
    expect(preview.files[0]).toMatchObject({
      status: "previewed",
      willCreate: { calibrations: [`SKJ-1 ${day(-1)}`], assignments: ["SKJ-1 till 101"] },
      changeSummary: { created: 1 },
    });
    await expect(commit([["SKJ-1", "Skjutmått", "", day(-1), "", "101"], ["SKJ-2", "Skjutmått", "", day(1), "", ""]])).rejects.toMatchObject({
      name: "ImportValidationError",
    });
    expect(await db.select().from(measuringInstruments)).toEqual([]);
    expect(await events()).toEqual([]);
  });

  it("a holder given by name is the number in the import log", async () => {
    await commit([["SKJ-1", "Skjutmått", "", "", "", "Kim Exempel"]]);
    expect((await assignmentsOf("SKJ-1"))[0]!.employeeNumber).toBe("101");
    const log = JSON.stringify(await db.select().from(importLog));
    expect(log).toContain("SKJ-1");
    expect(log).not.toContain("Kim Exempel");
  });

  it("finds the holder in an employee file of the same upload", async () => {
    const preview = await imports.previewBatch([
      { entity: "employees", ...file(["employeeNumber", "name"], [["103", "Sam Test"]]) },
      { entity: "measuringInstruments", ...file(FIELDS, [["SKJ-1", "Skjutmått", "", "", "", "103"]]) },
    ]);
    expect(preview.files.map((one) => one.status)).toEqual(["previewed", "previewed"]);
    expect(preview.files[1]).toMatchObject({ summary: { create: 1, error: 0 } });
  });

  // The plan is made without locks. What the register says under the lock
  // decides: a newer calibration somebody has registered meanwhile stays the
  // latest.
  it("a newer calibration registered meanwhile is not buried", async () => {
    await commit([["SKJ-1", "Skjutmått", "12", day(-400), "", ""]]);
    const { id } = await instrument("SKJ-1");
    const imported: { done?: ReturnType<typeof commit> } = {};
    await db.transaction(async (tx) => {
      await tx.select().from(measuringInstruments).where(eq(measuringInstruments.id, id)).for("update");
      imported.done = commit([["SKJ-1", "", "", day(-10), "", ""]]);
      await waitForLockWaiter();
      await tx.insert(instrumentCalibrations).values({ instrumentId: id, calibratedOn: day(-5), result: "rejected" });
    });
    expect((await imported.done!).registersCreated.calibrations).toEqual([]);
    expect((await calibrationsOf("SKJ-1")).map((row) => row.calibratedOn)).toEqual([day(-400), day(-5)]);
  });

  it("an instrument retired meanwhile stops the file", async () => {
    await commit([["SKJ-1", "Skjutmått", "12", "", "", ""]]);
    const { id } = await instrument("SKJ-1");
    const imported: { done?: Promise<unknown> } = {};
    await db.transaction(async (tx) => {
      await tx.update(measuringInstruments).set({ retiredOn: today, retireReason: "Slitet" }).where(eq(measuringInstruments.id, id));
      imported.done = commit([["SKJ-1", "Nytt namn", "", day(-10), "", ""]]).catch((err: unknown) => err);
      await waitForLockWaiter();
    });
    expect(await imported.done).toMatchObject({
      name: "ImportRegisterConflictError",
      message: "Ett mätinstrument i filen kasserades medan importen pågick — förhandsgranska filen igen",
    });
    expect((await instrument("SKJ-1")).name).toBe("Skjutmått");
  });
});

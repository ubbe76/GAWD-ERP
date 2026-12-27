import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CALIBRATION_INTERVAL_MONTHS_MAX,
  DEVIATION_MAX,
  DEVIATION_UNIT_MAX,
  INSTRUMENT_CALIBRATION_RESULTS,
  INSTRUMENT_CALIBRATION_RESULT_LABELS,
  MEASURING_INSTRUMENT_ATTENTION_STATUSES,
  MEASURING_INSTRUMENT_NUMBER_MAX,
  MEASURING_INSTRUMENT_STATUSES,
  MEASURING_INSTRUMENT_STATUS_LABELS,
  createInstrumentCalibrationSchema,
  createMeasuringInstrumentSchema,
  exceedsPermittedDeviation,
  listMeasuringInstrumentsQuerySchema,
  measuringInstrumentStatusFilterSchema,
  updateMeasuringInstrumentSchema,
} from "@navet/shared";
import * as web from "../../web/lib/measuringInstrument.js";
import { restoredQuery } from "../../web/lib/listFilterMemory.js";
import { addMonths } from "../../web/lib/dateInput.js";
import { changedInstrumentFields, emptyInstrumentForm, instrumentBodyOf } from "../../web/components/quality/instrumentForm.js";
import { addMonthsToDate } from "../src/modules/economy/service/year-end-calc.js";

const read = (path: string) => readFileSync(new URL(`../../web/${path}`, import.meta.url), "utf8");

const facts = (patch: Partial<Parameters<typeof web.instrumentStatusText>[0]>): Parameters<typeof web.instrumentStatusText>[0] => ({
  status: "ok",
  nextDueOn: "2027-03-01",
  lastCalibratedOn: "2026-03-01",
  lastResult: "approved",
  lastDeviation: null,
  permittedDeviation: null,
  deviationUnit: null,
  blockedOn: null,
  blockReason: null,
  retiredOn: null,
  retireReason: null,
  ...patch,
});

// The web cannot import @navet/shared, so apps/web/lib/measuringInstrument.ts
// mirrors the statuses, labels and limits. They must stay identical.
describe("mätinstrument: the web's mirror", () => {
  it("has the same statuses, labels and limits as shared", () => {
    expect(web.MEASURING_INSTRUMENT_STATUSES).toEqual(MEASURING_INSTRUMENT_STATUSES);
    expect(web.MEASURING_INSTRUMENT_STATUS_LABELS).toEqual(MEASURING_INSTRUMENT_STATUS_LABELS);
    expect(web.MEASURING_INSTRUMENT_ATTENTION_STATUSES).toEqual(MEASURING_INSTRUMENT_ATTENTION_STATUSES);
    expect(web.INSTRUMENT_CALIBRATION_RESULTS).toEqual(INSTRUMENT_CALIBRATION_RESULTS);
    expect(web.INSTRUMENT_CALIBRATION_RESULT_LABELS).toEqual(INSTRUMENT_CALIBRATION_RESULT_LABELS);
    expect(web.MEASURING_INSTRUMENT_NUMBER_MAX).toBe(MEASURING_INSTRUMENT_NUMBER_MAX);
    expect(web.CALIBRATION_INTERVAL_MONTHS_MAX).toBe(CALIBRATION_INTERVAL_MONTHS_MAX);
    expect(web.DEVIATION_MAX).toBe(DEVIATION_MAX);
    expect(web.DEVIATION_UNIT_MAX).toBe(DEVIATION_UNIT_MAX);
  });

  it("previews the next calibration with the API's month rule", () => {
    for (const [date, months] of [["2026-01-31", 1], ["2028-02-29", 12], ["2026-08-31", 6], ["2026-12-15", 120]] as const)
      expect(addMonths(date, months)).toBe(addMonthsToDate(date, months));
  });
});

describe("mätinstrument: Avvikelse and Tillåten avvikelse", () => {
  const caliper = { permittedDeviation: 0.03, deviationUnit: "mm" };

  it("compares as shared does: both ways, the limit itself is allowed, and nothing without both numbers", () => {
    for (const [deviation, permitted, exceeds] of [
      [0.03, 0.03, false], [-0.03, 0.03, false], [0.031, 0.03, true], [-0.04, 0.03, true], [0, 0.03, false], [null, 0.03, false], [5, null, false], [null, null, false],
    ] as const) {
      expect([deviation, permitted, web.exceedsPermittedDeviation(deviation, permitted)]).toEqual([deviation, permitted, exceeds]);
      expect(exceedsPermittedDeviation(deviation, permitted)).toBe(exceeds);
    }
  });

  it("writes them with every decimal and the instrument's unit", () => {
    expect(web.deviationText(0.02, "mm")).toBe("0,02 mm");
    expect(web.deviationText(-3, "%")).toBe("\u22123 %");
    expect(web.deviationText(0.000005, "mm")).toBe("0,000005 mm");
    expect(web.deviationText(0.2, "°")).toBe("0,2°");
    expect(web.deviationText(0.2, null)).toBe("0,2");
    expect(web.permittedDeviationText(caliper)).toBe("±0,03 mm");
    expect(web.permittedDeviationText({ permittedDeviation: null, deviationUnit: "mm" })).toBeNull();
    expect(web.exceededText(0.05, caliper)).toBe("Mer än tillåtna ±0,03 mm");
    expect(web.exceededText(0.02, caliper)).toBeNull();
  });

  it("asks before a deviation that is too large is approved, not before it is rejected or was adjusted", () => {
    expect(web.approveQuestion("approved", -0.05, caliper)).toBe(
      "Avvikelsen \u22120,05 mm är mer än tillåtna ±0,03 mm. Vill du ändå spara kalibreringen som godkänd?"
    );
    expect(web.approveQuestion("approved", 0.03, caliper)).toBeNull();
    expect(web.approveQuestion("rejected", 0.05, caliper)).toBeNull();
    expect(web.approveQuestion("adjusted", 0.05, caliper)).toBeNull();
  });
});

describe("mätinstrument: the list's address", () => {
  it("is Ej kasserade without a status, and Alla sends none", () => {
    for (const param of [undefined, null, "", "foo"]) expect(web.instrumentListStatus(param)).toBe("open");
    expect(web.instrumentListStatus("all")).toBe("");
    expect(web.instrumentListStatus(["overdue", "ok"])).toBe("overdue");
    // Every other choice is one the API takes.
    for (const status of ["attention", ...MEASURING_INSTRUMENT_STATUSES]) {
      expect(web.instrumentListStatus(status)).toBe(status);
      expect(measuringInstrumentStatusFilterSchema.safeParse(status).success).toBe(true);
    }
  });

  it("gives the list and the export the same status", () => {
    expect(web.instrumentListSource("/api/v1/measuring-instruments?limit=50&offset=0")).toBe(
      "/api/v1/measuring-instruments?limit=50&offset=0&status=open"
    );
    expect(web.instrumentListSource("/api/v1/measuring-instruments?status=all&limit=50")).toBe("/api/v1/measuring-instruments?limit=50");
    const params = new URLSearchParams("search=skjut&status=attention");
    web.applyInstrumentListStatus(params);
    expect(params.toString()).toBe("search=skjut&status=attention");
  });

  // The default is added after listRequest: an address with it already
  // filled in counts as filtered, and the saved filter never comes back.
  it("lets a saved filter come back", () => {
    expect(restoredQuery({}, "status=attention", ["status", "type", "employeeId"])).toBe("status=attention");
    const page = read("app/kvalitet/matinstrument/page.tsx");
    expect(page).toContain('listRequest("/kvalitet/matinstrument", "/api/v1/measuring-instruments", searchParams, ["status", "type", "employeeId"])');
    expect(page).toContain("instrumentListSource(request.source)");
  });

  it("sorts only by keys the API takes", () => {
    const keys = [...read("components/quality/InstrumentsPageClient.tsx").matchAll(/sortKey: "(\w+)"/g)].map((m) => m[1]!);
    expect(keys).toHaveLength(8);
    for (const key of keys) expect([key, listMeasuringInstrumentsQuerySchema.safeParse({ sort: `-${key}` }).success]).toEqual([key, true]);
  });
});

describe("mätinstrument: the status in words", () => {
  it("says the status and its day", () => {
    const text = (patch: Parameters<typeof facts>[0]) => web.instrumentStatusText(facts(patch));
    expect(text({})).toBe("Kalibreras senast 2027-03-01");
    expect(text({ status: "due_soon", nextDueOn: "2027-01-10" })).toBe("Kalibreras senast 2027-01-10");
    expect(text({ status: "overdue", nextDueOn: "2026-11-02" })).toBe("Förfallen sedan 2026-11-02");
    expect(text({ status: "rejected", lastCalibratedOn: "2026-12-01", lastResult: "rejected" })).toBe("Underkänd 2026-12-01");
    expect(text({ status: "uncalibrated", lastCalibratedOn: null, nextDueOn: null })).toBe("Ej kalibrerad");
    expect(text({ status: "not_required", nextDueOn: null })).toBe("Kalibreras inte");
    expect(text({ status: "blocked", blockedOn: "2026-12-05" })).toBe("Spärrad sedan 2026-12-05");
    expect(text({ status: "retired", retiredOn: "2026-12-06" })).toBe("Kasserad 2026-12-06");
  });

  it("says why, and which calibration it rests on", () => {
    const detail = (patch: Parameters<typeof facts>[0]) => web.instrumentStatusDetail(facts(patch));
    expect(detail({})).toBe("Senast kalibrerad 2026-03-01 (godkänd)");
    expect(detail({ lastResult: "adjusted" })).toBe("Senast kalibrerad 2026-03-01 (godkänd efter justering)");
    expect(detail({ status: "uncalibrated", lastCalibratedOn: null, lastResult: null, nextDueOn: null })).toBe("Ingen kalibrering registrerad");
    // The headline has the day and the result already.
    expect(detail({ status: "rejected", lastResult: "rejected" })).toBe("");
    expect(detail({ status: "blocked", blockedOn: "2026-12-05", blockReason: "Tappad i golvet" })).toBe(
      "Tappad i golvet · Senast kalibrerad 2026-03-01 (godkänd) · Kalibreras senast 2027-03-01"
    );
    // The API gives a rejected one no next day.
    expect(detail({ status: "blocked", blockedOn: "2026-12-05", blockReason: "Skev", lastResult: "rejected", nextDueOn: null })).toBe(
      "Skev · Senast kalibrerad 2026-03-01 (underkänd)"
    );
    expect(detail({ status: "retired", retiredOn: "2026-12-06", retireReason: "Utsliten" })).toBe("Utsliten · Senast kalibrerad 2026-03-01 (godkänd)");
    // Avvikelse last, against what is allowed when that is given.
    expect(detail({ lastDeviation: 0.02, permittedDeviation: 0.03, deviationUnit: "mm" })).toBe(
      "Senast kalibrerad 2026-03-01 (godkänd) · Avvikelse 0,02 mm (tillåtet ±0,03 mm)"
    );
    expect(detail({ status: "rejected", lastResult: "rejected", lastDeviation: 0.3, deviationUnit: "mm" })).toBe("Avvikelse 0,3 mm");
    expect(detail({ permittedDeviation: 0.03, deviationUnit: "mm" })).toBe("Senast kalibrerad 2026-03-01 (godkänd)");
  });

  const calibration = (id: string, patch: Partial<web.InstrumentCalibration> = {}): web.InstrumentCalibration => ({
    id,
    instrumentId: "i1",
    calibratedOn: "2026-12-01",
    result: "approved",
    deviation: null,
    performedBy: null,
    certificateNumber: null,
    nextDueOn: null,
    note: null,
    createdBy: null,
    createdAt: "2026-12-01T08:00:00.000Z",
    files: [],
    ...patch,
  });

  it("fills the pill of the calibration that makes the instrument rejected, not of one since approved", () => {
    const [first, second] = [calibration("c2", { result: "rejected" }), calibration("c1", { result: "rejected" })];
    const open = (status: web.MeasuringInstrumentStatus, calibrations: web.InstrumentCalibration[]) =>
      calibrations.map((c) => web.isOpenRejection({ status, calibrations }, c));
    expect(open("rejected", [first, second])).toEqual([true, false]);
    expect(open("ok", [calibration("c3"), first, second])).toEqual([false, false, false]);
    // Somebody has already decided about these.
    expect(open("blocked", [first])).toEqual([false]);
    expect(open("retired", [first])).toEqual([false]);
  });

  it("shows no next calibration for a rejected one, and the latest one's as the API gives it", () => {
    const text = (nextDueOn: string | null, calibrations: web.InstrumentCalibration[]) =>
      calibrations.map((c) => web.calibrationNextDueText({ nextDueOn, calibrations }, c));
    expect(text(null, [calibration("c2", { result: "rejected", nextDueOn: "2027-12-01" }), calibration("c1")])).toEqual(["–", "Enligt intervallet"]);
    expect(text("2027-12-01", [calibration("c2"), calibration("c1", { nextDueOn: "2026-06-01" })])).toEqual(["2027-12-01", "2026-06-01"]);
    expect(text(null, [calibration("c1")])).toEqual(["–"]);
  });

  // The API works the day out (instrument-status.ts); the web only shows it.
  it("lists the API's next calibration as it is", () => {
    for (const path of ["components/quality/InstrumentsPageClient.tsx", "components/timereport/EmployeeInstrumentsTab.tsx"]) {
      expect(read(path)).toContain('return instrument.nextDueOn ?? "–";');
    }
  });

  it("breaks a long number in its column, in the list and on the personnel card", () => {
    expect(read("components/quality/Instruments.module.css")).toMatch(/\.number \{\s*overflow-wrap: anywhere;/);
    expect(read("components/quality/InstrumentsPageClient.tsx")).toContain("${styles.number}");
    expect(read("components/timereport/EmployeeInstrumentsTab.tsx").match(/className=\{styles\.number\}/g)).toHaveLength(2);
  });

  it("is red or yellow exactly where the alert is, neutral or green otherwise", () => {
    for (const status of MEASURING_INSTRUMENT_STATUSES) {
      const loud = ["stopped", "delayed"].includes(web.INSTRUMENT_PILL[status]);
      expect([status, loud]).toEqual([status, web.needsAttention(status)]);
    }
    expect(web.INSTRUMENT_PILL.due_soon).toBe("delayed");
    expect(web.INSTRUMENT_PILL.blocked).toBe("draft");
    expect(web.INSTRUMENT_PILL.retired).toBe("draft");
  });
});

describe("mätinstrument: the holder", () => {
  const holder = { employeeId: "e1", employeeNumber: "1004", name: "Eva Exempel", active: true, assignedOn: "2026-05-01" };

  it("is number and name, marked when the employee has left or been deleted", () => {
    expect(web.holderText(holder)).toBe("1004 Eva Exempel");
    expect(web.holderText({ ...holder, active: false })).toBe("1004 Eva Exempel (har slutat)");
    expect(web.assignmentText({ employeeNumber: "1004", employeeName: "Eva Exempel", employeeActive: false })).toBe("1004 Eva Exempel (har slutat)");
    expect(web.assignmentText({ employeeNumber: null, employeeName: null, employeeActive: null })).toBe("Raderad anställd");
  });

  it("asks before a blocked, rejected or overdue instrument is assigned, and only then", () => {
    const question = (patch: Parameters<typeof facts>[0]) => web.assignQuestion({ number: "MI-0007", name: "Skjutmått 150", ...facts(patch) });
    expect(question({ status: "overdue", nextDueOn: "2026-11-02" })).toBe(
      "MI-0007 Skjutmått 150 är förfallen sedan 2026-11-02. Vill du tilldela det ändå?"
    );
    expect(question({ status: "rejected", lastCalibratedOn: "2026-12-01" })).toContain("är underkänd 2026-12-01.");
    expect(question({ status: "blocked", blockedOn: "2026-12-05" })).toContain("är spärrad sedan 2026-12-05.");
    for (const status of ["ok", "due_soon", "uncalibrated", "not_required"] as const) expect([status, question({ status })]).toEqual([status, null]);
  });

  it("says in the picker who has the instrument, and what is wrong with it", () => {
    const text = (patch: Parameters<typeof facts>[0], has: typeof holder | null) => web.instrumentPickerText({ ...facts(patch), holder: has }, "e2");
    expect(text({}, null)).toBe("Ledigt");
    expect(text({}, holder)).toBe("Finns hos 1004 Eva Exempel");
    expect(text({}, { ...holder, employeeId: "e2" })).toBe("Har redan");
    expect(text({ status: "overdue", nextDueOn: "2026-11-02" }, null)).toBe("Ledigt · Förfallen sedan 2026-11-02");
  });
});

describe("mätinstrument: the form", () => {
  it("sends bodies the API takes: blank number and interval are null", () => {
    const form = { ...emptyInstrumentForm(), name: " Skjutmått 150 ", calibrationIntervalMonths: "" };
    const created = createMeasuringInstrumentSchema.parse({ ...instrumentBodyOf(form), lastCalibratedOn: null, employeeId: null });
    expect(created).toMatchObject({ number: null, name: "Skjutmått 150", calibrationIntervalMonths: null });
    expect(createMeasuringInstrumentSchema.parse(instrumentBodyOf({ ...form, calibrationIntervalMonths: "12" })).calibrationIntervalMonths).toBe(12);
    expect(created).toMatchObject({ permittedDeviation: null, deviationUnit: null });
    expect(createMeasuringInstrumentSchema.parse(instrumentBodyOf({ ...form, permittedDeviation: "0.03", deviationUnit: " mm " }))).toMatchObject({
      permittedDeviation: 0.03,
      deviationUnit: "mm",
    });

    const start = { ...form, number: "MI-0007" };
    expect(changedInstrumentFields(start, start)).toEqual({});
    // Blanks around a value are no change; a cleared field is null.
    expect(changedInstrumentFields({ ...start, name: "Skjutmått 150", type: "  " }, start)).toEqual({});
    const patch = changedInstrumentFields({ ...start, location: "Mätrummet" }, start);
    expect(patch).toEqual({ location: "Mätrummet" });
    expect(updateMeasuringInstrumentSchema.parse(patch)).toEqual({ location: "Mätrummet" });
  });
});

describe("mätinstrument: the dialogs", () => {
  const dialogs = read("components/quality/InstrumentDialogs.tsx");

  it("returns the holding that is shown, from both cards", () => {
    expect(dialogs).toContain("JSON.stringify({ returnedOn, assignmentId: holding.id })");
    expect(read("components/quality/InstrumentCard.tsx")).toContain("holding={{ id: holding.id,");
    expect(read("components/timereport/EmployeeInstrumentsTab.tsx")).toContain("holding={{ id: returning.assignmentId,");
  });

  // The deviation proposes, the user decides: a result chosen by hand, or
  // saved before, is never changed by typing a deviation.
  it("proposes the result from the deviation until one is chosen", () => {
    expect(dialogs).toContain("useState<InstrumentCalibrationResult | null>(calibration?.result ?? null)");
    expect(dialogs).toContain('chosenResult ?? (exceedsPermittedDeviation(measured, instrument.permittedDeviation) ? "rejected" : "approved")');
    expect(dialogs).toContain('const measured = deviation === "" ? null : Number(deviation);');
    expect(createInstrumentCalibrationSchema.parse({ calibratedOn: "2026-12-01", result: "approved", deviation: null }).deviation).toBeNull();
  });

  it("asks for no next calibration of a rejected one", () => {
    expect(dialogs).toContain("nextDueOn: rejected ? null : nextDueOn || null");
    expect(dialogs).toMatch(/\{!rejected && \(\s*<Field label="Nästa kalibrering"/);
  });
});

describe("mätinstrument: who sees what", () => {
  it("shows the personnel card's tab only to those who may read it", () => {
    const page = read("app/personal/anstallda/[id]/page.tsx");
    expect(page).toMatch(/satisfiesRule\(user, \["kvalitet", "personal"\]\)\s*\? apiGet<EmployeeInstruments>/);
    const tabs = read("components/timereport/EmployeeTabs.tsx");
    expect(tabs).toContain('tab !== "Mätinstrument" || instruments !== null');
  });
});

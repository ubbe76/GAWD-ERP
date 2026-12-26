import { describe, expect, it } from "vitest";
import {
  createInstrumentCalibrationSchema,
  createMeasuringInstrumentSchema,
  listMeasuringInstrumentsQuerySchema,
  MEASURING_INSTRUMENT_ATTENTION_STATUSES,
  MEASURING_INSTRUMENT_STATUSES,
  returnMeasuringInstrumentSchema,
  updateInstrumentCalibrationSchema,
  updateMeasuringInstrumentSchema,
  updateSystemSettingsSchema,
} from "@navet/shared";
import {
  instrumentAlert,
  instrumentStatus,
  nextDueOf,
  rejectionOf,
  type InstrumentState,
  type LatestCalibration,
} from "../src/modules/quality/service/instrument-status.js";

// Mätinstrument — the pure rules: the next calibration and its month-end
// clipping, the status in its order, the alert's rows, who had a rejected
// instrument, and the input schemas. The SQL twin is compared with these in
// measuring-instruments.service.test.ts.

const TODAY = "2031-06-15";
const HORIZON = "2031-07-15";
const cal = (calibratedOn: string, over: Partial<LatestCalibration> = {}): LatestCalibration => ({ result: "approved", calibratedOn, nextDueOn: null, ...over });
const state = (over: Partial<InstrumentState> = {}): InstrumentState => ({
  retiredOn: null,
  blockedOn: null,
  calibrationIntervalMonths: 12,
  latest: cal("2031-01-10"),
  ...over,
});
const statusOf = (over: Partial<InstrumentState>) => instrumentStatus(state(over), TODAY, HORIZON);

describe("nextDueOf", () => {
  it("is the calibration's own date, otherwise its day plus the interval", () => {
    expect(nextDueOf(cal("2031-01-10"), 12)).toBe("2032-01-10");
    expect(nextDueOf(cal("2031-01-10", { nextDueOn: "2031-04-01" }), 12)).toBe("2031-04-01");
    expect(nextDueOf(cal("2031-01-10", { nextDueOn: "2031-04-01" }), null)).toBe("2031-04-01");
    expect(nextDueOf(cal("2031-01-10"), null)).toBeNull();
    expect(nextDueOf(null, 12)).toBeNull();
  });

  it("is none after a rejected calibration, whatever the interval or a day of its own says", () => {
    const rejected = { result: "rejected" as const };
    expect(nextDueOf(cal("2031-06-01", rejected), 12)).toBeNull();
    expect(nextDueOf(cal("2031-06-01", { ...rejected, nextDueOn: "2032-06-01" }), 12)).toBeNull();
    expect(nextDueOf(cal("2031-06-01", { ...rejected, nextDueOn: "2032-06-01" }), null)).toBeNull();
    expect(nextDueOf(cal("2031-06-01", { result: "adjusted" }), 12)).toBe("2032-06-01");
  });

  it("clips to the month's last day", () => {
    expect(nextDueOf(cal("2031-01-31"), 1)).toBe("2031-02-28");
    expect(nextDueOf(cal("2032-01-31"), 1)).toBe("2032-02-29");
    expect(nextDueOf(cal("2032-02-29"), 12)).toBe("2033-02-28");
    expect(nextDueOf(cal("2031-08-31"), 6)).toBe("2032-02-29");
    expect(nextDueOf(cal("2031-03-31"), 120)).toBe("2041-03-31");
  });
});

describe("instrumentStatus", () => {
  it("names the first that applies: retired, blocked, rejected, then the calibration", () => {
    const rejected = cal("2031-06-01", { result: "rejected" });
    expect(statusOf({ retiredOn: "2031-06-01", blockedOn: "2031-05-01", latest: rejected })).toBe("retired");
    expect(statusOf({ blockedOn: "2031-05-01", latest: rejected })).toBe("blocked");
    expect(statusOf({ latest: rejected })).toBe("rejected");
    // Rejected is the matter also for an instrument without an interval.
    expect(statusOf({ latest: rejected, calibrationIntervalMonths: null })).toBe("rejected");
    expect(statusOf({ latest: null, calibrationIntervalMonths: null })).toBe("not_required");
    expect(statusOf({ latest: cal("2020-01-01"), calibrationIntervalMonths: null })).toBe("not_required");
    expect(statusOf({ latest: null })).toBe("uncalibrated");
  });

  it("turns on the day: due today is soon, yesterday is overdue, the horizon is the last soon day", () => {
    const due = (nextDueOn: string) => statusOf({ latest: cal("2031-01-10", { nextDueOn }) });
    expect(due("2031-06-14")).toBe("overdue");
    expect(due(TODAY)).toBe("due_soon");
    expect(due(HORIZON)).toBe("due_soon");
    expect(due("2031-07-16")).toBe("ok");
  });

  it("follows a given date although the instrument has no interval", () => {
    const due = (nextDueOn: string) => statusOf({ latest: cal("2031-01-10", { nextDueOn }), calibrationIntervalMonths: null });
    expect(due("2031-06-01")).toBe("overdue");
    expect(due("2031-07-01")).toBe("due_soon");
    expect(due("2032-01-01")).toBe("ok");
  });

  it("counts an adjusted calibration as approved", () => {
    expect(statusOf({ latest: cal("2031-06-01", { result: "adjusted" }) })).toBe("ok");
  });
});

describe("instrumentAlert", () => {
  const alertOf = (over: Partial<InstrumentState>) => instrumentAlert(state(over), TODAY, HORIZON);

  it("is red for rejected, never calibrated and overdue, yellow for soon", () => {
    expect(alertOf({ latest: cal("2031-06-01", { result: "rejected" }) })).toEqual({ severity: "red", text: "Underkänd 2031-06-01", date: "2031-06-01" });
    expect(alertOf({ latest: null })).toEqual({ severity: "red", text: "Ej kalibrerad", date: null });
    expect(alertOf({ latest: cal("2030-06-01") })).toEqual({ severity: "red", text: "Skulle ha kalibrerats 2031-06-01", date: "2031-06-01" });
    expect(alertOf({ latest: cal("2030-07-01") })).toEqual({ severity: "yellow", text: "Kalibreras senast 2031-07-01", date: "2031-07-01" });
  });

  it("is raised exactly for the statuses of Att åtgärda", () => {
    const states: InstrumentState[] = [];
    for (const retiredOn of [null, "2031-06-01"])
      for (const blockedOn of [null, "2031-06-01"])
        for (const calibrationIntervalMonths of [null, 12])
          for (const latest of [null, cal("2030-06-01"), cal("2030-07-01"), cal("2031-06-01"), cal("2031-06-01", { result: "rejected" }), cal("2031-01-01", { nextDueOn: "2031-06-20" })])
            states.push({ retiredOn, blockedOn, calibrationIntervalMonths, latest });
    const seen = new Set<string>();
    for (const s of states) {
      const status = instrumentStatus(s, TODAY, HORIZON);
      seen.add(status);
      expect(instrumentAlert(s, TODAY, HORIZON) !== null).toBe((MEASURING_INSTRUMENT_ATTENTION_STATUSES as readonly string[]).includes(status));
    }
    expect([...seen].sort()).toEqual([...MEASURING_INSTRUMENT_STATUSES].sort());
  });
});

describe("rejectionOf", () => {
  const assignment = (id: string, assignedOn: string, returnedOn: string | null) => ({ id, assignedOn, returnedOn });
  const rows = [assignment("now", "2031-05-01", null), assignment("spring", "2031-02-01", "2031-05-01"), assignment("day", "2030-06-01", "2031-01-10"), assignment("before", "2030-01-01", "2030-06-01")];

  it("gives who has had it since the last approved calibration, that day included", () => {
    const result = rejectionOf([cal("2031-06-01", { result: "rejected" }), cal("2031-04-01", { result: "rejected" }), cal("2031-01-10", { result: "adjusted" }), cal("2030-01-10")], rows);
    expect(result).toEqual({ approvedOn: "2031-01-10", assignments: rows.slice(0, 3) });
  });

  it("gives everybody when nothing was ever approved, and nothing when the latest is approved", () => {
    expect(rejectionOf([cal("2031-06-01", { result: "rejected" })], rows)).toEqual({ approvedOn: null, assignments: rows });
    expect(rejectionOf([cal("2031-06-01"), cal("2031-04-01", { result: "rejected" })], rows)).toBeNull();
    expect(rejectionOf([], rows)).toBeNull();
  });
});

describe("the input schemas", () => {
  it("take a blank number, blank texts and no interval as null", () => {
    expect(createMeasuringInstrumentSchema.parse({ number: " ", name: " Skjutmått ", type: "", calibrationIntervalMonths: null })).toEqual({
      number: null,
      name: "Skjutmått",
      type: null,
      calibrationIntervalMonths: null,
    });
    expect(createMeasuringInstrumentSchema.parse({ name: "Skjutmått" })).toEqual({ name: "Skjutmått" });
    expect(createMeasuringInstrumentSchema.parse({ name: "Skjutmått", calibrationIntervalMonths: "12" }).calibrationIntervalMonths).toBe(12);
  });

  it("bounds the interval, the lengths and the dates", () => {
    const ok = (over: Record<string, unknown>) => createMeasuringInstrumentSchema.safeParse({ name: "Skjutmått", ...over }).success;
    expect([0, 1, 120, 121, 1.5, ""].map((calibrationIntervalMonths) => ok({ calibrationIntervalMonths }))).toEqual([false, true, true, false, false, false]);
    expect([ok({ number: "x".repeat(30) }), ok({ number: "x".repeat(31) })]).toEqual([true, false]);
    expect([ok({ name: "" }), ok({ name: "x".repeat(201) }), ok({ type: "x".repeat(101) })]).toEqual([false, false, false]);
    expect([ok({ lastCalibratedOn: "2031-02-28" }), ok({ lastCalibratedOn: "2031-02-30" }), ok({ employeeId: "7" })]).toEqual([true, false, false]);
  });

  it("refuses an empty PATCH and a blank number in one", () => {
    expect(updateMeasuringInstrumentSchema.safeParse({}).success).toBe(false);
    expect(updateMeasuringInstrumentSchema.safeParse({ number: "" }).success).toBe(false);
    expect(updateMeasuringInstrumentSchema.parse({ calibrationIntervalMonths: null })).toEqual({ calibrationIntervalMonths: null });
    expect(updateInstrumentCalibrationSchema.safeParse({}).success).toBe(false);
  });

  // That the next one is after the calibration is the service's rule, on both
  // ways in, so that the answer says which day is wrong.
  it("takes a calibration's days as dates and its result as one of three", () => {
    const ok = (over: Record<string, unknown>) => createInstrumentCalibrationSchema.safeParse({ calibratedOn: "2031-01-10", result: "approved", ...over }).success;
    expect([ok({}), ok({ nextDueOn: null }), ok({ nextDueOn: "2031-01-10" }), ok({ nextDueOn: "2031-02-30" }), ok({ result: "ok" })]).toEqual([true, true, true, false, false]);
  });

  it("takes the list's filters and an empty Återlämna", () => {
    expect(listMeasuringInstrumentsQuerySchema.parse({ status: "attention", sort: "-nextDueOn" })).toMatchObject({ status: "attention" });
    expect(listMeasuringInstrumentsQuerySchema.safeParse({ status: "lost" }).success).toBe(false);
    expect(returnMeasuringInstrumentSchema.parse({})).toEqual({});
    expect(returnMeasuringInstrumentSchema.safeParse({ assignmentId: "7" }).success).toBe(false);
  });

  it("bounds Kalibrering inom (dagar) at 0–365", () => {
    expect([-1, 0, 365, 366].map((alertCalibrationDays) => updateSystemSettingsSchema.safeParse({ alertCalibrationDays }).success)).toEqual([false, true, true, false]);
  });
});

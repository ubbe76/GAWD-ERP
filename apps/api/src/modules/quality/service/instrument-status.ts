import type { AlertSeverity, InstrumentCalibrationResult, MeasuringInstrumentStatus } from "@navet/shared";
import { addMonthsToDate } from "../../economy/service/year-end-calc.js";

// Mätinstrument — the pure rules. The status is ONE rule written twice: here,
// naming each row, and as SQL in repository/instrument-status-sql.ts for the
// list's filter and the alert. Change both; measuring-instruments.service.test.ts
// runs every filter against this one in several windows.

export interface LatestCalibration {
  result: InstrumentCalibrationResult;
  calibratedOn: string;
  // As given at the calibration; null = according to the interval.
  nextDueOn: string | null;
}

// …as the register reads it: with what no rule here asks for.
export interface LatestCalibrationRow extends LatestCalibration {
  deviation: number | null;
}

export interface InstrumentState {
  retiredOn: string | null;
  blockedOn: string | null;
  // null = Kalibreras inte.
  calibrationIntervalMonths: number | null;
  latest: LatestCalibration | null;
}

// Nästa kalibrering. A rejected calibration gives none, not even a day of its
// own: next to Underkänd it would read as approved until then.
// addMonthsToDate clamps to the month's last day as Postgres' date + interval
// does.
export function nextDueOf(latest: LatestCalibration | null, intervalMonths: number | null): string | null {
  if (latest === null || latest.result === "rejected") return null;
  if (latest.nextDueOn !== null) return latest.nextDueOn;
  return intervalMonths === null ? null : addMonthsToDate(latest.calibratedOn, intervalMonths);
}

// The first that applies. `horizon` = today + the setting alert_calibration_days.
export function instrumentStatus(state: InstrumentState, today: string, horizon: string): MeasuringInstrumentStatus {
  if (state.retiredOn !== null) return "retired";
  if (state.blockedOn !== null) return "blocked";
  if (state.latest?.result === "rejected") return "rejected";
  // No interval, but a date given at the latest calibration: the date rules.
  if (state.calibrationIntervalMonths === null && (state.latest?.nextDueOn ?? null) === null) return "not_required";
  const nextDue = nextDueOf(state.latest, state.calibrationIntervalMonths);
  if (nextDue === null) return "uncalibrated";
  if (nextDue < today) return "overdue";
  if (nextDue <= horizon) return "due_soon";
  return "ok";
}

export interface InstrumentAlertText {
  severity: AlertSeverity;
  text: string;
  // The day the row is about; null for an instrument never calibrated.
  date: string | null;
}

// The alert's row, or null for a status that raises none.
export function instrumentAlert(state: InstrumentState, today: string, horizon: string): InstrumentAlertText | null {
  const nextDue = nextDueOf(state.latest, state.calibrationIntervalMonths);
  switch (instrumentStatus(state, today, horizon)) {
    case "rejected":
      return { severity: "red", text: `Underkänd ${state.latest!.calibratedOn}`, date: state.latest!.calibratedOn };
    case "uncalibrated":
      return { severity: "red", text: "Ej kalibrerad", date: null };
    case "overdue":
      return { severity: "red", text: `Skulle ha kalibrerats ${nextDue}`, date: nextDue };
    case "due_soon":
      return { severity: "yellow", text: `Kalibreras senast ${nextDue}`, date: nextDue };
    default:
      return null;
  }
}

// Underkänd: who has had the instrument since the last approved calibration —
// their measurements are the ones in doubt. `calibrations` come latest first.
// An assignment returned on the approved day itself counts: days are the
// finest the register knows. null = the latest calibration is not rejected.
export function rejectionOf<A extends { returnedOn: string | null }>(
  calibrations: readonly Pick<LatestCalibration, "result" | "calibratedOn">[],
  assignments: readonly A[]
): { approvedOn: string | null; assignments: A[] } | null {
  if (calibrations[0]?.result !== "rejected") return null;
  const approvedOn = calibrations.find((c) => c.result !== "rejected")?.calibratedOn ?? null;
  return {
    approvedOn,
    assignments: assignments.filter((a) => a.returnedOn === null || approvedOn === null || a.returnedOn >= approvedOn),
  };
}

// Leasingavtal — everything derived from a contract's terms. Pure leaf (no DB
// imports, no clock): the caller hands in today's Stockholm day and the
// alert setting's horizon. The date arithmetic is year-end-calc.ts's
// addMonthsToDate, which clamps to the month's last day exactly as Postgres'
// date + interval does (31 Jan + 1 month = 28/29 Feb) — the generated
// columns end_date/notice_date and endDateOf/noticeDateOf below must agree
// (leasing-contracts.route.test.ts compares them through the database).
import {
  LEASING_INTERVAL_MONTHS,
  round2,
  type LeasingPayment,
  type LeasingPaymentInterval,
  type LeasingStatus,
  type LeasingWarning,
} from "@navet/shared";
import { addDays, addMonthsToDate } from "./year-end-calc.js";

export interface LeasingTerms {
  startDate: string;
  termMonths: number;
  paymentInterval: LeasingPaymentInterval;
  paymentAmount: number;
  // null = the same as the others.
  firstPaymentAmount: number | null;
  endedOn: string | null;
}

// Slutdatum: the last day of the term.
export function endDateOf(startDate: string, termMonths: number): string {
  return addDays(addMonthsToDate(startDate, termMonths), -1);
}

// Sista dag att säga upp; null without an uppsägningstid.
export function noticeDateOf(startDate: string, termMonths: number, noticeMonths: number | null): string | null {
  return noticeMonths === null ? null : addDays(addMonthsToDate(startDate, termMonths - noticeMonths), -1);
}

// Betalningsplan: paid in advance. Payment k falls due k intervals after the
// start date — each counted from the start date, never from the previous
// payment, so a start on the 31st comes back to the 31st after February.
export function paymentPlan(terms: LeasingTerms): { date: string; amount: number }[] {
  const intervalMonths = LEASING_INTERVAL_MONTHS[terms.paymentInterval];
  const count = Math.floor(terms.termMonths / intervalMonths);
  const plan: { date: string; amount: number }[] = [];
  for (let k = 0; k < count; k++) {
    plan.push({
      date: addMonthsToDate(terms.startDate, k * intervalMonths),
      amount: k === 0 && terms.firstPaymentAmount !== null ? terms.firstPaymentAmount : terms.paymentAmount,
    });
  }
  return plan;
}

// Per månad: the list's and the summary's figure (the ordinary fee; a raised
// first payment is not spread out).
export function perMonthOf(terms: Pick<LeasingTerms, "paymentAmount" | "paymentInterval">): number {
  return round2(terms.paymentAmount / LEASING_INTERVAL_MONTHS[terms.paymentInterval]);
}

export interface LeasingAmounts {
  payments: LeasingPayment[];
  totalCost: number;
  paidAmount: number;
  remainingAmount: number;
  remainingPayments: number;
  perMonth: number;
}

// Kvar att betala = the payments falling due AFTER today; one due today
// counts as paid. An ended contract has nothing left, and the payments after
// the day it ended are `cancelled` — they were never paid, so they are not in
// Betalt hittills either (for a contract that ran its term, and for every
// contract that is not ended, paid = total − remaining).
export function leasingAmounts(terms: LeasingTerms, today: string): LeasingAmounts {
  const plan = paymentPlan(terms);
  const payments: LeasingPayment[] = plan.map((p) => {
    const cancelled = terms.endedOn !== null && p.date > terms.endedOn;
    return { date: p.date, amount: p.amount, due: terms.endedOn === null && p.date > today, cancelled };
  });
  const sum = (rows: LeasingPayment[]) => round2(rows.reduce((total, p) => total + p.amount, 0));
  const remaining = payments.filter((p) => p.due);
  return {
    payments,
    totalCost: sum(payments),
    paidAmount: sum(payments.filter((p) => !p.due && !p.cancelled)),
    remainingAmount: sum(remaining),
    remainingPayments: remaining.length,
    perMonth: perMonthOf(terms),
  };
}

export interface LeasingDates {
  endDate: string;
  noticeDate: string | null;
  endedOn: string | null;
}

// Whether the last day to give notice is ahead and inside the window.
function noticeInWindow(dates: LeasingDates, today: string, horizon: string): boolean {
  return dates.noticeDate !== null && dates.noticeDate >= today && dates.noticeDate <= horizon;
}

// Status — the ONE definition. `horizon` is today + the setting
// alert_leasing_days. leasing-status.ts writes the same rule as SQL for the
// list's filter and the alert; the route test holds the two together.
export function leasingStatus(dates: LeasingDates, today: string, horizon: string): LeasingStatus {
  if (dates.endedOn !== null) return "ended";
  if (dates.endDate < today) return "expired";
  if (dates.endDate <= horizon || noticeInWindow(dates, today, horizon)) return "expiring";
  return "active";
}

export interface LeasingAlert {
  reason: "notice" | "expiring" | "expired";
  // The day the row is about.
  date: string;
  severity: "red" | "yellow";
  text: string;
}

// The alert's row for a contract, or null when it needs no attention: the
// last day to give notice while it is ahead and inside the window, otherwise
// the end date (a passed notice day gives no row of its own). Not null
// exactly when leasingStatus is expiring or expired.
export function leasingAlert(dates: LeasingDates, today: string, horizon: string): LeasingAlert | null {
  if (dates.endedOn !== null) return null;
  if (noticeInWindow(dates, today, horizon)) {
    return { reason: "notice", date: dates.noticeDate!, severity: "yellow", text: `Sista dag att säga upp ${dates.noticeDate}` };
  }
  if (dates.endDate < today) {
    return { reason: "expired", date: dates.endDate, severity: "red", text: `Löpte ut ${dates.endDate} — avsluta eller förläng avtalet` };
  }
  if (dates.endDate <= horizon) {
    return { reason: "expiring", date: dates.endDate, severity: "yellow", text: `Löper ut ${dates.endDate}` };
  }
  return null;
}

export interface LeasingRecurringTerms {
  startMonth: string;
  endMonth: string | null;
  active: boolean;
}

// Bokföringskopplingens varningar: where the återkommande verifikat and the
// contract disagree. Months are "YYYY-MM" (they compare as text).
export function leasingRecurringWarnings(
  contract: { startDate: string; endDate: string; endedOn: string | null },
  recurring: LeasingRecurringTerms
): LeasingWarning[] {
  const warnings: LeasingWarning[] = [];
  const startMonth = contract.startDate.slice(0, 7);
  const endMonth = contract.endDate.slice(0, 7);
  if (contract.endedOn !== null) {
    // An ended contract: what matters is whether the post still creates
    // verifications after the month it ended.
    const endedMonth = contract.endedOn.slice(0, 7);
    if (recurring.active && (recurring.endMonth === null || recurring.endMonth > endedMonth)) {
      warnings.push({
        code: "recurring-active-after-ended",
        message: "Avtalet är avslutat men det återkommande verifikatet skapar fortfarande verifikat.",
      });
    }
  } else if (recurring.endMonth === null || recurring.endMonth > endMonth) {
    warnings.push({
      code: "recurring-continues-after-end",
      message: `Det återkommande verifikatet fortsätter efter avtalets slut (${endMonth}). Sätt en slutmånad på det.`,
    });
  }
  if (recurring.startMonth > startMonth) {
    warnings.push({
      code: "recurring-starts-after-start",
      message: `Det återkommande verifikatet börjar först ${recurring.startMonth}, avtalet ${startMonth}.`,
    });
  }
  return warnings;
}

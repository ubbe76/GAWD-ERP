import { addDays } from "../../system/service/delivery-days.js";

// What must be in place before the year turns: a räkenskapsår that covers the
// new dates and the new year's helgdagar. Pure (no DB imports).

// How long before the last covered day (and before New Year) the alerts begin.
export const NEW_YEAR_NOTICE_DAYS = 30;

export interface FiscalYearSpan {
  label: string;
  startDate: string;
  endDate: string;
}

export interface FiscalYearGap {
  // red = today itself is not covered, so nothing dated today can be booked.
  severity: "red" | "yellow";
  // The first day no räkenskapsår covers, and the year that ends the day before.
  from: string;
  previous: FiscalYearSpan;
}

// null when there is nothing to say: the coming days are covered, or no year
// has begun yet (bookkeeping is not in use, or starts with a coming year).
export function fiscalYearGap(years: readonly FiscalYearSpan[], today: string): FiscalYearGap | null {
  const sorted = [...years].sort((a, b) => a.startDate.localeCompare(b.startDate));
  let last: FiscalYearSpan | undefined;
  for (const year of sorted) if (year.startDate <= today) last = year;
  if (!last) return null;
  // The coverage runs on through the years that follow without a day between.
  for (const year of sorted) if (year.startDate === addDays(last.endDate, 1)) last = year;
  const from = addDays(last.endDate, 1);
  if (from <= today) return { severity: "red", from, previous: last };
  return last.endDate <= addDays(today, NEW_YEAR_NOTICE_DAYS) ? { severity: "yellow", from, previous: last } : null;
}

// The calendar years without a single helgdag: this year, and the next one
// from NEW_YEAR_NOTICE_DAYS before New Year.
export function yearsWithoutHolidays(yearsWithHolidays: ReadonlySet<number>, today: string): number[] {
  const current = Number(today.slice(0, 4));
  const horizon = Number(addDays(today, NEW_YEAR_NOTICE_DAYS).slice(0, 4));
  return [...new Set([current, horizon])].filter((year) => !yearsWithHolidays.has(year));
}

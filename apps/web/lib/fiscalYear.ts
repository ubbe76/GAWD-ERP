import { addDaysIso } from "./date";

// The fiscal year covering `today`, else the newest. fiscalYears arrive
// newest-first, so [0] alone can be a pre-registered FUTURE year and a report
// defaulting to it would open empty. Same idiom as the huvudbok page.
export function currentFiscalYear<T extends { startDate: string; endDate: string }>(
  fiscalYears: T[],
  today: string
): T | undefined {
  return fiscalYears.find((year) => year.startDate <= today && today <= year.endDate) ?? fiscalYears[0];
}

// What + Nytt räkenskapsår is prefilled with: the first year that is missing.
// Twelve months from the day after a registered year, cut at the year that
// follows; with nothing registered, today's calendar year. A gap before a
// closed year is passed over — the API refuses a year there.
export function nextFiscalYearDefaults(
  fiscalYears: readonly { startDate: string; endDate: string; status: "open" | "closed" }[],
  today: string
): { label: string; start: string; end: string } {
  const years = [...fiscalYears].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const lastClosed = years.map((y) => y.status).lastIndexOf("closed");
  const from = years.findIndex((year, i) => i >= lastClosed && years[i + 1]?.startDate !== addDaysIso(year.endDate, 1));
  const start = from === -1 ? `${today.slice(0, 4)}-01-01` : addDaysIso(years[from]!.endDate, 1);
  const twelveMonths = addDaysIso(`${Number(start.slice(0, 4)) + 1}${start.slice(4)}`, -1);
  const next = from === -1 ? undefined : years[from + 1];
  const latest = next ? addDaysIso(next.startDate, -1) : twelveMonths;
  const end = latest < twelveMonths ? latest : twelveMonths;
  const [startYear, endYear] = [start.slice(0, 4), end.slice(0, 4)];
  return { label: startYear === endYear ? startYear : `${startYear}/${endYear}`, start, end };
}

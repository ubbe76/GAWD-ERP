import { round4 } from "./format";

// The calculation specification's comparison (användarens önskan 2026-12-19:
// "Visa även nuvarande priset så man kan jämföra"): the article's
// Standardkostnad / Försäljningspris as they stand now next to what Sätt
// standardpris / Sätt försäljningspris would write.
//
// `calculated` is rounded to four decimals, as the server writes it
// (round4 of the per-unit figure, cost-figures.ts), so the difference is the
// change the button makes. No current price (null, empty) = nothing to
// compare with; a current 0 has a difference but no percent.
export type PriceComparison = {
  current: number | null;
  calculated: number;
  difference: number | null;
  percent: number | null;
};

export function comparePrice(current: string | number | null | undefined, calculated: number): PriceComparison {
  const written = round4(calculated);
  const now = current === null || current === undefined || current === "" ? null : Number(current);
  if (now === null || !Number.isFinite(now)) return { current: null, calculated: written, difference: null, percent: null };
  const difference = round4(written - now);
  const percent = now === 0 ? null : (difference / Math.abs(now)) * 100;
  return { current: now, calculated: written, difference, percent };
}

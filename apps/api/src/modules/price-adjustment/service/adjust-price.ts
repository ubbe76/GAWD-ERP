import {
  numericMax,
  round4,
  roundToDecimals,
  type PriceAdjustmentMethod,
  type PriceAdjustmentRounding,
  type PriceAdjustmentRowProblem,
} from "@navet/shared";

// Prisjustering — the ONE price rule (pure, no DB): the preview, the saved
// rows and the stale check all go through adjustPrice. Rounding is shared
// money.ts's (half away from zero, as Postgres rounds), never an own
// Math.round(x * 100) / 100.

const PRICE_MAX = numericMax(14, 4);

// Decimals per rounding; `ten` rounds to whole tens.
const ROUNDING_DECIMALS: Record<Exclude<PriceAdjustmentRounding, "ten">, number> = { none: 4, cent: 2, unit: 0 };

export function roundPrice(price: number, rounding: PriceAdjustmentRounding): number {
  if (rounding === "ten") return roundToDecimals(price / 10, 0) * 10;
  return roundToDecimals(price, ROUNDING_DECIMALS[rounding]);
}

// The new price: the old one plus the percentage or the amount, then
// rounded. May be negative or larger than the price column holds — the
// caller asks priceProblem.
export function adjustPrice(
  oldPrice: number,
  method: PriceAdjustmentMethod,
  value: number,
  rounding: PriceAdjustmentRounding
): number {
  // The percentage is applied as old + old × value / 100, rounded to the
  // column's four decimals before the chosen rounding: 100 × 1.1 is
  // 110.00000000000001 as a float, and a half produced that way must round
  // as the exact half it stands for.
  const raw = method === "percent" ? oldPrice + (oldPrice * value) / 100 : oldPrice + value;
  return roundPrice(round4(raw), rounding);
}

export function priceProblem(newPrice: number): PriceAdjustmentRowProblem | null {
  if (newPrice < 0) return "negative";
  if (newPrice > PRICE_MAX) return "out_of_range";
  return null;
}

// Two prices are the same price when they agree in the column's four
// decimals — "10" and "10.0000" are.
export function samePrice(a: number | string, b: number | string): boolean {
  return round4(Number(a)) === round4(Number(b));
}

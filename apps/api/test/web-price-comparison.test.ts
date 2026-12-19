import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { comparePrice } from "../../web/lib/priceComparison";

// The calculation specification compares the article's prices now with what
// Sätt standardpris / Sätt försäljningspris would write (användarens önskan
// 2026-12-19: "Visa även nuvarande priset så man kan jämföra").

const web = (path: string) => readFileSync(fileURLToPath(new URL(`../../web/${path}`, import.meta.url)), "utf8");

describe("comparePrice", () => {
  it("gives the difference and the percent against the current price", () => {
    expect(comparePrice("36.2000", 38.49174)).toEqual({ current: 36.2, calculated: 38.4917, difference: 2.2917, percent: (2.2917 / 36.2) * 100 });
    const lower = comparePrice("80", 71.3169);
    expect(lower.difference).toBe(-8.6831);
    expect(lower.percent).toBeCloseTo(-10.854, 3);
  });

  it("rounds the calculated figure to four decimals, as the server writes it", () => {
    // 38,49174 is written as 38,4917, so the same current price is no change.
    expect(comparePrice("38.4917", 38.49174)).toMatchObject({ calculated: 38.4917, difference: 0, percent: 0 });
  });

  it("has nothing to compare with when the article has no price, and no percent from 0", () => {
    expect(comparePrice(null, 12.5)).toEqual({ current: null, calculated: 12.5, difference: null, percent: null });
    expect(comparePrice(undefined, 12.5)).toMatchObject({ current: null, difference: null });
    expect(comparePrice("", 12.5)).toMatchObject({ current: null, difference: null });
    expect(comparePrice("0.0000", 12.5)).toEqual({ current: 0, calculated: 12.5, difference: 12.5, percent: null });
  });

  it("is shown above Sätt standardpris and Sätt försäljningspris", () => {
    const spec = web("components/costing/CostSpecification.tsx");
    expect(spec).toContain("comparePrice(detail.articlePrices?.standardCost, figures.manufacturing)");
    expect(spec).toContain("comparePrice(detail.articlePrices?.salesPrice, figures.sales)");
    expect(spec.indexOf("<PriceComparisonTable")).toBeLessThan(spec.indexOf('"Sätt standardpris"'));
    for (const text of ["Nu på artikeln", "Kalkylen", "Skillnad", "Inte satt", "data-label=\"Skillnad\""]) expect(spec).toContain(text);
    expect(web("lib/types.ts")).toContain("articlePrices: { standardCost: string | null; salesPrice: string | null };");
  });
});

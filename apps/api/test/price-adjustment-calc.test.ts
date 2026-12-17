import { describe, expect, it } from "vitest";
import { adjustPrice, priceProblem, roundPrice, samePrice } from "../src/modules/price-adjustment/service/adjust-price.js";

// Prisjustering — the pure price rule behind the preview, the saved rows and
// the stale check.

describe("adjustPrice", () => {
  it("adds a percentage", () => {
    expect(adjustPrice(100, "percent", 5, "none")).toBe(105);
    expect(adjustPrice(100, "percent", 10, "none")).toBe(110);
    expect(adjustPrice(8, "percent", 10, "cent")).toBe(8.8);
    expect(adjustPrice(245.8333, "percent", 3.5, "none")).toBe(254.4375);
    expect(adjustPrice(200, "percent", -25, "none")).toBe(150);
    expect(adjustPrice(50, "percent", -99.99, "none")).toBe(0.005);
    expect(adjustPrice(50, "percent", 1000, "none")).toBe(550);
    expect(adjustPrice(0, "percent", 50, "none")).toBe(0);
  });

  it("adds an amount", () => {
    expect(adjustPrice(10, "amount", 2.5, "none")).toBe(12.5);
    expect(adjustPrice(10, "amount", -2, "none")).toBe(8);
    expect(adjustPrice(0.1, "amount", 0.2, "none")).toBe(0.3);
    expect(adjustPrice(6, "amount", -9, "none")).toBe(-3);
  });

  it("rounds to the chosen step, half away from zero", () => {
    expect(adjustPrice(10.12345, "amount", 0, "none")).toBe(10.1235);
    expect(adjustPrice(2.175, "amount", 0, "cent")).toBe(2.18);
    expect(adjustPrice(8597.755, "amount", 0, "cent")).toBe(8597.76);
    expect(adjustPrice(99.5, "amount", 0, "unit")).toBe(100);
    expect(adjustPrice(99.49, "amount", 0, "unit")).toBe(99);
    expect(adjustPrice(1234, "amount", 0, "ten")).toBe(1230);
    expect(adjustPrice(1235, "amount", 0, "ten")).toBe(1240);
    expect(adjustPrice(4, "amount", 0, "ten")).toBe(0);
    // A float product that is the neighbour of an exact half: 1.005 × 100.
    expect(adjustPrice(100, "percent", 0.5, "unit")).toBe(101);
    expect(adjustPrice(1.15, "percent", 10, "cent")).toBe(1.27);
  });

  it("rounds each price by itself", () => {
    expect([7, 6.5, 6.04].map((p) => adjustPrice(p, "percent", 7, "cent"))).toEqual([7.49, 6.96, 6.46]);
  });
});

describe("roundPrice", () => {
  it("never returns -0", () => {
    expect(Object.is(roundPrice(-0.00001, "cent"), 0)).toBe(true);
    expect(Object.is(roundPrice(-4, "ten"), 0)).toBe(true);
  });
});

describe("priceProblem", () => {
  it("marks a negative or too large price", () => {
    expect(priceProblem(0)).toBeNull();
    expect(priceProblem(12.5)).toBeNull();
    expect(priceProblem(-0.0001)).toBe("negative");
    expect(priceProblem(9999999999.9999)).toBeNull();
    expect(priceProblem(10000000000)).toBe("out_of_range");
  });
});

describe("samePrice", () => {
  it("compares in the column's four decimals", () => {
    expect(samePrice("10.0000", 10)).toBe(true);
    expect(samePrice(0.1 + 0.2, "0.3")).toBe(true);
    expect(samePrice(10, 10.0001)).toBe(false);
    expect(samePrice(10, 10.00004)).toBe(true);
  });
});

describe("the change's value", () => {
  it("is rounded to the four decimals price_adjustments.value keeps", async () => {
    const { previewPriceAdjustmentSchema } = await import("@navet/shared");
    const parsed = previewPriceAdjustmentSchema.parse({ kind: "standard", selection: {}, method: "percent", value: 2.55555, rounding: "none" });
    expect(parsed.value).toBe(2.5556);
    // So a price is computed from the value the card shows.
    expect(adjustPrice(100, "percent", parsed.value, "none")).toBe(102.5556);
  });
});

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { defaultCalculationQuantity } from "../../web/lib/calculationQuantity";

// Antal att förkalkylera on the Kalkyl tab starts at the article's
// Orderkvantitet (användarens önskan 2026-12-19), the same rule as the
// configurator's Kalkylantal.

const web = (path: string) => readFileSync(fileURLToPath(new URL(`../../web/${path}`, import.meta.url)), "utf8");

describe("defaultCalculationQuantity", () => {
  it("is the Orderkvantitet when it is set and above 0", () => {
    expect(defaultCalculationQuantity("50.0000")).toBe(50);
    expect(defaultCalculationQuantity("7.38")).toBe(7.38);
    expect(defaultCalculationQuantity(12)).toBe(12);
  });

  it("is 1 when there is no Orderkvantitet, or it is 0 or not a number", () => {
    expect(defaultCalculationQuantity(null)).toBe(1);
    expect(defaultCalculationQuantity(undefined)).toBe(1);
    expect(defaultCalculationQuantity("")).toBe(1);
    expect(defaultCalculationQuantity("0")).toBe(1);
    expect(defaultCalculationQuantity("-5")).toBe(1);
    expect(defaultCalculationQuantity("abc")).toBe(1);
  });

  it("is what the Kalkyl tab and the configurator start at", () => {
    const kalkyl = web("components/articles/KalkylTab.tsx");
    expect(kalkyl).toContain("useState(() => String(defaultCalculationQuantity(orderQuantity)))");
    expect(kalkyl).not.toContain('useState("1")');
    expect(web("components/articles/ArticleTabs.tsx")).toContain("orderQuantity={article.orderQuantity}");
    expect(web("components/articles/KonfiguratorTab.tsx")).toContain(
      "const calcQuantity = defaultCalculationQuantity(article.orderQuantity);"
    );
  });
});

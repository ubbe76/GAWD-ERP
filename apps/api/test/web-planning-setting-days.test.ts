import { describe, expect, it } from "vitest";
import { updateSystemSettingsSchema } from "@navet/shared";
// The web helper's only import is lib/format.ts, so vitest loads it directly.
import {
  DEFAULT_LEAD_TIME_DECIMALS,
  MAX_PLANNING_SETTING_DAYS,
  QUEUE_TIME_DECIMALS,
  parsePlanningSettingDays,
} from "../../web/lib/planningSettingDays";
import {
  DEFAULT_LEAD_TIME_DECIMALS as API_LEAD_DECIMALS,
  MAX_LEAD_TIME_SETTING_DAYS,
  QUEUE_TIME_DECIMALS as API_QUEUE_DECIMALS,
} from "../src/modules/system/service/plan-settings.js";

// Systeminställningar → Standardledtid (one decimal) and Kötid mellan
// operationer (two, the user 2026-12-14): the field reads what the API takes.
describe("parsePlanningSettingDays", () => {
  const everyTwoDecimals = Array.from({ length: 6001 }, (_, i) => (i / 100).toFixed(2));

  it("has the API's decimals and cap", () => {
    expect([DEFAULT_LEAD_TIME_DECIMALS, QUEUE_TIME_DECIMALS, MAX_PLANNING_SETTING_DAYS]).toEqual([
      API_LEAD_DECIMALS,
      API_QUEUE_DECIMALS,
      MAX_LEAD_TIME_SETTING_DAYS,
    ]);
  });

  it("takes every two-decimal queue time 0–60, with a point or a comma — and the API takes it too", () => {
    // 0,29 × 100 is 28.999999999999996: a check by multiplying refused 573 of them.
    for (const text of everyTwoDecimals) {
      const days = parsePlanningSettingDays(text, false, QUEUE_TIME_DECIMALS);
      expect(days).toBe(Number(text));
      expect(parsePlanningSettingDays(text.replace(".", ","), false, QUEUE_TIME_DECIMALS)).toBe(days);
      expect(updateSystemSettingsSchema.safeParse({ planningQueueTimeDays: days }).success).toBe(true);
    }
  });

  it("refuses a third decimal, out of range, blank, text and the browser's bad input", () => {
    for (const text of ["0,125", "1.005", "60.01", "-0.01", "", "  ", "abc", "1,2,3"]) {
      expect(parsePlanningSettingDays(text, false, QUEUE_TIME_DECIMALS)).toBeNull();
    }
    expect(parsePlanningSettingDays("1", true, QUEUE_TIME_DECIMALS)).toBeNull();
    expect(parsePlanningSettingDays(" 0,25 ", false, QUEUE_TIME_DECIMALS)).toBe(0.25);
  });

  it("keeps the Standardledtid at one decimal, like the API", () => {
    expect(parsePlanningSettingDays("2,5", false, DEFAULT_LEAD_TIME_DECIMALS)).toBe(2.5);
    expect(parsePlanningSettingDays("2,25", false, DEFAULT_LEAD_TIME_DECIMALS)).toBeNull();
    expect(updateSystemSettingsSchema.safeParse({ planningDefaultLeadTimeDays: 2.25 }).success).toBe(false);
    for (let i = 0; i <= 600; i++) {
      const text = (i / 10).toFixed(1);
      expect(parsePlanningSettingDays(text, false, DEFAULT_LEAD_TIME_DECIMALS)).toBe(Number(text));
    }
  });

  it("the settings page reads the fields through it", async () => {
    const { readFileSync } = await import("node:fs");
    const source = readFileSync(new URL("../../web/components/system/SettingsForm.tsx", import.meta.url), "utf8");
    expect(source).toMatch(/parsePlanningSettingDays\(defaultLeadTimeDays, badInput, DEFAULT_LEAD_TIME_DECIMALS\)/);
    expect(source).toMatch(/parsePlanningSettingDays\(queueTimeDays, badInput, QUEUE_TIME_DECIMALS\)/);
  });
});

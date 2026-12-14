import { roundToDecimals } from "./format";

// Standardledtid and Kötid mellan operationer (Systeminställningar): 0–60
// working days, the Standardledtid with at most one decimal (like a
// resource's Kötid (dagar)) and the queue time with two (the user
// 2026-12-14). The server's rule: packages/shared system.ts and the API's
// plan-settings.ts.
export const MAX_PLANNING_SETTING_DAYS = 60;
export const DEFAULT_LEAD_TIME_DECIMALS = 1;
export const QUEUE_TIME_DECIMALS = 2;

// The field's text (comma or point) as days, or null when it isn't a number
// in range with at most `decimals` decimals. The decimals are checked with
// roundToDecimals, never `Math.round(x * 100) === x * 100`: 0.29 × 100 is
// 28.999999999999996 in binary, and 573 of the two-decimal values 0–60
// would be refused.
export function parsePlanningSettingDays(raw: string, badInput: boolean, decimals: number): number | null {
  const trimmed = raw.trim().replace(",", ".");
  const days = trimmed === "" ? NaN : Number(trimmed);
  if (badInput || !Number.isFinite(days) || days < 0 || days > MAX_PLANNING_SETTING_DAYS) return null;
  if (roundToDecimals(days, decimals) !== days) return null;
  return days;
}

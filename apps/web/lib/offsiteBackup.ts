import { formatStockholmDate, formatStockholmDateTime } from "./date";
import type { OffsiteBackupStatus } from "./types";

// System → Säkerhetskopiering, Utanför servern: the state under the warnings,
// in words. What is wrong, and what to do about it, comes ready-made from the
// API (findings); nothing here judges, and nothing here says it once more.

type Status = OffsiteBackupStatus;

// "Fungerar" beside the heading. Not when a target's latest attempt failed,
// although gawd waits two days with the warning: the row below says so.
export const offsiteWorks = (status: Status): boolean =>
  status.mode === "script" && status.findings.length === 0 && status.targets.every((t) => t.error === null);

// A target's latest attempt, when something went wrong and no warning says it.
export function attemptText(target: Status["targets"][number], findings: Status["findings"]): string | null {
  if (target.error === null || findings.some((f) => [`target:${target.name}`, `month:${target.name}`].includes(f.key))) return null;
  return `Vid senaste försöket, ${formatStockholmDateTime(target.lastAttemptAt)}: ${sentence(target.error)}`;
}

export const copyText = (target: Status["targets"][number]): string =>
  target.lastCopyAt === null ? "Ingen än" : formatStockholmDateTime(target.lastCopyAt);

// The value and the line under it. A failed test's own words are in its warning.
export function testText(test: Status["test"]): { value: string; more: string | null } {
  if (test === null) return { value: "Inte gjort än", more: "Den 1:a varje månad klockan 05 läser gawd in den senaste kopian på prov." };
  const at = formatStockholmDateTime(test.at);
  return test.ok ? { value: `${at}, godkänt`, more: test.text || null } : { value: `${at}, inte godkänt`, more: null };
}

// null when the script could not read its own settings.
export function keptText(keep: Status["keep"]): string | null {
  if (keep === null) return null;
  const { days, months } = keep;
  return `${days} ${days === 1 ? "dag" : "dagar"}, ${months} ${months === 1 ? "månad" : "månader"} och ett årsarkiv per stängt år`;
}

// A closed fiscal year: when its archive was made, and which storages lack it.
export function yearText(year: Status["years"][number]): string {
  if (year.archivedAt === null) return "inte gjort än";
  const made = `gjort ${formatStockholmDate(year.archivedAt)}`;
  return year.missingOn.length === 0 ? made : `${made}, men inte på ${year.missingOn.join(", ")}`;
}

const sentence = (text: string): string => (/[.!?…]$/.test(text) ? text : `${text}.`);

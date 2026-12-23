// The cells of the grunddata files (registers.ts, materials.ts): what a cell
// may say, how it is read and how the stored value is written back. ONE
// description per column gives the import its parser, the export its cell and
// the write its comparison. Pure.
import { z } from "zod";
import { numericMax, plainDecimal, roundToDecimals } from "@navet/shared";
import { normalizeDay, normalizeDecimal } from "./csv.js";
import { normalizeHeader } from "./import.service.js";

// The stored value of a column: a numeric as a number, a reference as the
// referenced row's id, a set of references as their ids.
export type RegisterValue = string | number | boolean | null | readonly string[];

export interface RegisterLookupEntry {
  id: string;
  /** What the file writes: the code, the number, the series' name. */
  code: string;
  /** Another text that names the same row (a number series' key). */
  alias?: string;
  name?: string | null;
  active?: boolean;
}
export type RegisterLookups = Record<string, readonly RegisterLookupEntry[]>;

export type RegisterCell =
  | { kind: "text"; max: number; pattern?: { regex: RegExp; error: string } }
  | { kind: "email"; max: number }
  | { kind: "boolean" }
  // numeric(p, s): 0 or more (or more than 0), at most `max`.
  | { kind: "decimal"; precision: number; scale: number; max?: number; positive?: true; percent?: true; allowed?: readonly number[] }
  // Hours with decimals (38,25) or as h:mm (38:15).
  | { kind: "hours"; max: number }
  // Whole minutes, or as h:mm.
  | { kind: "minutes"; max: number }
  | { kind: "choice"; choices: readonly { value: string; label: string; words?: readonly string[] }[] }
  | { kind: "day" }
  // A row of another register, named by its code: "<missing> X finns inte".
  // `hint` says where it is made when no import file can make it.
  | { kind: "reference"; lookup: string; missing: string; hint?: string }
  | { kind: "references"; lookup: string; missing: string };

export type CellReading = { value: RegisterValue; warning?: string } | { error: string };

const YES = new Set(["ja", "1", "true", "x", "yes", "aktiv"]);
const NO = new Set(["nej", "0", "false", "no", "inaktiv"]);
const emailSchema = z.string().email();

// "38:15", "1:12", and "38:15:00" as a spreadsheet writes it.
function clockMinutes(text: string): number | null {
  const match = /^(\d{1,3}):([0-5]\d)(?::00)?$/.exec(text.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

const number = (value: number) => plainDecimal(value).replace(".", ",");

// The row a text names: its exact code first, then its alias, then both
// without case — and only when that names ONE row.
export function findByCode<T extends { code: string; alias?: string }>(rows: readonly T[], text: string): T | "ambiguous" | null {
  const key = text.toLowerCase();
  const attempts: ((row: T) => boolean)[] = [
    (row) => row.code === text,
    (row) => row.alias === text,
    (row) => row.code.toLowerCase() === key || row.alias?.toLowerCase() === key,
  ];
  for (const names of attempts) {
    const found = rows.filter(names);
    if (found.length > 0) return found.length === 1 ? found[0]! : "ambiguous";
  }
  return null;
}

// A filled cell (trimmed, never ""). `label` is the column's heading.
export function readRegisterCell(cell: RegisterCell, raw: string, label: string, lookups: RegisterLookups): CellReading {
  const invalid = (hint: string): CellReading => ({ error: `Ogiltigt värde '${raw}' i '${label}' — ${hint}` });
  const tooLong = (max: number): CellReading => ({ error: `Fältet '${label}' är för långt (max ${max} tecken)` });
  const reference = (lookup: string, missing: string, text: string, hint?: string): { id: string } | { error: string } => {
    const found = findByCode(lookups[lookup] ?? [], text);
    if (found === null) return { error: `${missing} ${text} finns inte${hint ? ` — ${hint}` : ""}` };
    if (found === "ambiguous") return { error: `${missing} ${text} är inte entydig — skriv den exakt som i registret` };
    return { id: found.id };
  };
  switch (cell.kind) {
    case "text":
      if (raw.length > cell.max) return tooLong(cell.max);
      if (cell.pattern && !cell.pattern.regex.test(raw)) return invalid(cell.pattern.error);
      return { value: raw };
    case "email":
      if (raw.length > cell.max) return tooLong(cell.max);
      return emailSchema.safeParse(raw).success ? { value: raw } : invalid("ange en giltig e-postadress");
    case "boolean": {
      const word = raw.toLowerCase();
      if (YES.has(word)) return { value: true };
      if (NO.has(word)) return { value: false };
      return invalid("ange Ja eller Nej");
    }
    case "decimal": {
      const parsed = normalizeDecimal(cell.percent ? raw.replace(/%\s*$/, "") : raw);
      if (parsed === null) return invalid("ange ett tal");
      const value = roundToDecimals(parsed, cell.scale);
      if (cell.allowed) return cell.allowed.includes(parsed) ? { value: parsed } : invalid(`ange ${cell.allowed.map(number).join(", ")}`);
      if (parsed < 0) return invalid("ange ett tal som är 0 eller mer");
      if (cell.positive && value <= 0) return invalid("ange ett tal större än 0");
      const max = cell.max ?? numericMax(cell.precision, cell.scale);
      if (value > max) return invalid(`ange högst ${number(max)}`);
      return value === parsed ? { value } : { value, warning: `'${label}' avrundas till ${number(value)}` };
    }
    case "hours": {
      const minutes = clockMinutes(raw);
      const parsed = minutes === null ? normalizeDecimal(raw) : minutes / 60;
      if (parsed === null || parsed < 0) return invalid("ange timmar som 38,25 eller 38:15");
      const value = roundToDecimals(parsed, 2);
      if (value > cell.max) return invalid(`ange högst ${cell.max} timmar`);
      return value === parsed || minutes !== null ? { value } : { value, warning: `'${label}' avrundas till ${number(value)}` };
    }
    case "minutes": {
      const value = clockMinutes(raw) ?? normalizeDecimal(raw);
      if (value === null || value < 0 || !Number.isInteger(value)) return invalid("ange hela minuter, till exempel 72 eller 1:12");
      return value > cell.max ? invalid(`ange högst ${cell.max} minuter`) : { value };
    }
    case "choice": {
      const word = normalizeHeader(raw);
      const found = cell.choices.find((choice) => [choice.label, choice.value, ...(choice.words ?? [])].some((w) => normalizeHeader(w) === word));
      return found ? { value: found.value } : invalid(`ange ${cell.choices.map((choice) => choice.label).join(" eller ")}`);
    }
    case "day": {
      const day = normalizeDay(raw);
      return day === null ? invalid("ange ett datum som ÅÅÅÅ-MM-DD") : { value: day };
    }
    case "reference": {
      const found = reference(cell.lookup, cell.missing, raw, cell.hint);
      return "error" in found ? found : { value: found.id };
    }
    case "references": {
      const ids: string[] = [];
      for (const part of raw.split(/[,;\n]/).map((text) => text.trim())) {
        if (part === "") continue;
        const found = reference(cell.lookup, cell.missing, part);
        if ("error" in found) return found;
        if (!ids.includes(found.id)) ids.push(found.id);
      }
      return ids.length === 0 ? invalid("ange minst ett nummer") : { value: ids };
    }
  }
}

// The same value as the column stores it — a set regardless of its order.
export function sameRegisterValue(a: RegisterValue | undefined, b: RegisterValue | undefined): boolean {
  const left = a ?? null;
  const right = b ?? null;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((id) => (right as readonly string[]).includes(id as string));
  }
  return left === right;
}

// The cell the import reads back as the stored value. A reference that is
// gone from its register is left out (an empty cell changes nothing).
export function writeRegisterCell(cell: RegisterCell, value: RegisterValue | undefined, lookups: RegisterLookups): string | number | null {
  if (value === null || value === undefined) return null;
  switch (cell.kind) {
    case "boolean":
      return value ? "Ja" : "Nej";
    case "choice":
      return cell.choices.find((choice) => choice.value === value)?.label ?? null;
    case "reference":
      return (lookups[cell.lookup] ?? []).find((row) => row.id === value)?.code ?? null;
    case "references": {
      const codes = (lookups[cell.lookup] ?? []).filter((row) => (value as readonly string[]).includes(row.id)).map((row) => row.code);
      return codes.length === 0 ? null : codes.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join(", ");
    }
    default:
      return typeof value === "number" ? value : String(value);
  }
}

export const isNumericCell = (cell: RegisterCell): boolean => cell.kind === "decimal" || cell.kind === "hours" || cell.kind === "minutes";

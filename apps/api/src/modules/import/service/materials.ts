// The material register as an import file (steg 3). A material has no code:
// the benämning is the key — as in the article file's Material column — and
// two materials may share it. Then the materialnummer tells them apart, in
// the register and between the file's own rows; a row that still fits
// several is only accepted when it changes nothing in one of them.
//
// The writes go through the material module's own repository (edited_fields
// on a material from gawds materiallista, the audit), see
// repository/registers.ts. Pure.
import {
  materialDesignationsSchema,
  type MaterialDesignation,
} from "@navet/shared";
import { materialKey } from "./article-profile-cells.js";
import { REGISTER_FIELD_HELP } from "./field-help-registers.js";
import type { ImportExportBlock } from "./import-export.js";
import {
  resolveColumns,
  skippedRow,
  suggestMapping,
  summarize,
  type ImportRowResult,
  type ImportSummary,
} from "./import.service.js";
import { readRegisterCell, writeRegisterCell, type RegisterCell } from "./register-cells.js";
import { registerHeaderAliases } from "./registers.js";
import { rowNumberOf, type ImportPlanInput } from "./plan-input.js";

export interface MaterialValues {
  name: string;
  materialNumber: string | null;
  standardCode: string | null;
  designations: MaterialDesignation[];
  category: string | null;
  physicalDensity: number | null;
  tradeDensity: number | null;
  active: boolean;
}
export interface MaterialRecord extends MaterialValues {
  id: string;
}
export type MaterialPatch = Partial<Omit<MaterialValues, "name">>;

const DENSITY: RegisterCell = { kind: "decimal", precision: 8, scale: 4, positive: true };
const CELLS: Record<Exclude<keyof MaterialValues, "name" | "designations">, RegisterCell> = {
  materialNumber: { kind: "text", max: 20 },
  standardCode: { kind: "text", max: 50 },
  category: { kind: "text", max: 50 },
  physicalDensity: DENSITY,
  tradeDensity: DENSITY,
  active: { kind: "boolean" },
};
export const MATERIAL_NUMERIC_FIELDS: ReadonlySet<string> = new Set(["physicalDensity", "tradeDensity"]);

export const MATERIAL_HEADER_ALIASES: Record<string, readonly string[]> = {
  name: ["material", "namn"],
  materialNumber: ["wnr", "wnummer"],
  standardCode: [],
  designations: ["beteckningar"],
  category: ["materialkategori"],
  physicalDensity: ["densitet", "fysiskdensitet"],
  tradeDensity: ["handelsdensitet"],
  active: ["status"],
};

export function suggestMaterialMapping(headers: string[]): Record<string, string | null> {
  return suggestMapping(headers, registerHeaderAliases("materials", MATERIAL_HEADER_ALIASES));
}

// "AISI 304; SS 2333": the standard is the first word. A standard of several
// words is written with a colon ("DIN EN: 1.4301").
export function parseDesignationsCell(raw: string): { value: MaterialDesignation[] } | { error: string } {
  const list: MaterialDesignation[] = [];
  const tooLong = (what: string, text: string, max: number) =>
    text.length > max ? { error: `${what} '${text}' i 'Andra beteckningar' är för lång (max ${max} tecken)` } : null;
  for (const part of raw.split(/[;\n]/).map((text) => text.trim())) {
    if (part === "") continue;
    const match = /^([^:]+):\s*(.+)$/.exec(part) ?? /^(\S+)\s+(.+)$/.exec(part);
    if (!match) return { error: `Ogiltig beteckning '${part}' i 'Andra beteckningar' — skriv standarden först, till exempel AISI 304` };
    const standard = match[1]!.trim();
    const designation = match[2]!.trim();
    const problem = tooLong("Standarden", standard, 20) ?? tooLong("Beteckningen", designation, 50);
    if (problem) return problem;
    list.push({ standard, designation });
  }
  const parsed = materialDesignationsSchema.safeParse(list);
  if (!parsed.success) return { error: `Ogiltigt värde i 'Andra beteckningar' — ${parsed.error.issues[0]?.message ?? "kontrollera beteckningarna"}` };
  return { value: parsed.data };
}

const sameDesignations = (a: readonly MaterialDesignation[], b: readonly MaterialDesignation[]) =>
  a.length === b.length && a.every((d, i) => d.standard === b[i]!.standard && d.designation === b[i]!.designation);

// Left out (an empty cell changes nothing) when the text would not read back
// as the same list.
export function designationsCell(designations: readonly MaterialDesignation[]): string | null {
  if (designations.length === 0) return null;
  const text = designations.map((d) => (/[\s]/.test(d.standard) ? `${d.standard}: ${d.designation}` : `${d.standard} ${d.designation}`)).join("; ");
  const back = parseDesignationsCell(text);
  return "value" in back && sameDesignations(back.value, designations) ? text : null;
}

export function sameMaterialValue(field: keyof MaterialPatch, a: MaterialValues, patch: MaterialPatch): boolean {
  const value = patch[field];
  if (value === undefined) return true;
  return field === "designations" ? sameDesignations(a.designations, patch.designations!) : a[field] === value;
}

const matches = (record: MaterialValues, patch: MaterialPatch) =>
  (Object.keys(patch) as (keyof MaterialPatch)[]).every((field) => sameMaterialValue(field, record, patch));

export interface MaterialImportDeps {
  materialRecords(): Promise<MaterialRecord[]>;
}

export interface MaterialImportPlan {
  rows: ImportRowResult[];
  summary: ImportSummary;
  willCreate: { units: string[]; articleGroups: string[] };
  creates: ({ name: string } & MaterialPatch)[];
  updates: { id: string; name: string; patch: MaterialPatch }[];
  hasErrors: boolean;
}

const numberKey = (text: string | null | undefined) => (text ?? "").trim().toLowerCase();

export async function planMaterialImport(input: ImportPlanInput, deps: MaterialImportDeps): Promise<MaterialImportPlan> {
  const help = REGISTER_FIELD_HELP.materials;
  const labelOf = (field: string) => help.find((h) => h.field === field)!.header;
  const columns = resolveColumns(input.mapping, help.map((h) => h.field), ["name"]);
  const records = input.rows.map((cells) => {
    const record: Record<string, string> = {};
    columns.forEach((field, i) => {
      if (field) record[field] = (cells[i] ?? "").trim();
    });
    return record;
  });

  const existing = await deps.materialRecords();
  const byName = new Map<string, MaterialRecord[]>();
  for (const material of existing) byName.set(materialKey(material.name), [...(byName.get(materialKey(material.name)) ?? []), material]);
  const byNumber = new Map(existing.flatMap((m) => (m.materialNumber ? [[numberKey(m.materialNumber), m] as const] : [])));
  // The numbers the file gives each benämning, "" for a row without one.
  const inFile = new Map<string, string[]>();
  for (const record of records) {
    const key = materialKey(record["name"] ?? "");
    inFile.set(key, [...(inFile.get(key) ?? []), numberKey(record["materialNumber"])]);
  }

  const rows: ImportRowResult[] = [];
  const creates: MaterialImportPlan["creates"] = [];
  const updates: MaterialImportPlan["updates"] = [];
  const usedIds = new Map<string, number>();
  const newKeys = new Map<string, number>();

  records.forEach((record, index) => {
    const rowNumber = rowNumberOf(input, index);
    const errors: string[] = [];
    const warnings: string[] = [];
    const name = record["name"] ?? "";
    if (name === "") {
      rows.push({ rowNumber, action: "create", errors: ["Benämning saknas"], warnings, values: record });
      return;
    }
    if (name.length > 100) errors.push("Fältet 'Benämning' är för långt (max 100 tecken)");

    const patch: MaterialPatch = {};
    for (const [field, cell] of Object.entries(CELLS) as [keyof typeof CELLS, RegisterCell][]) {
      const raw = record[field] ?? "";
      if (raw === "") continue;
      const reading = readRegisterCell(cell, raw, labelOf(field), {});
      if ("error" in reading) errors.push(reading.error);
      else {
        Object.assign(patch, { [field]: reading.value });
        if (reading.warning) warnings.push(reading.warning);
      }
    }
    if (record["designations"]) {
      const reading = parseDesignationsCell(record["designations"]);
      if ("error" in reading) errors.push(reading.error);
      else patch.designations = reading.value;
    }

    // Which material is it?
    const candidates = byName.get(materialKey(name)) ?? [];
    const number = numberKey(record["materialNumber"]);
    const numbers = inFile.get(materialKey(name))!;
    let found: MaterialRecord | null = null;
    // The only one of its name, and the only row about it: this row alone, or
    // the one row without a number when no other row gives the material's.
    const only =
      candidates.length === 1 &&
      (numbers.length === 1 ||
        (number === "" && numbers.filter((n) => n === "").length === 1 && !numbers.includes(numberKey(candidates[0]!.materialNumber) || "\u0000")));
    if (only) {
      found = candidates[0]!;
    } else if (candidates.length > 0) {
      const same = candidates.filter((material) => numberKey(material.materialNumber) === number);
      found = same.length === 1 ? same[0]! : (same.find((material) => !usedIds.has(material.id) && matches(material, patch)) ?? null);
      if (!found && (same.length > 1 || number === "")) {
        errors.push(
          same.length > 1
            ? `Flera material heter ${name} och har samma materialnummer — ändra dem på materialkortet`
            : candidates.length > 1
              ? `Flera material heter ${name} — ange materialnumret`
              : `${name} står på flera rader i filen — ange materialnumret på varje rad`
        );
      }
    }

    const action = found ? "update" : "create";
    const first = found ? usedIds.get(found.id) : newKeys.get(`${materialKey(name)}\u0000${number}`);
    if (first !== undefined) errors.push(`Materialet ${name} står redan på rad ${first} i filen`);
    else if (found) usedIds.set(found.id, rowNumber);
    else newKeys.set(`${materialKey(name)}\u0000${number}`, rowNumber);

    if (found && errors.length === 0 && input.skipExisting) {
      rows.push(skippedRow(rowNumber, `Materialet ${name} finns redan i registret`, record));
      return;
    }
    const other = number === "" ? undefined : byNumber.get(number);
    if (other && other.id !== found?.id && materialKey(other.name) !== materialKey(name)) {
      warnings.push(`Materialnummer ${record["materialNumber"]} finns också på ${other.name}`);
    }

    rows.push({ rowNumber, action, errors, warnings, values: record });
    if (errors.length > 0) return;
    if (found) updates.push({ id: found.id, name: found.name, patch });
    else creates.push({ name, ...patch });
  });

  return {
    rows,
    summary: summarize(rows),
    willCreate: { units: [], articleGroups: [] },
    creates,
    updates,
    hasErrors: rows.some((row) => row.errors.length > 0),
  };
}

// In the order given (the read's: benämning, then the oldest first), so a
// new material with a benämning that exists comes after the others.
export function materialExportBlocks(records: readonly MaterialRecord[], activeOnly: boolean): ImportExportBlock[] {
  return records
    .filter((record) => !activeOnly || record.active)
    .map((record) => [
      {
        name: record.name,
        ...Object.fromEntries(Object.entries(CELLS).map(([field, cell]) => [field, writeRegisterCell(cell, record[field as keyof typeof CELLS], {})])),
        designations: designationsCell(record.designations),
      },
    ]);
}

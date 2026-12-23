// The registers keyed on a code, as import files (steg 3): enheter,
// artikelkoder, kollityper, villkor, speditörer, orsaker, varugrupper,
// kostnadsställen, projekt and the employees. ONE table (REGISTER_SPECS)
// says which columns a register has and what each cell may hold; from it
// come the planner, the export's cells (registerExportBlocks) and the write
// (repository/registers.ts) — so the three cannot drift apart. What a
// register demands beyond its cells is its `check`: the card's rule, asked
// about the merged record here and again under the locks at the commit.
//
// The columns' headings and texts are field-help-registers.ts. The materials
// have rules of their own (materials.ts).
//
// Pure. normalizeHeader is only called inside functions — import.service.ts
// imports this file.
import { REGISTER_FIELD_HELP, type RegisterHelpEntity } from "./field-help-registers.js";
import type { ImportExportBlock, ImportExportCells } from "./import-export.js";
import {
  normalizeHeader,
  resolveColumns,
  skippedRow,
  suggestMapping,
  summarize,
  type ImportRowResult,
  type ImportSummary,
} from "./import.service.js";
import {
  findByCode,
  isNumericCell,
  readRegisterCell,
  writeRegisterCell,
  type RegisterCell,
  type RegisterLookups,
  type RegisterValue,
} from "./register-cells.js";
import { rowNumberOf, type ImportPlanInput } from "./plan-input.js";

export type RegisterEntity = Exclude<RegisterHelpEntity, "materials">;

// A record as the reads give it: the values under the import fields' names.
export interface RegisterRecord {
  id: string;
  code: string;
  values: Record<string, RegisterValue>;
  /** Why the record may not be written (an anonymized employee); also left out of the export. */
  locked?: string;
}

export interface RegisterCheck {
  merged: Record<string, RegisterValue>;
  existing: RegisterRecord | null;
  patch: Record<string, RegisterValue>;
  lookups: RegisterLookups;
}

export interface RegisterSpec {
  keyField: string;
  /** The key's own headings: what tells the file from every other (detect-registers.ts). */
  keyHeadings: readonly string[];
  /** Definite form for messages: "Enheten". */
  noun: string;
  codeMax: number;
  codePattern?: { regex: RegExp; error: string };
  /** The card stores the code in capitals. */
  codeUpperCase?: true;
  nameMax: number;
  /** The database holds the name unique. */
  uniqueName: boolean;
  /** A new record must be named by the file; otherwise it is named after its code. */
  nameRequired?: true;
  cells: Record<string, RegisterCell>;
  aliases: Record<string, readonly string[]>;
  check?: (input: RegisterCheck) => string[];
}

const TEXT = (max: number): RegisterCell => ({ kind: "text", max });
const BOOL: RegisterCell = { kind: "boolean" };
const NAME_ALIASES = ["benamning", "namn"];
const NAME_EN_ALIASES = ["benamningengelska", "engelska", "benamningen"];
const REASON_CODE = { regex: /^[A-Z0-9]{1,10}$/, error: "bara bokstäverna A–Z och siffror, högst 10 tecken" };
const PERCENT: RegisterCell = { kind: "decimal", precision: 6, scale: 2, max: 1000, percent: true };
const MEASURE: RegisterCell = { kind: "decimal", precision: 10, scale: 2 };

const simple = (keyHeading: string, noun: string, cells: Record<string, RegisterCell> = {}, aliases: Record<string, readonly string[]> = {}): RegisterSpec => ({
  keyField: "code",
  keyHeadings: [keyHeading],
  noun,
  codeMax: 20,
  nameMax: 100,
  uniqueName: true,
  cells: { name: TEXT(100), ...cells },
  aliases: { code: ["kod"], name: NAME_ALIASES, ...aliases },
});

export const REGISTER_SPECS: Record<RegisterEntity, RegisterSpec> = {
  units: simple("enhetskod", "Enheten", { codeEn: TEXT(20) }, { codeEn: ["engelskkod", "kodengelska"] }),
  articleCodes: simple("artikelkod", "Artikelkoden", { description: TEXT(300) }),
  packageTypes: simple(
    "kollitypskod",
    "Kollitypen",
    {
      parcelKind: {
        kind: "choice",
        choices: [
          { value: "package", label: "Paket" },
          { value: "pallet", label: "Pall" },
        ],
      },
      lengthMm: MEASURE,
      widthMm: MEASURE,
      heightMm: MEASURE,
      tareWeight: { kind: "decimal", precision: 12, scale: 3 },
      loadingMeters: { kind: "decimal", precision: 8, scale: 2 },
      stackable: BOOL,
    },
    { code: ["kod", "kollityp"], lengthMm: ["langd"], widthMm: ["bredd"], heightMm: ["hojd"], tareWeight: ["egenvikt"] }
  ),
  deliveryTerms: simple(
    "leveransvillkorskod",
    "Leveransvillkoret",
    { nameEn: TEXT(100), description: TEXT(300) },
    { nameEn: NAME_EN_ALIASES, description: ["beskrivning"] }
  ),
  paymentTerms: simple("betalningsvillkorskod", "Betalningsvillkoret", { nameEn: TEXT(100) }, { nameEn: NAME_EN_ALIASES }),
  carriers: simple("speditorskod", "Speditören"),
  quoteLossReasons: {
    ...simple("forlustorsakskod", "Förlustorsaken", { active: BOOL }, { active: ["status"] }),
    codeMax: 10,
    codePattern: REASON_CODE,
    codeUpperCase: true,
  },
  deviationReasons: {
    ...simple(
      "kvalitetsorsakskod",
      "Kvalitetsorsaken",
      { nameEn: TEXT(100), appliesCustomer: BOOL, appliesSupplier: BOOL, appliesInternal: BOOL, appliesScrap: BOOL, active: BOOL },
      {
        nameEn: NAME_EN_ALIASES,
        appliesCustomer: ["kund"],
        appliesSupplier: ["leverantor"],
        appliesInternal: ["intern", "internt"],
        appliesScrap: ["kassation"],
        active: ["status"],
      }
    ),
    codeMax: 10,
    codePattern: REASON_CODE,
    codeUpperCase: true,
    check: ({ merged }) =>
      merged["appliesCustomer"] || merged["appliesSupplier"] || merged["appliesInternal"] || merged["appliesScrap"]
        ? []
        : ["Orsaken måste gälla minst ett av kund, leverantör, internt och kassation"],
  },
  articleGroups: {
    ...simple(
      "varugruppskod",
      "Varugruppen",
      {
        description: TEXT(500),
        vatRate: { kind: "decimal", precision: 5, scale: 2, percent: true, allowed: [25, 12, 6, 0] },
        numberSeries: { kind: "reference", lookup: "numberSeries", missing: "Artikelnummerserien", hint: "lägg upp den under System → Nummerserier först" },
        costCenterCode: { kind: "reference", lookup: "costCenters", missing: "Kostnadsstället" },
        generalMarkupPercent: PERCENT,
        materialMarkupPercent: PERCENT,
      },
      {
        vatRate: ["momssats", "moms"],
        costCenterCode: ["kostnadsstalleskod", "kostnadsstalleforval"],
        generalMarkupPercent: ["generelltpaslag"],
        materialMarkupPercent: ["materialpaslag"],
      }
    ),
    codeMax: 4,
    codePattern: { regex: /^\d{1,4}$/, error: "1–4 siffror" },
    // The card's rule: an inactive kostnadsställe may stay, not be chosen.
    check: ({ patch, existing, lookups }) => {
      const chosen = patch["costCenterCode"];
      if (chosen === undefined || chosen === existing?.values["costCenterCode"]) return [];
      const costCenter = (lookups["costCenters"] ?? []).find((row) => row.id === chosen);
      return costCenter && costCenter.active === false ? [`Kostnadsstället ${costCenter.code} är inaktivt och kan inte väljas`] : [];
    },
  },
  costCenters: {
    ...simple("kostnadsstallekod", "Kostnadsstället", { active: BOOL }, { code: ["kod", "kostnadsstalle"], active: ["status"] }),
    uniqueName: false,
  },
  projects: {
    ...simple(
      "projektkod",
      "Projektet",
      {
        customerNumber: { kind: "reference", lookup: "customers", missing: "Kunden" },
        startDate: { kind: "day" },
        endDate: { kind: "day" },
        status: {
          kind: "choice",
          choices: [
            { value: "open", label: "Öppet", words: ["Öppen"] },
            { value: "closed", label: "Stängt", words: ["Stängd"] },
          ],
        },
        active: BOOL,
      },
      {
        code: ["kod", "projekt", "projektnummer"],
        customerNumber: ["kundnr", "kund"],
        startDate: ["start"],
        endDate: ["slut"],
      }
    ),
    uniqueName: false,
    check: ({ merged }) => {
      const start = merged["startDate"];
      const end = merged["endDate"];
      return typeof start === "string" && typeof end === "string" && end < start ? [`Slutdatumet ${end} är före startdatumet ${start}`] : [];
    },
  },
  employees: {
    keyField: "employeeNumber",
    keyHeadings: ["anstallningsnummer", "anstallningsnr", "anstallningnr", "anstnr"],
    noun: "Den anställda",
    codeMax: 50,
    nameMax: 255,
    uniqueName: false,
    nameRequired: true,
    cells: {
      name: TEXT(255),
      active: BOOL,
      phone: TEXT(50),
      email: { kind: "email", max: 255 },
      address: TEXT(255),
      postalCode: TEXT(20),
      city: TEXT(100),
      workCenterCodes: { kind: "references", lookup: "workCenters", missing: "Resursen" },
      personalIdentityNumber: {
        kind: "text",
        max: 13,
        pattern: { regex: /^\d{6,8}-?\d{4}$/, error: "ange ÅÅMMDD-XXXX eller ÅÅÅÅMMDD-XXXX" },
      },
      employedFrom: { kind: "day" },
      employedTo: { kind: "day" },
      employmentType: {
        kind: "choice",
        choices: [
          { value: "hourly", label: "Timlön", words: ["Timanställd"] },
          { value: "monthly", label: "Månadslön", words: ["Månadsanställd"] },
        ],
      },
      wage: { kind: "decimal", precision: 10, scale: 2 },
      weeklyHours: { kind: "hours", max: 168 },
      overtimeCompensation: {
        kind: "choice",
        choices: [
          { value: "payout", label: "Utbetalning" },
          { value: "comp", label: "Komptid", words: ["Komp"] },
        ],
      },
      weekScheduleCode: { kind: "reference", lookup: "weekSchedules", missing: "Veckoschemat", hint: "lägg upp det under Tillverkning → Scheman först" },
      atfMode: {
        kind: "choice",
        choices: [
          { value: "bank", label: "Tidbank" },
          { value: "weekly", label: "Veckouttag" },
        ],
      },
      atfMinutesPerWeek: { kind: "minutes", max: 600 },
      atfStartDate: { kind: "day" },
    },
    aliases: {
      employeeNumber: ["anstallningsnr", "anstallningnr", "anstnr", "nummer"],
      name: ["namn"],
      active: ["status"],
      phone: ["telefonnummer", "mobiltelefon", "mobil"],
      email: ["epostadress", "mail"],
      address: ["gatuadress"],
      postalCode: ["postnr"],
      city: ["postort", "stad"],
      workCenterCodes: ["stationer", "resurser"],
      personalIdentityNumber: ["personnr"],
      employedFrom: ["anstallningsdatum", "startdatum"],
      employedTo: ["slutdatum"],
      wage: ["lon", "manadslonkr", "timlonkr"],
      weeklyHours: ["veckoarbetstid", "timmarpervecka"],
      weekScheduleCode: ["veckoschema"],
      atfMode: ["uttagslage"],
      atfMinutesPerWeek: ["atfpervecka"],
      atfStartDate: ["intjaningfran"],
    },
  },
};

export const REGISTER_ENTITIES = Object.keys(REGISTER_SPECS) as RegisterEntity[];
export const isRegisterEntity = (entity: string): entity is RegisterEntity => Object.hasOwn(REGISTER_SPECS, entity);

export const registerImportFields = (entity: RegisterHelpEntity): string[] => REGISTER_FIELD_HELP[entity].map((help) => help.field);

// Heading -> field: the template's own headings, and the spec's.
export function registerHeaderAliases(entity: RegisterHelpEntity, extra: Record<string, readonly string[]>): Record<string, string> {
  const aliases: Record<string, string> = {};
  for (const [field, headings] of Object.entries(extra)) for (const heading of headings) aliases[heading] = field;
  for (const help of REGISTER_FIELD_HELP[entity]) aliases[normalizeHeader(help.header)] = help.field;
  return aliases;
}

export function suggestRegisterMapping(entity: RegisterEntity, headers: string[]): Record<string, string | null> {
  return suggestMapping(headers, registerHeaderAliases(entity, REGISTER_SPECS[entity].aliases));
}

export interface RegisterImportDeps {
  registerRecords(entity: RegisterEntity): Promise<RegisterRecord[]>;
  registerLookups(entity: RegisterEntity): Promise<RegisterLookups>;
}

export interface RegisterImportPlan {
  entity: RegisterEntity;
  rows: ImportRowResult[];
  summary: ImportSummary;
  willCreate: { units: string[]; articleGroups: string[] };
  creates: { code: string; values: Record<string, RegisterValue> }[];
  updates: { id: string; code: string; patch: Record<string, RegisterValue> }[];
  lookups: RegisterLookups;
  hasErrors: boolean;
}

export async function planRegisterImport(
  entity: RegisterEntity,
  input: ImportPlanInput,
  deps: RegisterImportDeps
): Promise<RegisterImportPlan> {
  const spec = REGISTER_SPECS[entity];
  const help = new Map(REGISTER_FIELD_HELP[entity].map((h) => [h.field, h]));
  const labelOf = (field: string) => help.get(field)!.header;
  const columns = resolveColumns(input.mapping, registerImportFields(entity), [spec.keyField]);

  const existing = await deps.registerRecords(entity);
  const byCode = new Map(existing.map((record) => [record.code, record]));
  const lookups = await deps.registerLookups(entity);

  const rows: ImportRowResult[] = [];
  const creates: RegisterImportPlan["creates"] = [];
  const updates: RegisterImportPlan["updates"] = [];
  const seen = new Map<string, number>();
  // Row index -> what the row names its record, for the unique names.
  const named: { row: ImportRowResult; id: string | null; code: string; name: string }[] = [];

  input.rows.forEach((cells, index) => {
    const rowNumber = rowNumberOf(input, index);
    const record: Record<string, string> = {};
    columns.forEach((field, i) => {
      if (field) record[field] = (cells[i] ?? "").trim();
    });
    const errors: string[] = [];
    const warnings: string[] = [];

    let code = record[spec.keyField] ?? "";
    if (code === "") {
      rows.push({ rowNumber, action: "create", errors: [`${labelOf(spec.keyField)} saknas`], warnings, values: record });
      return;
    }
    if (spec.codeUpperCase) code = code.toUpperCase();
    if (code.length > spec.codeMax) errors.push(`Fältet '${labelOf(spec.keyField)}' är för långt (max ${spec.codeMax} tecken)`);
    else if (spec.codePattern && !spec.codePattern.regex.test(code)) {
      errors.push(`Ogiltigt värde '${code}' i '${labelOf(spec.keyField)}' — ${spec.codePattern.error}`);
    }

    const found = byCode.get(code) ?? findByCode(existing, code);
    if (found === "ambiguous") {
      errors.push(`${labelOf(spec.keyField)} ${code} är inte entydig — skriv den exakt som i registret`);
      rows.push({ rowNumber, action: "update", errors, warnings, values: record });
      return;
    }
    const key = found ? found.id : `new:${code.toLowerCase()}`;
    const first = seen.get(key);
    if (first !== undefined) {
      errors.push(`${labelOf(spec.keyField)} ${code} står redan på rad ${first} i filen`);
      rows.push({ rowNumber, action: found ? "update" : "create", errors, warnings, values: record });
      return;
    }
    seen.set(key, rowNumber);
    if (found && input.skipExisting) {
      rows.push(skippedRow(rowNumber, `${spec.noun} ${code} finns redan i registret`, record));
      return;
    }
    if (found?.locked) errors.push(found.locked);

    const patch: Record<string, RegisterValue> = {};
    for (const [field, cell] of Object.entries(spec.cells)) {
      const raw = record[field] ?? "";
      if (raw === "") continue;
      const reading = readRegisterCell(cell, raw, labelOf(field), lookups);
      if ("error" in reading) errors.push(reading.error);
      else {
        patch[field] = reading.value;
        if (reading.warning) warnings.push(reading.warning);
      }
    }
    if (!found && patch["name"] === undefined && !record["name"]) {
      if (spec.nameRequired) errors.push(`${labelOf("name")} saknas — det krävs för en ny post`);
      else patch["name"] = code;
    }
    if (errors.length === 0) {
      errors.push(...(spec.check?.({ merged: { ...found?.values, ...patch }, existing: found, patch, lookups }) ?? []));
    }

    const row: ImportRowResult = { rowNumber, action: found ? "update" : "create", errors, warnings, values: record };
    rows.push(row);
    if (typeof patch["name"] === "string") named.push({ row, id: found?.id ?? null, code, name: patch["name"] });
    if (found) updates.push({ id: found.id, code: found.code, patch });
    else creates.push({ code, values: patch });
  });

  if (spec.uniqueName) addNameConflicts(existing, named, labelOf("name") === "Namn" ? "Namnet" : "Benämningen");

  return {
    entity,
    rows,
    summary: summarize(rows),
    willCreate: { units: [], articleGroups: [] },
    creates,
    updates,
    lookups,
    hasErrors: rows.some((row) => row.errors.length > 0),
  };
}

// The names as they stand once the whole file is read: two registers' rows
// may swap names, but a name the file gives cannot belong to another row.
function addNameConflicts(
  existing: readonly RegisterRecord[],
  named: readonly { row: ImportRowResult; id: string | null; code: string; name: string }[],
  nameWord: string
): void {
  const renamed = new Map(named.flatMap((entry) => (entry.id ? [[entry.id, entry.name] as const] : [])));
  const owners = new Map<string, { id: string | null; code: string; row: ImportRowResult | null }[]>();
  const own = (name: string, owner: { id: string | null; code: string; row: ImportRowResult | null }) =>
    owners.set(name, [...(owners.get(name) ?? []), owner]);
  const current = new Map(existing.map((record) => [record.id, String(record.values["name"] ?? "")]));
  for (const record of existing) {
    if (!renamed.has(record.id)) own(current.get(record.id)!, { id: record.id, code: record.code, row: null });
  }
  for (const entry of named) own(entry.name, { id: entry.id, code: entry.code, row: entry.row });
  for (const entry of named) {
    if (entry.id && current.get(entry.id) === entry.name) continue; // unchanged: the other row is the wrong one
    const other = owners.get(entry.name)!.find((owner) => owner.row !== entry.row);
    if (other) entry.row.errors.push(`${nameWord} '${entry.name}' finns redan på ${other.code}`);
  }
}

// --- the export: the cells above, written back --------------------------------

export function registerExportBlocks(
  entity: RegisterEntity,
  records: readonly RegisterRecord[],
  lookups: RegisterLookups,
  activeOnly: boolean
): ImportExportBlock[] {
  const spec = REGISTER_SPECS[entity];
  return records
    .filter((record) => record.locked === undefined && (!activeOnly || record.values["active"] !== false))
    .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
    .map((record) => {
      const cells: ImportExportCells = { [spec.keyField]: record.code };
      for (const [field, cell] of Object.entries(spec.cells)) cells[field] = writeRegisterCell(cell, record.values[field], lookups);
      return [cells];
    });
}

export const registerNumericFields = (entity: RegisterEntity): ReadonlySet<string> =>
  new Set(Object.entries(REGISTER_SPECS[entity].cells).flatMap(([field, cell]) => (isNumericCell(cell) ? [field] : [])));

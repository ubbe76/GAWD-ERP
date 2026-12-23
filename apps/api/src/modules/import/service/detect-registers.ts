// Recognises the grunddata files (registers.ts, materials.ts), and reads a
// workbook's sheet NAME as what it says: a sheet called Kunder holds kunder.
// A leaf beside detect.ts. Pure.
//
// Every register's key has a heading of its own (Enhetskod, Speditörskod …),
// so "code + name" is enough. No file that was something else may change
// type because of it: a file is taken before the older rules only when the
// register reads EVERY column, and otherwise after them.
import type { ImportEntity } from "@navet/shared";
import { IMPORT_FIELD_HELP } from "./field-help.js";
import { normalizeHeader } from "./import.service.js";
import { IMPORT_TEMPLATES } from "./import-template.js";
import { suggestMaterialMapping } from "./materials.js";
import { REGISTER_ENTITIES, REGISTER_SPECS, suggestRegisterMapping } from "./registers.js";

const MATERIAL_OWN_FIELDS = ["materialNumber", "physicalDensity", "tradeDensity"];
// An Artikelkod or a Projektkod column is also something another system
// calls its article number or puts on its order lists: only a file with
// nothing else in it is the register.
const STRICT_ONLY: ReadonlySet<ImportEntity> = new Set(["articleCodes", "projects"]);

const mappedFields = (mapping: Record<string, string | null>) => new Set(Object.values(mapping).filter((field) => field !== null));
const mapsAll = (mapping: Record<string, string | null>) => Object.values(mapping).every((field) => field !== null);

export function detectRegisterFile(present: Set<string>, headers: string[], everyColumn: boolean): ImportEntity | null {
  for (const entity of REGISTER_ENTITIES) {
    if (!REGISTER_SPECS[entity].keyHeadings.some((heading) => present.has(heading))) continue;
    const mapping = suggestRegisterMapping(entity, headers);
    if (mappedFields(mapping).size < 2) continue;
    if (everyColumn ? mapsAll(mapping) : !STRICT_ONLY.has(entity)) return entity;
  }
  // A material has no code: its benämning beside a materialnummer or a density.
  const mapping = suggestMaterialMapping(headers);
  const fields = mappedFields(mapping);
  if (fields.has("name") && MATERIAL_OWN_FIELDS.some((field) => fields.has(field)) && (!everyColumn || mapsAll(mapping))) return "materials";
  return null;
}

// A project file also carries a customer number and a name. With a column of
// the user's own in it the strict reading above says no, and as a customer
// file it would rename every customer to its project. It is the register that
// reads more of the file that decides; the page then asks for the type (or
// the sheet's name says it).
export function isProjectFile(present: Set<string>, headers: string[], customerMapping: Record<string, string | null>): boolean {
  if (!REGISTER_SPECS.projects.keyHeadings.some((heading) => present.has(heading))) return false;
  const fields = mappedFields(suggestRegisterMapping("projects", headers));
  return fields.has("name") && fields.size > mappedFields(customerMapping).size;
}

// "Artiklar (2)" -> articles: the names the export and the template workbook
// give their sheets.
export function sheetNameEntity(sheetName: string | null): ImportEntity | null {
  if (!sheetName) return null;
  const name = normalizeHeader(sheetName.replace(/ \(\d+\)$/, ""));
  return IMPORT_TEMPLATES.find((template) => normalizeHeader(template.typeLabel) === name)?.entity ?? null;
}

// The headings and the sheet's name together. The name counts only when its
// type's required columns are there. It then wins when the type reads every
// column of the sheet, and fills in when the headings say nothing (or only
// "a code, a name and a description", which is how a produktionsgrupp is
// known).
export function entityOfSheet(
  detected: ImportEntity | null,
  sheetName: string | null,
  suggest: (entity: ImportEntity) => Record<string, string | null>
): ImportEntity | null {
  const named = sheetNameEntity(sheetName);
  if (named === null || named === detected) return detected;
  const mapping = suggest(named);
  const fields = mappedFields(mapping);
  if (!IMPORT_FIELD_HELP[named].every((help) => !help.required || fields.has(help.field))) return detected;
  if (mapsAll(mapping) && fields.size >= 2) return named;
  return detected === null || detected === "productionGroups" ? named : detected;
}

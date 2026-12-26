// Gammalt → nytt: what an import file changes, read from the entity's own
// EXPORT before and after the run (import-export.ts) — never from the
// planners. One rule for every entity, it shows what really happened (side
// effects too: another supplier that stops being the primary one), and a new
// entity gets it from its export row builder plus ONE entry in
// IMPORT_CHANGE_KEYS. Pure: rows in, changes out; the reads are
// repository/import-run.ts.
import {
  IMPORT_CHANGES_MAX,
  plainDecimal,
  type ImportChange,
  type ImportChangeField,
  type ImportChangeSummary,
  type ImportEntity,
} from "@navet/shared";
import { IMPORT_FIELD_HELP } from "./field-help.js";
import type { ImportExportCells } from "./import-export.js";

export interface ImportChangeKeys {
  // The file's fields that say which records the file is about. Only export
  // rows carrying one of the file's values are compared, so what somebody
  // else changes meanwhile on OTHER records never shows. The article-bound
  // entities (isArticleBoundExport) must name "articleNumber" here — the
  // export is read for those articles only.
  scope: readonly string[];
  // The export fields that identify one row among the scope's. Rows that
  // share a key (a structure's repeated component, a pair's price steps) are
  // numbered in the export's own order.
  key: readonly string[];
}

// ONE entry per import entity — the type demands it, so a new entity does
// not compile without saying what its rows are keyed on.
export const IMPORT_CHANGE_KEYS: Record<ImportEntity, ImportChangeKeys> = {
  articles: { scope: ["articleNumber"], key: ["articleNumber"] },
  articleUnits: { scope: ["articleNumber"], key: ["articleNumber", "unitCode"] },
  routing: { scope: ["articleNumber"], key: ["articleNumber", "sequenceNo"] },
  // A component may stand several times in a structure: numbered in the
  // structure's order, as the import matches them.
  bom: { scope: ["articleNumber"], key: ["articleNumber", "componentNumber"] },
  // The whole article, not the pair: Huvudleverantör = Ja takes the flag
  // from the article's other supplier, and that row must show. A pair's rows
  // are the catalogue row and then one row per further step, in order.
  supplierPrices: { scope: ["articleNumber"], key: ["articleNumber", "supplierNumber"] },
  customerPrices: { scope: ["articleNumber", "customerNumber"], key: ["articleNumber", "customerNumber"] },
  stockBalances: {
    scope: ["articleNumber"],
    key: ["articleNumber", "warehouseName", "locationName", "batchNumber", "serialNumber"],
  },
  // Lager may be left out of the file (one warehouse), so the place's name
  // alone says which records it is about.
  stockLocations: { scope: ["locationName"], key: ["locationName", "warehouseName"] },
  // Keyed on the article alone, so the places are numbered: their order is
  // the order they are used in, and a changed order must show.
  articleLocations: { scope: ["articleNumber"], key: ["articleNumber"] },
  // The article, not the pair: the file may name the price list by its name,
  // the export writes its code.
  priceListPrices: { scope: ["articleNumber"], key: ["articleNumber", "priceListCode", "fromQuantity"] },
  customers: { scope: ["customerNumber"], key: ["customerNumber"] },
  customerContacts: { scope: ["customerNumber"], key: ["customerNumber", "name"] },
  customerDeliveryAddresses: { scope: ["customerNumber"], key: ["customerNumber", "label"] },
  suppliers: { scope: ["supplierNumber"], key: ["supplierNumber"] },
  supplierContacts: { scope: ["supplierNumber"], key: ["supplierNumber", "name"] },
  supplierDeliveryAddresses: { scope: ["supplierNumber"], key: ["supplierNumber", "label"] },
  supplierPayments: { scope: ["supplierNumber"], key: ["supplierNumber"] },
  workCenters: { scope: ["code"], key: ["code"] },
  legoWorkCenters: { scope: ["code"], key: ["code"] },
  productionGroups: { scope: ["code"], key: ["code"] },
  units: { scope: ["code"], key: ["code"] },
  articleCodes: { scope: ["code"], key: ["code"] },
  packageTypes: { scope: ["code"], key: ["code"] },
  deliveryTerms: { scope: ["code"], key: ["code"] },
  paymentTerms: { scope: ["code"], key: ["code"] },
  carriers: { scope: ["code"], key: ["code"] },
  quoteLossReasons: { scope: ["code"], key: ["code"] },
  deviationReasons: { scope: ["code"], key: ["code"] },
  articleGroups: { scope: ["code"], key: ["code"] },
  employees: { scope: ["employeeNumber"], key: ["employeeNumber"] },
  costCenters: { scope: ["code"], key: ["code"] },
  projects: { scope: ["code"], key: ["code"] },
  // Not the materialnummer: the import may set it, and a changed key would
  // read as one material removed and one new. Two of the same name are told
  // apart by the export's order (the oldest first).
  materials: { scope: ["name"], key: ["name"] },
  measuringInstruments: { scope: ["number"], key: ["number"] },
};

// A cell as the export writes it: a number with decimal comma, an empty cell
// as null.
export function changeCellText(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return plainDecimal(value).replace(".", ",");
  return value === "" ? null : value;
}

const SEPARATOR = "\u0000";
// File cells and export cells meet here: trimmed, and without case so that
// an entity whose import matches its key without case is not missed — a row
// too many in the scope is only compared, never invented.
const scopePart = (value: string | number | null | undefined): string =>
  (changeCellText(value) ?? "").trim().toLowerCase();

// The records a file is about: the distinct values of the entity's scope
// fields over the file's rows.
export interface ImportFileScope {
  fields: readonly string[];
  /** The scope tuples, normalized and joined. */
  tuples: ReadonlySet<string>;
  /** The file's article numbers as written (trimmed) — the article-bound read. */
  articleNumbers: string[];
}

export function importFileScope(
  entity: ImportEntity,
  mapping: Record<string, string | null>,
  rows: readonly (readonly string[])[]
): ImportFileScope {
  const { scope } = IMPORT_CHANGE_KEYS[entity];
  const columns = Object.values(mapping);
  const indexes = scope.map((field) => columns.indexOf(field));
  const articleIndex = columns.indexOf("articleNumber");
  const tuples = new Set<string>();
  const articleNumbers = new Set<string>();
  // A scope field the file does not map: the planner refuses the file (the
  // scope fields are required columns) — nothing to compare.
  if (indexes.every((index) => index >= 0)) {
    for (const row of rows) {
      const parts = indexes.map((index) => scopePart(row[index]));
      if (parts.some((part) => part === "")) continue;
      tuples.add(parts.join(SEPARATOR));
      if (articleIndex >= 0) {
        const number = (row[articleIndex] ?? "").trim();
        if (number !== "") articleNumbers.add(number);
      }
    }
  }
  return { fields: scope, tuples, articleNumbers: [...articleNumbers] };
}

export function rowsInScope(rows: readonly ImportExportCells[], scope: ImportFileScope): ImportExportCells[] {
  return rows.filter((row) => scope.tuples.has(scope.fields.map((field) => scopePart(row[field])).join(SEPARATOR)));
}

interface KeyedRow {
  key: string[];
  cells: ImportExportCells;
}

// Key -> the rows carrying it, in export order; the n:th row of a key before
// is compared with the n:th after.
function keyed(entity: ImportEntity, rows: readonly ImportExportCells[]): Map<string, KeyedRow[]> {
  const fields = IMPORT_CHANGE_KEYS[entity].key;
  const map = new Map<string, KeyedRow[]>();
  for (const cells of rows) {
    const key = fields.map((field) => changeCellText(cells[field]) ?? "");
    const id = key.join(SEPARATOR);
    const list = map.get(id);
    if (list) list.push({ key, cells });
    else map.set(id, [{ key, cells }]);
  }
  return map;
}

export interface ImportRecordDiff {
  /** At most IMPORT_CHANGES_MAX: the changed rows first, then the removed, then the new. */
  changes: ImportChange[];
  changeSummary: ImportChangeSummary;
}

export function diffImportRecords(
  entity: ImportEntity,
  before: readonly ImportExportCells[],
  after: readonly ImportExportCells[],
  max: number = IMPORT_CHANGES_MAX
): ImportRecordDiff {
  const fields = IMPORT_FIELD_HELP[entity];
  const filled = (cells: ImportExportCells, side: "before" | "after"): ImportChangeField[] =>
    fields.flatMap((f) => {
      const text = changeCellText(cells[f.field]);
      if (text === null) return [];
      return [{ field: f.field, label: f.header, before: side === "before" ? text : null, after: side === "after" ? text : null }];
    });

  const beforeByKey = keyed(entity, before);
  const afterByKey = keyed(entity, after);
  const changed: ImportChange[] = [];
  const removed: ImportChange[] = [];
  const created: ImportChange[] = [];
  const changeSummary: ImportChangeSummary = { created: 0, changed: 0, removed: 0, unchanged: 0 };
  // The lists are filled to `max` each and cut together below, so the
  // changed rows always come first whatever order the keys are met in.

  for (const [id, was] of beforeByKey) {
    const now = afterByKey.get(id) ?? [];
    for (let n = 0; n < was.length; n++) {
      const old = was[n]!;
      const current = now[n];
      if (current === undefined) {
        changeSummary.removed++;
        if (removed.length < max) removed.push({ kind: "removed", key: old.key, fields: filled(old.cells, "before") });
        continue;
      }
      const differing = fields.flatMap((f): ImportChangeField[] => {
        const a = changeCellText(old.cells[f.field]);
        const b = changeCellText(current.cells[f.field]);
        return a === b ? [] : [{ field: f.field, label: f.header, before: a, after: b }];
      });
      if (differing.length === 0) {
        changeSummary.unchanged++;
      } else {
        changeSummary.changed++;
        if (changed.length < max) changed.push({ kind: "changed", key: old.key, fields: differing });
      }
    }
  }
  for (const [id, now] of afterByKey) {
    const had = beforeByKey.get(id)?.length ?? 0;
    for (let n = had; n < now.length; n++) {
      changeSummary.created++;
      if (created.length < max) created.push({ kind: "created", key: now[n]!.key, fields: filled(now[n]!.cells, "after") });
    }
  }
  return { changes: [...changed, ...removed, ...created].slice(0, max), changeSummary };
}

// Fields the import log keeps only the end of: an account number is
// recognised by its last characters, and the whole one stands on the
// supplier (and in the händelselogg, supplier/payment_details_updated).
const MASKED_FIELDS: Partial<Record<ImportEntity, ReadonlySet<string>>> = {
  supplierPayments: new Set(["bankgiro", "plusgiro", "bankAccountNumber", "iban", "foreignAccountNumber"]),
};
// Fields it keeps nothing of: that an employee's address or wage was changed
// is worth knowing, what it was is personuppgifter that must not outlive the
// employee's anonymisering.
const HIDDEN_FIELDS: Partial<Record<ImportEntity, ReadonlySet<string>>> = {
  employees: new Set(["name", "phone", "email", "address", "postalCode", "city", "personalIdentityNumber", "wage"]),
};
const HIDDEN = "•••";

// The last four characters, or half of a number too short for that.
export function maskedNumber(value: string): string {
  const shown = Math.min(4, Math.floor(value.length / 2));
  return `••••${value.slice(value.length - shown)}`;
}

export function maskedImportChanges(entity: ImportEntity, changes: ImportChange[]): ImportChange[] {
  const masked = MASKED_FIELDS[entity] ?? HIDDEN_FIELDS[entity];
  if (!masked) return changes;
  const shown = HIDDEN_FIELDS[entity] ? () => HIDDEN : maskedNumber;
  const mask = (value: string | null) => (value === null ? null : shown(value));
  return changes.map((change) => ({
    ...change,
    fields: change.fields.map((f) => (masked.has(f.field) ? { ...f, before: mask(f.before), after: mask(f.after) } : f)),
  }));
}

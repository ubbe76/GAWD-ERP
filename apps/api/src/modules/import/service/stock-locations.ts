// Lagerplatser (import och export samlat, steg 1): the lagerplats register
// as a file. Sibling of stock-balances.ts — the planner lives here, the
// database work in repository/stock-register.ts.
//
// One row per place, keyed on (Lager, Lagerplats) through the shared place
// resolver (stock-place-cells.ts): a place — and its warehouse — that does
// not exist is created, an existing one gets the cells the row fills in. An
// empty cell leaves the field alone; a new place is fast, aktiv and open.
// The register's own export (Lager → Lagerplatser → Exportera) is readable
// as it is: Status (Aktiv/Inaktiv) and Anteckning map, Etikettkod, Spärrad
// sedan, Artiklar and Saldo have no target.
//
// The rules are the card's: a place with stock is never inactivated, the
// note belongs to a spärr, "***" is the reservplats and not a row of this
// file, and Spärra/Släpp spärr go through the card's transitions
// (stock/repository/location-block.ts) and are logged as there. A place
// cannot be RENAMED by the file — the name is the key, so another name is
// another place.
import { FALLBACK_LOCATION_NAME } from "../../stock/service/outflow-allocation.js";
import { StockLocationNotEmptyError } from "../../stock/service/stock.errors.js";
import { createStockPlaceResolver, type ImportStockPlaces } from "./stock-place-cells.js";
import {
  resolveColumns,
  suggestMapping,
  skippedRow,
  summarize,
  type ImportRowResult,
  type ImportSummary,
} from "./import.service.js";
import { rowNumberOf, type ImportPlanInput } from "./plan-input.js";

export const STOCK_LOCATION_IMPORT_FIELDS = ["warehouseName", "locationName", "fixed", "active", "blocked", "blockedNote"] as const;
export type StockLocationImportField = (typeof STOCK_LOCATION_IMPORT_FIELDS)[number];

// stock_locations.blocked_note varchar(200).
export const BLOCKED_NOTE_MAX = 200;

// Normalized header -> target field: the template's headings and the
// register export's (Status, Anteckning).
export const STOCK_LOCATION_HEADER_ALIASES: Record<string, string> = {
  lager: "warehouseName",
  lagerstalle: "warehouseName",
  lagernamn: "warehouseName",
  lagerplats: "locationName",
  plats: "locationName",
  hyllplats: "locationName",
  fast: "fixed",
  fastplats: "fixed",
  aktiv: "active",
  status: "active",
  sparrad: "blocked",
  sparranteckning: "blockedNote",
  anteckning: "blockedNote",
};

export function suggestStockLocationMapping(headers: string[]): Record<string, string | null> {
  return suggestMapping(headers, STOCK_LOCATION_HEADER_ALIASES);
}

export interface StockLocationImportDeps {
  stockPlaces(): Promise<ImportStockPlaces>;
  /** The places among `locationIds` that hold stock (any article netting to non-zero). */
  locationsWithStock(locationIds: string[]): Promise<Set<string>>;
}

export interface StockLocationCreatePlan {
  warehouseName: string;
  locationName: string;
  fixed: boolean;
  active: boolean;
  blocked: boolean;
  blockedNote: string | null;
}

export interface StockLocationUpdatePlan {
  locationId: string;
  /** "Lager — Plats", for messages. */
  label: string;
  /** The spärr as the plan read it — re-checked under the row lock. */
  expectBlocked: boolean;
  fixed?: boolean;
  active?: boolean;
  /** A new note on a place that stays blocked. */
  blockedNote?: string;
  /** Spärra, with the note (null = none). */
  block?: { note: string | null };
  /** Släpp spärr. */
  unblock?: true;
}

export interface StockLocationImportPlan {
  rows: ImportRowResult[];
  summary: ImportSummary;
  willCreate: { units: string[]; articleGroups: string[]; warehouses: string[] };
  creates: StockLocationCreatePlan[];
  updates: StockLocationUpdatePlan[];
  hasErrors: boolean;
}

// Ja/Nej (1/0); Aktiv also reads the register export's Aktiv/Inaktiv.
function parseFlag(cell: string, words?: { yes: string; no: string }): boolean | null {
  const value = cell.trim().toLowerCase();
  if (value === "ja" || value === "1" || value === "true" || value === "x") return true;
  if (value === "nej" || value === "0" || value === "false") return false;
  if (words && value === words.yes) return true;
  if (words && value === words.no) return false;
  return null;
}

export async function planStockLocationImport(input: ImportPlanInput, deps: StockLocationImportDeps): Promise<StockLocationImportPlan> {
  const columns = resolveColumns(input.mapping, [...STOCK_LOCATION_IMPORT_FIELDS], ["locationName"]);
  const records = input.rows.map((row) => {
    const record: Record<string, string> = {};
    columns.forEach((field, i) => {
      if (field) record[field] = (row[i] ?? "").trim();
    });
    return record;
  });

  const places = await deps.stockPlaces();
  const resolver = createStockPlaceResolver(places);

  interface Parsed {
    rowNumber: number;
    values: Record<string, unknown>;
    errors: string[];
    warnings: string[];
    target: { kind: "location"; locationId: string } | { kind: "new"; warehouseName: string; locationName: string } | null;
    /** Flera lager off, a place in a retired warehouse: it cannot be taken into use. */
    otherWarehouse?: string;
    fixed: boolean | null;
    active: boolean | null;
    blocked: boolean | null;
    note: string;
  }
  const seen = new Set<string>();
  const parsed: Parsed[] = records.map((record, index) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const values: Record<string, unknown> = {};
    const warehouseName = record["warehouseName"] ?? "";
    const locationName = record["locationName"] ?? "";
    if (warehouseName !== "") values["warehouseName"] = warehouseName;
    values["locationName"] = locationName;

    let target: Parsed["target"] = null;
    let otherWarehouse: string | undefined;
    if (locationName === "") {
      errors.push("Lagerplats saknas");
    } else if (locationName === FALLBACK_LOCATION_NAME || warehouseName === FALLBACK_LOCATION_NAME) {
      errors.push(`Reservplatsen ${FALLBACK_LOCATION_NAME} skapas och sköts av gawd — ta bort raden`);
    } else {
      const resolution = resolver.resolve(warehouseName, locationName);
      errors.push(...resolution.errors);
      warnings.push(...resolution.warnings);
      otherWarehouse = resolution.otherWarehouse;
      if (resolution.target && (resolution.target.kind === "location" || resolution.target.kind === "new")) {
        if (seen.has(resolution.key)) errors.push("Lagerplatsen står flera gånger i filen");
        else {
          seen.add(resolution.key);
          target = resolution.target;
        }
      }
    }

    const flag = (field: "fixed" | "active" | "blocked", label: string, words?: { yes: string; no: string }): boolean | null => {
      const cell = record[field] ?? "";
      if (cell === "") return null;
      values[field] = cell;
      const value = parseFlag(cell, words);
      if (value === null) errors.push(`Ogiltigt värde '${cell}' för ${label} — ange Ja eller Nej`);
      return value;
    };
    const fixed = flag("fixed", "Fast");
    const active = flag("active", "Aktiv", { yes: "aktiv", no: "inaktiv" });
    const blocked = flag("blocked", "Spärrad");
    const note = record["blockedNote"] ?? "";
    if (note !== "") {
      values["blockedNote"] = note;
      if (note.length > BLOCKED_NOTE_MAX) errors.push(`Spärranteckningen är för lång (max ${BLOCKED_NOTE_MAX} tecken)`);
    }
    return { rowNumber: rowNumberOf(input, index), values, errors, warnings, target, otherWarehouse, fixed, active, blocked, note };
  });

  // Inaktivera: only an empty place (the card's rule, locationHoldsStock).
  const retiring = parsed.flatMap((row) => {
    if (row.target?.kind !== "location" || row.active !== false) return [];
    return resolver.location(row.target.locationId)?.active ? [row.target.locationId] : [];
  });
  const withStock = retiring.length > 0 ? await deps.locationsWithStock(retiring) : new Set<string>();

  const rows: ImportRowResult[] = [];
  const creates: StockLocationCreatePlan[] = [];
  const updates: StockLocationUpdatePlan[] = [];
  const createdTargets: { kind: "new"; warehouseName: string; locationName: string }[] = [];
  const NOTE_WITHOUT_BLOCK = "Spärranteckningen hör till en spärr — skriv Ja i Spärrad eller töm anteckningen";

  for (const row of parsed) {
    const { rowNumber, values, errors, warnings, target } = row;
    if (!target) {
      rows.push({ rowNumber, action: "create", errors: errors.length > 0 ? errors : ["Lagerplatsen går inte att läsa"], warnings, values });
      continue;
    }
    if (target.kind === "new") {
      const blocked = row.blocked ?? false;
      if (row.note !== "" && !blocked) errors.push(NOTE_WITHOUT_BLOCK);
      rows.push({ rowNumber, action: "create", errors, warnings, values });
      if (errors.length > 0) continue;
      creates.push({
        warehouseName: target.warehouseName,
        locationName: target.locationName,
        fixed: row.fixed ?? true,
        active: row.active ?? true,
        blocked,
        blockedNote: blocked && row.note !== "" ? row.note : null,
      });
      createdTargets.push(target);
      continue;
    }

    const current = resolver.location(target.locationId)!;
    const label = `${current.warehouseName} — ${current.name}`;
    if (input.skipExisting) {
      rows.push(skippedRow(rowNumber, `Lagerplatsen ${label} finns redan i registret`, values));
      continue;
    }
    const update: StockLocationUpdatePlan = { locationId: current.id, label, expectBlocked: current.blocked === true };
    if (row.fixed !== null && row.fixed !== (current.fixed ?? true)) update.fixed = row.fixed;
    if (row.active !== null && row.active !== (current.active ?? true)) {
      if (row.active === false && withStock.has(current.id)) errors.push(new StockLocationNotEmptyError(label).message);
      else if (row.active && row.otherWarehouse) errors.push(row.otherWarehouse);
      else update.active = row.active;
    }
    const blockedAfter = row.blocked ?? update.expectBlocked;
    if (row.note !== "" && !blockedAfter) errors.push(NOTE_WITHOUT_BLOCK);
    else if (blockedAfter && !update.expectBlocked) update.block = { note: row.note !== "" ? row.note : null };
    else if (!blockedAfter && update.expectBlocked) update.unblock = true;
    else if (blockedAfter && row.note !== "" && row.note !== (current.blockedNote ?? "")) update.blockedNote = row.note;

    const changes =
      update.fixed !== undefined || update.active !== undefined || update.blockedNote !== undefined || update.block !== undefined || update.unblock !== undefined;
    if (errors.length === 0 && !changes) {
      rows.push(skippedRow(rowNumber, `Lagerplatsen ${label} är oförändrad`, values));
      continue;
    }
    rows.push({ rowNumber, action: "update", errors, warnings, values });
    if (errors.length === 0) updates.push(update);
  }

  return {
    rows,
    summary: summarize(rows),
    willCreate: { units: [], articleGroups: [], warehouses: resolver.willCreate(createdTargets).warehouses },
    creates,
    updates,
    hasErrors: rows.some((r) => r.errors.length > 0),
  };
}

// A place named in an import file — the columns Lager and Lagerplats of the
// saldoimport, the article file's Huvudplats, the lagerplatsimport and the
// alternative places. Pure (no DB imports) and ONE implementation, so every
// file reads a place the same way:
//
// - Lager + Lagerplats name one place; the warehouse is matched on its name
//   without regard to case (two warehouses with one name is a row error) and
//   a place — or warehouse — that does not exist is CREATED by the commit
//   (a fast place, the column's default).
// - A Lagerplats alone must be unambiguous among all warehouses.
// - Flera lager off (warehouse-mode.ts): ONE warehouse — the one in use, or
//   the first the file names when none is. A Lagerplats without Lager that
//   does not exist is created in it (Huvudlager when the file names none),
//   and another Lager is a row error, never a second warehouse. A place
//   that already stands in a retired warehouse is still found, with
//   `otherWarehouse` set: it may stay what it is (the export of an article
//   or a place that was left there must read back), never be taken into use.
// - "***" is the reservplats whatever Lager the row names — what that means
//   is the caller's rule (the saldoimport books on it, the article file
//   reads it as "no huvudplats", the registers refuse it).
//
// Names differ in case only in the database's eyes: the exact spelling wins,
// so "A1" and "a1" side by side are two places here too.
//
// The resolver is stateful over one file: the first-seen spelling of a new
// warehouse or place is the one every later row carries.
import { FALLBACK_LOCATION_NAME } from "../../stock/service/outflow-allocation.js";
import { DEFAULT_WAREHOUSE_NAME } from "../../stock/service/warehouse-mode.js";

export interface ImportStockLocation {
  id: string;
  warehouseId: string;
  name: string;
  // The place's flags — optional: only the planners that judge a place
  // (Huvudplats, Lagerplatser, Alternativa platser) read them.
  active?: boolean;
  blocked?: boolean;
  blockedNote?: string | null;
  fixed?: boolean;
}

export interface ImportWarehouse {
  id: string;
  name: string;
  active: boolean;
}

export interface ImportStockPlaces {
  warehouses: ImportWarehouse[];
  locations: ImportStockLocation[];
  /** false = Flera lager off: the file is kept to one warehouse. Left out = on. */
  multipleWarehouses?: boolean;
  /** Flera lager off: the warehouse in use (null = none yet). */
  defaultWarehouseName?: string | null;
}

export const STOCK_PLACE_NAME_MAX = 100;

export type StockPlaceTarget =
  /** An existing place. */
  | { kind: "location"; locationId: string }
  /** A place the commit creates (and its warehouse, when that is new too). */
  | { kind: "new"; warehouseName: string; locationName: string }
  /** Lagerplats "***": the reservplats. */
  | { kind: "fallback" }
  /** Neither Lager nor Lagerplats. */
  | { kind: "none" };

export interface StockPlaceResolution {
  /** null = the cells do not name a place (see errors). */
  target: StockPlaceTarget | null;
  /** One spelling per place for the planner's maps: the id, or "new:<lager>/<plats>" — "" for fallback/none/null. */
  key: string;
  errors: string[];
  warnings: string[];
  /**
   * Flera lager off and the place stands in a warehouse that is not the one
   * in use: the row error of a caller that would take it into use. A caller
   * that only leaves it where it is lets it pass.
   */
  otherWarehouse?: string;
}

export interface StockPlaceResolverOptions {
  /** The row error for Lager without Lagerplats. */
  locationMissing?: string;
}

export const newStockPlaceKey = (warehouseName: string, locationName: string) =>
  `${warehouseName.toLowerCase()}/${locationName.toLowerCase()}`;

// The rows spelled exactly like the cell, or else every row that differs in
// case only.
function spelledAs<T extends { name: string }>(rows: T[] | undefined, name: string): T[] {
  const exact = (rows ?? []).filter((row) => row.name.trim() === name);
  return exact.length > 0 ? exact : (rows ?? []);
}

export function createStockPlaceResolver(places: ImportStockPlaces, options: StockPlaceResolverOptions = {}) {
  const warehousesByName = new Map<string, ImportWarehouse[]>();
  for (const w of places.warehouses) {
    const key = w.name.trim().toLowerCase();
    warehousesByName.set(key, [...(warehousesByName.get(key) ?? []), w]);
  }
  const warehouseNameById = new Map(places.warehouses.map((w) => [w.id, w.name]));
  const locationsById = new Map(places.locations.map((l) => [l.id, l]));
  const locationsByName = new Map<string, ImportStockLocation[]>();
  for (const l of places.locations) {
    const key = l.name.trim().toLowerCase();
    locationsByName.set(key, [...(locationsByName.get(key) ?? []), l]);
  }
  // First-seen spelling of a warehouse / place the file names that does not
  // exist — so every row of one new place carries the same names.
  const newWarehouses = new Map<string, string>();
  const newLocations = new Map<string, { warehouseName: string; locationName: string }>();
  const singleWarehouse = places.multipleWarehouses === false;
  let singleName: string | null = places.defaultWarehouseName ?? null;

  function newPlace(warehouseName: string, locationName: string): { target: StockPlaceTarget; key: string } {
    const key = newStockPlaceKey(warehouseName, locationName);
    if (!newLocations.has(key)) newLocations.set(key, { warehouseName, locationName });
    return { target: { kind: "new", ...newLocations.get(key)! }, key: `new:${key}` };
  }

  function placesIn(warehouses: ImportWarehouse[], locationName: string): ImportStockLocation[] {
    const inThem = (locationsByName.get(locationName.toLowerCase()) ?? []).filter((l) => warehouses.some((w) => w.id === l.warehouseId));
    return spelledAs(inThem, locationName);
  }

  function found(location: ImportStockLocation, warnings: string[]): StockPlaceResolution {
    const warehouseName = warehouseNameById.get(location.warehouseId) ?? "?";
    const elsewhere = singleWarehouse && singleName !== null && warehouseName.trim().toLowerCase() !== singleName.trim().toLowerCase();
    return {
      target: { kind: "location", locationId: location.id },
      key: location.id,
      errors: [],
      warnings,
      ...(elsewhere
        ? { otherWarehouse: `Lagerplatsen ${location.name} finns i lagret ${warehouseName}, som inte används när Flera lager är avstängt` }
        : {}),
    };
  }

  return {
    /** "Lager — Plats" of an existing place, for messages. */
    label(locationId: string): string | null {
      const location = locationsById.get(locationId);
      return location ? `${warehouseNameById.get(location.warehouseId) ?? "?"} — ${location.name}` : null;
    },
    location(locationId: string): (ImportStockLocation & { warehouseName: string }) | null {
      const location = locationsById.get(locationId);
      return location ? { ...location, warehouseName: warehouseNameById.get(location.warehouseId) ?? "?" } : null;
    },
    /** Whether the commit has to create this warehouse (a name no warehouse has). */
    isNewWarehouse(warehouseName: string): boolean {
      return newWarehouses.has(warehouseName.toLowerCase());
    },

    resolve(warehouseName: string, locationName: string): StockPlaceResolution {
      const errors: string[] = [];
      const warnings: string[] = [];
      if (locationName === FALLBACK_LOCATION_NAME) return { target: { kind: "fallback" }, key: "", errors, warnings };
      if (warehouseName === "" && locationName === "") return { target: { kind: "none" }, key: "", errors, warnings };
      if (warehouseName !== "" && locationName === "") {
        errors.push(options.locationMissing ?? "Lagerplats saknas — ange lagerplatsen i lagret");
        return { target: null, key: "", errors, warnings };
      }
      if (
        singleWarehouse &&
        warehouseName !== "" &&
        warehouseName.toLowerCase() !== FALLBACK_LOCATION_NAME &&
        singleName !== null &&
        warehouseName.toLowerCase() !== singleName.toLowerCase()
      ) {
        const existing = placesIn(spelledAs(warehousesByName.get(warehouseName.toLowerCase()), warehouseName), locationName);
        if (existing.length === 1) return found(existing[0]!, warnings);
        errors.push(`Lagret ${warehouseName} finns inte — Flera lager är avstängt, så lämna Lager tomt eller skriv ${singleName}`);
        return { target: null, key: "", errors, warnings };
      }
      if (warehouseName !== "") {
        if (singleWarehouse && singleName === null && warehouseName.toLowerCase() !== FALLBACK_LOCATION_NAME) singleName = warehouseName;
        if (warehouseName.length > STOCK_PLACE_NAME_MAX || locationName.length > STOCK_PLACE_NAME_MAX) {
          errors.push(`Lager och lagerplats får vara högst ${STOCK_PLACE_NAME_MAX} tecken`);
        }
        const matches = spelledAs(warehousesByName.get(warehouseName.toLowerCase()), warehouseName);
        if (matches.length > 1) {
          // One of them has the place: nothing to choose between.
          const existing = placesIn(matches, locationName);
          if (existing.length === 1) return found(existing[0]!, warnings);
          errors.push(`Det finns flera lager som heter ${warehouseName} — byt namn på ett av dem först`);
          return { target: null, key: "", errors, warnings };
        }
        if (matches.length === 1) {
          const warehouse = matches[0]!;
          if (!warehouse.active) warnings.push(`Lagret ${warehouse.name} är inaktivt`);
          const location = placesIn([warehouse], locationName)[0];
          if (location) return { ...found(location, warnings), errors };
          return { ...newPlace(warehouse.name, locationName), errors, warnings };
        }
        const name = newWarehouses.get(warehouseName.toLowerCase()) ?? warehouseName;
        newWarehouses.set(warehouseName.toLowerCase(), name);
        return { ...newPlace(name, locationName), errors, warnings };
      }
      // A Lagerplats without Lager.
      let matches = spelledAs(locationsByName.get(locationName.toLowerCase()), locationName);
      if (singleWarehouse && singleName !== null && matches.length > 1) {
        // The one in use before those left in a retired warehouse.
        const inUse = placesIn(warehousesByName.get(singleName.toLowerCase()) ?? [], locationName);
        if (inUse.length > 0) matches = inUse;
      }
      if (matches.length === 0 && singleWarehouse) {
        // Created in the one warehouse, as if the row had named it.
        if (locationName.length > STOCK_PLACE_NAME_MAX) errors.push(`Lager och lagerplats får vara högst ${STOCK_PLACE_NAME_MAX} tecken`);
        singleName ??= DEFAULT_WAREHOUSE_NAME;
        const warehouse = (warehousesByName.get(singleName.toLowerCase()) ?? [])[0];
        const name = warehouse?.name ?? newWarehouses.get(singleName.toLowerCase()) ?? singleName;
        if (!warehouse) newWarehouses.set(singleName.toLowerCase(), name);
        return { ...newPlace(name, locationName), errors, warnings };
      }
      if (matches.length === 0) {
        errors.push(`Lagerplatsen ${locationName} finns inte — ange lager så skapas den`);
        return { target: null, key: "", errors, warnings };
      }
      if (matches.length > 1) {
        // By name: the rows come in whatever order the database reads them.
        const where = matches
          .map((l) => warehouseNameById.get(l.warehouseId) ?? "?")
          .sort((a, b) => a.localeCompare(b, "sv", { numeric: true }))
          .join(", ");
        errors.push(`Lagerplatsen ${locationName} finns i flera lager (${where}) — ange lager`);
        return { target: null, key: "", errors, warnings };
      }
      return found(matches[0]!, warnings);
    },

    // What the commit has to create for the "new" targets that are actually
    // written (a skipped or failed row must not leave an empty warehouse or
    // a place behind): warehouses by name, places as "Lager / Plats" — the
    // preview's "Skapas automatiskt" and the commit's list.
    willCreate(targets: Iterable<StockPlaceTarget>): { warehouses: string[]; stockLocations: string[] } {
      const createWarehouses = new Map<string, string>();
      const createLocations = new Map<string, string>();
      for (const target of targets) {
        if (target.kind !== "new") continue;
        const warehouseKey = target.warehouseName.toLowerCase();
        if (newWarehouses.has(warehouseKey)) createWarehouses.set(warehouseKey, target.warehouseName);
        createLocations.set(newStockPlaceKey(target.warehouseName, target.locationName), `${target.warehouseName} / ${target.locationName}`);
      }
      return { warehouses: [...createWarehouses.values()], stockLocations: [...createLocations.values()] };
    },
  };
}

export type StockPlaceResolver = ReturnType<typeof createStockPlaceResolver>;

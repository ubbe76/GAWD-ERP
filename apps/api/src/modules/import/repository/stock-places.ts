// The places an import file names that do not exist yet — created inside
// the importing transaction, by the ONE rule the planner's resolver
// (service/stock-place-cells.ts) promises in the preview: a warehouse by its
// name, a place by (warehouse, name) without regard to case, as a fast,
// active place (the columns' defaults) unless the caller says otherwise.
// Leaf (schema imports only, Tx), shared by the saldoimport, the article
// file's Huvudplats, the lagerplatsimport and the alternative places.
//
// The caller runs beginWarehouseWrite FIRST in its transaction and
// assertWarehouseLimit after its writes (warehouse-mode.ts) when its plan
// creates anything.
import { and, eq, sql } from "drizzle-orm";
import { stockLocations, warehouses, type Tx } from "@navet/db";

export interface NewImportPlaceFields {
  fixed?: boolean;
  active?: boolean;
  blocked?: boolean;
  blockedNote?: string | null;
}

export async function createImportPlaceWriter(tx: Tx, newWarehouses: string[]) {
  const createdWarehouses: string[] = [];
  const createdLocations: string[] = [];
  const createdLocationIds: string[] = [];
  const warehouseIds = new Map(
    (await tx.select({ id: warehouses.id, name: warehouses.name }).from(warehouses)).map((w) => [w.name.toLowerCase(), w.id])
  );
  for (const name of newWarehouses) {
    if (warehouseIds.has(name.toLowerCase())) continue;
    const [row] = await tx.insert(warehouses).values({ name, active: true }).returning({ id: warehouses.id });
    warehouseIds.set(name.toLowerCase(), row!.id);
    createdWarehouses.push(name);
  }
  const newLocationIds = new Map<string, string>();

  return {
    createdWarehouses,
    /** "Lager / Plats" of every place created, in creation order. */
    createdLocations,
    createdLocationIds,
    // The place's id — an existing one when somebody created it since the
    // plan was made (its own fields are then left as they are).
    async locationFor(warehouseName: string, locationName: string, fields: NewImportPlaceFields = {}): Promise<string> {
      const key = `${warehouseName.toLowerCase()}/${locationName.toLowerCase()}`;
      const known = newLocationIds.get(key);
      if (known) return known;
      const warehouseId = warehouseIds.get(warehouseName.toLowerCase())!;
      const [existing] = await tx
        .select({ id: stockLocations.id })
        .from(stockLocations)
        .where(and(eq(stockLocations.warehouseId, warehouseId), sql`lower(${stockLocations.name}) = ${locationName.toLowerCase()}`));
      let id = existing?.id;
      if (id === undefined) {
        const blocked = fields.blocked === true;
        const [created] = await tx
          .insert(stockLocations)
          .values({
            warehouseId,
            name: locationName,
            active: fields.active ?? true,
            ...(fields.fixed !== undefined ? { fixed: fields.fixed } : {}),
            blocked,
            blockedAt: blocked ? new Date() : null,
            blockedNote: blocked ? (fields.blockedNote ?? null) : null,
          })
          .returning({ id: stockLocations.id });
        id = created!.id;
        createdLocations.push(`${warehouseName} / ${locationName}`);
        createdLocationIds.push(id);
      }
      newLocationIds.set(key, id);
      return id;
    },
    wasCreated(locationId: string): boolean {
      return createdLocationIds.includes(locationId);
    },
  };
}

export type ImportPlaceWriter = Awaited<ReturnType<typeof createImportPlaceWriter>>;

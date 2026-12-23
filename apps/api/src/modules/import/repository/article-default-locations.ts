// Huvudplats in the article file — the commit's half. The caller holds the
// articles whose huvudplats changes locked (article → place, stock.md) and
// has run beginWarehouseWrite when the plan creates places. Here: the
// missing places are created, every target place is locked FOR SHARE in id
// order (a concurrent Spärra or inactivation waits, or is seen), and the
// card's rule is asked AGAIN on what the locks show — the plan read the
// places without any (articleLocationPlaceProblem, the planner's function).
import { asc, eq, inArray } from "drizzle-orm";
import { stockLocations, warehouses, type Tx } from "@navet/db";
import { articleLocationPlaceProblem, type ArticleLocationFacts } from "../../stock/service/article-locations.js";
import { ImportRegisterConflictError } from "../service/import.service.js";
import type { ArticleDefaultLocationPlan } from "../service/articles.js";
import type { ImportPlaceWriter } from "./stock-places.js";

export interface ImportedDefaultLocation {
  /** The article number — for the error text and the caller's lookup. */
  articleNumber: string;
  /** The huvudplats the article has under its lock; null for a new article. */
  currentLocationId: string | null;
  target: ArticleDefaultLocationPlan;
}

const CHUNK = 500;

// articleNumber -> the place id to write as default_location_id.
export async function resolveImportedDefaultLocations(
  tx: Tx,
  items: ImportedDefaultLocation[],
  fallbackLocationId: string,
  placeWriter: ImportPlaceWriter
): Promise<Map<string, string>> {
  const resolved = new Map<string, string>();
  for (const item of items) {
    resolved.set(
      item.articleNumber,
      item.target.kind === "location"
        ? item.target.locationId
        : item.target.kind === "new"
          ? await placeWriter.locationFor(item.target.warehouseName, item.target.locationName)
          : fallbackLocationId
    );
  }
  const ids = [...new Set(items.flatMap((item) => (item.target.kind === "fallback" ? [] : [resolved.get(item.articleNumber)!])))].sort();
  const facts = new Map<string, ArticleLocationFacts>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const part = ids.slice(i, i + CHUNK);
    await tx.select({ id: stockLocations.id }).from(stockLocations).where(inArray(stockLocations.id, part)).orderBy(asc(stockLocations.id)).for("share");
    const rows = await tx
      .select({ id: stockLocations.id, name: stockLocations.name, warehouseName: warehouses.name, active: stockLocations.active, blocked: stockLocations.blocked })
      .from(stockLocations)
      .innerJoin(warehouses, eq(warehouses.id, stockLocations.warehouseId))
      .where(inArray(stockLocations.id, part));
    for (const row of rows) facts.set(row.id, row);
  }
  for (const item of items) {
    if (item.target.kind === "fallback") continue;
    const locationId = resolved.get(item.articleNumber)!;
    if (locationId === item.currentLocationId) continue;
    const problem = articleLocationPlaceProblem(
      { primaryLocationId: locationId, alternativeLocationIds: [] },
      { primaryLocationId: item.currentLocationId, alternativeLocationIds: [] },
      facts
    );
    if (problem) {
      throw new ImportRegisterConflictError(`Artikel ${item.articleNumber}: ${problem} Lagerplatsen ändrades medan importen pågick — förhandsgranska filen igen`);
    }
  }
  return resolved;
}

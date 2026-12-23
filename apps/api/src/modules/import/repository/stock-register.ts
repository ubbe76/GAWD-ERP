// Lagerplatser and Alternativa platser (import och export samlat, steg 1) —
// the import repository's half for the two place files: the planners'
// lookups (StockLocationImportDeps / ArticleLocationImportDeps,
// structurally) and the commits. Every write goes through the stock
// module's own leaves, so the file and the cards obey ONE set of rules:
// createImportPlaceWriter (new places), blockLocationInTx/unblockLocationInTx
// (the whitelisted transitions and their audit detail), locationHoldsStock
// and articleLocationInputProblem/articleLocationPlaceProblem.
//
// Locks: article → place, each sorted on id. The rules the planner asked
// are asked AGAIN under the locks; a difference is an
// ImportRegisterConflictError ("förhandsgranska filen igen"), never a
// silent write of something the preview did not show.
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { articleAlternativeLocations, articles, auditLog, stockLocations, stockTransactions, warehouses, type Db, type Tx } from "@navet/db";
import { locationHoldsStock } from "../../stock/service/location-lifecycle.js";
import { articleLocationInputProblem, articleLocationPlaceProblem, type ArticleLocationFacts } from "../../stock/service/article-locations.js";
import { StockLocationNotEmptyError } from "../../stock/service/stock.errors.js";
import { assertWarehouseLimit, beginWarehouseWrite } from "../../stock/service/warehouse-mode.js";
import {
  STOCK_LOCATION_AUDIT_ENTITY,
  blockLocationInTx,
  locationBlockAuditDetail,
  unblockLocationInTx,
} from "../../stock/repository/location-block.js";
import { ImportRegisterConflictError } from "../service/import.service.js";
import type { StockLocationImportPlan } from "../service/stock-locations.js";
import type { ArticleLocationImportPlan } from "../service/article-locations.js";
import { createImportPlaceWriter } from "./stock-places.js";

const CHUNK = 500;
const chunks = <T>(items: T[]) => Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) => items.slice(i * CHUNK, (i + 1) * CHUNK));
const sorted = (ids: Iterable<string>) => [...new Set(ids)].sort();
const AGAIN = "förhandsgranska filen igen";

export function createStockRegisterImportRepository(db: Db | Tx) {
  return {
    async locationsWithStock(locationIds: string[]): Promise<Set<string>> {
      const found = new Set<string>();
      for (const part of chunks([...new Set(locationIds)])) {
        const rows = await db
          .select({ locationId: stockTransactions.locationId })
          .from(stockTransactions)
          .where(inArray(stockTransactions.locationId, part))
          .groupBy(stockTransactions.locationId, stockTransactions.articleId)
          .having(sql`sum(${stockTransactions.quantityDelta}) <> 0`);
        for (const row of rows) found.add(row.locationId);
      }
      return found;
    },

    // As the card shows them (readArticleLocations): in order, the
    // huvudplats left out.
    async articleAlternativeLocations(articleIds: string[]): Promise<Map<string, string[]>> {
      const map = new Map<string, string[]>();
      for (const part of chunks([...new Set(articleIds)])) {
        const rows = await db
          .select({
            articleId: articleAlternativeLocations.articleId,
            locationId: articleAlternativeLocations.locationId,
            primaryLocationId: articles.defaultLocationId,
          })
          .from(articleAlternativeLocations)
          .innerJoin(articles, eq(articles.id, articleAlternativeLocations.articleId))
          .where(inArray(articleAlternativeLocations.articleId, part))
          .orderBy(asc(articleAlternativeLocations.articleId), asc(articleAlternativeLocations.sortOrder));
        for (const row of rows) {
          if (row.locationId === row.primaryLocationId) continue;
          map.set(row.articleId, [...(map.get(row.articleId) ?? []), row.locationId]);
        }
      }
      return map;
    },

    async executeStockLocationPlan(plan: StockLocationImportPlan, userId: string | null = null) {
      return db.transaction(async (tx) => {
        // Flera lager off: a new place, a new warehouse or a reactivated
        // place can put a second warehouse in use — the rule's begin FIRST,
        // its count after the writes (warehouse-mode.ts).
        const mayAddWarehouse = plan.creates.length > 0 || plan.updates.some((u) => u.active === true);
        const single = mayAddWarehouse ? await beginWarehouseWrite(tx) : false;

        const audit = async (action: "blocked" | "unblocked", locationId: string, detail: ReturnType<typeof locationBlockAuditDetail>) => {
          await tx.insert(auditLog).values({ entityType: STOCK_LOCATION_AUDIT_ENTITY, entityId: locationId, action, detail, userId });
        };

        const placeWriter = await createImportPlaceWriter(tx, plan.willCreate.warehouses);
        for (const create of plan.creates) {
          const id = await placeWriter.locationFor(create.warehouseName, create.locationName, {
            fixed: create.fixed,
            active: create.active,
            blocked: create.blocked,
            blockedNote: create.blockedNote,
          });
          if (!placeWriter.wasCreated(id)) {
            throw new ImportRegisterConflictError(
              `Lagerplatsen ${create.warehouseName} — ${create.locationName} skapades medan importen pågick — ${AGAIN}`
            );
          }
          // A place created blocked logs "blocked", like the register's.
          if (create.blocked) {
            await audit(
              "blocked",
              id,
              locationBlockAuditDetail({ name: create.locationName, warehouseName: create.warehouseName }, create.blockedNote, {
                articlesWithStock: 0,
                defaultForArticles: 0,
              })
            );
          }
        }

        // The places the plan changes: their rows locked in id order, then
        // the plan's rules asked again against what the locks show.
        const ids = sorted(plan.updates.map((u) => u.locationId));
        const current = new Map<string, { name: string; warehouseName: string | null; active: boolean; blocked: boolean }>();
        for (const part of chunks(ids)) {
          const rows = await tx
            .select({ id: stockLocations.id, name: stockLocations.name, warehouseId: stockLocations.warehouseId, active: stockLocations.active, blocked: stockLocations.blocked })
            .from(stockLocations)
            .where(inArray(stockLocations.id, part))
            .orderBy(asc(stockLocations.id))
            .for("no key update");
          const names = new Map(
            (await tx.select({ id: warehouses.id, name: warehouses.name }).from(warehouses).where(inArray(warehouses.id, [...new Set(rows.map((r) => r.warehouseId))]))).map(
              (w) => [w.id, w.name]
            )
          );
          for (const row of rows) current.set(row.id, { name: row.name, warehouseName: names.get(row.warehouseId) ?? null, active: row.active, blocked: row.blocked });
        }
        let updated = 0;
        for (const update of plan.updates) {
          const place = current.get(update.locationId);
          if (!place || place.blocked !== update.expectBlocked) {
            throw new ImportRegisterConflictError(`Lagerplatsen ${update.label} ändrades medan importen pågick — ${AGAIN}`);
          }
          if (update.active === false && place.active && (await locationHoldsStock(tx, update.locationId))) {
            throw new ImportRegisterConflictError(`${new StockLocationNotEmptyError(update.label).message} — ${AGAIN}`);
          }
          const set: { fixed?: boolean; active?: boolean; blockedNote?: string } = {};
          if (update.fixed !== undefined) set.fixed = update.fixed;
          if (update.active !== undefined) set.active = update.active;
          if (update.blockedNote !== undefined) set.blockedNote = update.blockedNote;
          if (Object.keys(set).length > 0) await tx.update(stockLocations).set(set).where(eq(stockLocations.id, update.locationId));
          if (update.block) {
            const impact = await blockLocationInTx(tx, update.locationId, update.block.note);
            await audit("blocked", update.locationId, locationBlockAuditDetail(place, update.block.note, impact));
          }
          if (update.unblock) {
            const { previousNote, ...impact } = await unblockLocationInTx(tx, update.locationId);
            // The note is gone with the spärr; the log keeps what it said.
            await audit("unblocked", update.locationId, locationBlockAuditDetail(place, previousNote, impact));
          }
          updated += 1;
        }

        if (single) await assertWarehouseLimit(tx);
        return {
          created: placeWriter.createdLocations.length,
          updated,
          registersCreated: { units: [] as string[], articleGroups: [] as string[], warehouses: placeWriter.createdWarehouses },
        };
      });
    },

    async executeArticleLocationPlan(plan: ArticleLocationImportPlan) {
      return db.transaction(async (tx) => {
        const creates = plan.willCreate.warehouses.length > 0 || plan.willCreate.stockLocations.length > 0;
        const single = creates ? await beginWarehouseWrite(tx) : false;

        // Article → place, as in every draw and in PUT /articles/:id/locations:
        // the articles FOR NO KEY UPDATE (a draw reads either the old order
        // or the new one), then the new sets' places FOR SHARE (a Spärra or
        // a cleanup of the place waits, or is waited for and then seen).
        const primaryOf = new Map<string, string | null>();
        for (const part of chunks(sorted(plan.sets.map((s) => s.articleId)))) {
          const rows = await tx
            .select({ id: articles.id, defaultLocationId: articles.defaultLocationId })
            .from(articles)
            .where(inArray(articles.id, part))
            .orderBy(asc(articles.id))
            .for("no key update");
          for (const row of rows) primaryOf.set(row.id, row.defaultLocationId);
        }

        const placeWriter = await createImportPlaceWriter(tx, plan.willCreate.warehouses);
        const resolved: { articleId: string; articleNumber: string; locationIds: string[] }[] = [];
        for (const set of plan.sets) {
          const locationIds: string[] = [];
          for (const place of set.places) {
            locationIds.push(place.kind === "location" ? place.locationId : await placeWriter.locationFor(place.warehouseName, place.locationName));
          }
          resolved.push({ articleId: set.articleId, articleNumber: set.articleNumber, locationIds });
        }

        const facts = new Map<string, ArticleLocationFacts>();
        const placeIds = sorted([...resolved.flatMap((s) => s.locationIds), ...[...primaryOf.values()].filter((id): id is string => id !== null)]);
        for (const part of chunks(sorted(resolved.flatMap((s) => s.locationIds)))) {
          await tx.select({ id: stockLocations.id }).from(stockLocations).where(inArray(stockLocations.id, part)).orderBy(asc(stockLocations.id)).for("share");
        }
        for (const part of chunks(placeIds)) {
          const rows = await tx
            .select({ id: stockLocations.id, name: stockLocations.name, warehouseName: warehouses.name, active: stockLocations.active, blocked: stockLocations.blocked })
            .from(stockLocations)
            .innerJoin(warehouses, eq(warehouses.id, stockLocations.warehouseId))
            .where(inArray(stockLocations.id, part));
          for (const row of rows) facts.set(row.id, row);
        }
        const currentSets = new Map<string, string[]>();
        for (const part of chunks(resolved.map((s) => s.articleId))) {
          const rows = await tx
            .select({ articleId: articleAlternativeLocations.articleId, locationId: articleAlternativeLocations.locationId })
            .from(articleAlternativeLocations)
            .where(inArray(articleAlternativeLocations.articleId, part));
          for (const row of rows) currentSets.set(row.articleId, [...(currentSets.get(row.articleId) ?? []), row.locationId]);
        }

        // The card's rules again, on what the locks show.
        for (const set of resolved) {
          if (!primaryOf.has(set.articleId)) {
            throw new ImportRegisterConflictError(`Artikeln ${set.articleNumber} finns inte längre — ${AGAIN}`);
          }
          const input = { primaryLocationId: primaryOf.get(set.articleId) ?? null, alternativeLocationIds: set.locationIds };
          const problem =
            articleLocationInputProblem(input) ??
            articleLocationPlaceProblem(
              input,
              { primaryLocationId: input.primaryLocationId, alternativeLocationIds: currentSets.get(set.articleId) ?? [] },
              facts
            );
          if (problem) {
            throw new ImportRegisterConflictError(`Artikel ${set.articleNumber}: ${problem} Platserna ändrades medan importen pågick — ${AGAIN}`);
          }
        }

        for (const part of chunks(resolved)) {
          await tx.delete(articleAlternativeLocations).where(inArray(articleAlternativeLocations.articleId, part.map((s) => s.articleId)));
          const values = part.flatMap((s) => s.locationIds.map((locationId, i) => ({ articleId: s.articleId, locationId, sortOrder: i + 1 })));
          for (const insert of chunks(values)) await tx.insert(articleAlternativeLocations).values(insert);
        }

        if (single) await assertWarehouseLimit(tx);
        return {
          created: 0,
          updated: resolved.length,
          registersCreated: {
            units: [] as string[],
            articleGroups: [] as string[],
            warehouses: placeWriter.createdWarehouses,
            stockLocations: placeWriter.createdLocations,
          },
        };
      });
    },
  };
}

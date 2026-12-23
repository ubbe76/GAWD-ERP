import { and, eq, inArray, sql } from "drizzle-orm";
import { articles, stockBatches, stockCountSessions, stockLocations, stockTransactions, warehouses, type Db, type Tx } from "@navet/db";
import { FALLBACK_LOCATION_NAME, getOrCreateFallbackLocation, resolveStockLocation, usableArticleLocations } from "../../stock/service/location-resolver.js";
import { assertLocationNotUnderCount } from "../../stock/service/count-guard.js";
import { deactivateEmptyLocation } from "../../stock/service/location-lifecycle.js";
import { lockArticlesForOutflow } from "../../stock/service/outflow-locations.js";
import { allocateBatchOutflow, withBatchRemainder } from "../../stock/service/outflow-allocation.js";
import { articleTrackingByIds } from "../../stock/service/batch-tracking.js";
import { getOrCreateBatch } from "../../stock/service/batches.js";
import { assertSerialsOutOfStock, lockSerials } from "../../stock/service/serial-numbers.js";
import { BatchNotTrackedError, SerialQuantityNotIntegerError } from "../../stock/service/batch.errors.js";
import { batchCellQuantity, batchCellsForArticles } from "../../stock/repository/batch-balances.js";
import { STOCK_IMPORT_NOTE, stockBatchCellKey, stockBatchKey, type StockBalanceImportPlan } from "../service/stock-balances.js";
import { round4 } from "@navet/shared";
import { createImportPlaceWriter } from "./stock-places.js";
import { assertWarehouseLimit, beginWarehouseWrite, findDefaultWarehouse, readMultipleWarehouses } from "../../stock/service/warehouse-mode.js";

// Lagersaldon (#3) — the import repository's stock half: the planner's
// lookups (StockBalanceImportDeps, structurally) and the commit. Kept in its
// own leaf so import.repository.ts does not grow a stock module of its own;
// every write goes through the stock module's leaves (resolveStockLocation,
// assertLocationNotUnderCount, deactivateEmptyLocation) like any other
// stock_transactions writer.

const CHUNK = 500;
const chunks = <T>(items: T[]) => Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) => items.slice(i * CHUNK, (i + 1) * CHUNK));

// A decrease of `quantity` on the place, split over its batches (#8).
// Serienummer (steg 4): whole styck, the place's numbers oldest first, their
// rows locked (the article lock is held; the place is resolved).
async function decreaseParts(tx: Tx, articleId: string, locationId: string, quantity: number, serial: boolean) {
  if (serial && !Number.isInteger(quantity)) {
    const [article] = await tx.select({ articleNumber: articles.articleNumber }).from(articles).where(eq(articles.id, articleId));
    throw new SerialQuantityNotIntegerError(article?.articleNumber ?? articleId, quantity);
  }
  const cells = await batchCellsForArticles(tx, [articleId], { locationIds: [locationId] });
  const allocation = allocateBatchOutflow(quantity, [], cells, { locationId });
  if (serial) await lockSerials(tx, allocation.parts.flatMap((part) => (part.batchId ? [part.batchId] : [])));
  return withBatchRemainder(allocation.parts, allocation.remainder, locationId).map((part) => ({
    quantity: -part.quantity,
    batchId: part.batchId ?? null,
  }));
}

// The places an open, blocking stock count covers.
async function locationsUnderCount(db: Db | Tx): Promise<Set<string>> {
  const rows = await db
    .select({ locationId: stockCountSessions.locationId })
    .from(stockCountSessions)
    .where(and(eq(stockCountSessions.status, "open"), eq(stockCountSessions.blocksTransactions, true)));
  return new Set(rows.map((row) => row.locationId));
}

export function createStockBalanceImportRepository(db: Db | Tx) {
  return {
    // Flera lager off (warehouse-mode.ts): the planner keeps the file to the
    // one warehouse — defaultWarehouse is the one a place goes into.
    async stockPlaces() {
      const [warehouseRows, locationRows, multipleWarehouses, defaultWarehouse] = await Promise.all([
        db.select({ id: warehouses.id, name: warehouses.name, active: warehouses.active }).from(warehouses),
        db
          .select({
            id: stockLocations.id,
            warehouseId: stockLocations.warehouseId,
            name: stockLocations.name,
            // The flags: read by the planners that judge a place (Huvudplats,
            // Lagerplatser, Alternativa platser).
            active: stockLocations.active,
            blocked: stockLocations.blocked,
            blockedNote: stockLocations.blockedNote,
            fixed: stockLocations.fixed,
          })
          .from(stockLocations),
        readMultipleWarehouses(db),
        findDefaultWarehouse(db),
      ]);
      return { warehouses: warehouseRows, locations: locationRows, multipleWarehouses, defaultWarehouseName: defaultWarehouse?.name ?? null };
    },

    // The resolver's own rule (0186): the huvudplats when it is active and
    // not blocked, else the first such alternative place — the same function
    // resolveStockLocation calls, so the preview never says one place where
    // the commit writes another.
    async usableArticleLocations(articleIds: string[]) {
      return usableArticleLocations(db, articleIds);
    },

    async fallbackLocationId() {
      const [row] = await db
        .select({ id: stockLocations.id })
        .from(stockLocations)
        .where(eq(stockLocations.name, FALLBACK_LOCATION_NAME))
        .limit(1);
      return row?.id ?? null;
    },

    async stockBalances(articleIds: string[]) {
      const map = new Map<string, number>();
      for (const part of chunks([...new Set(articleIds)])) {
        if (part.length === 0) continue;
        const rows = await db
          .select({
            articleId: stockTransactions.articleId,
            locationId: stockTransactions.locationId,
            quantity: sql<string>`sum(${stockTransactions.quantityDelta})`,
          })
          .from(stockTransactions)
          .where(inArray(stockTransactions.articleId, part))
          .groupBy(stockTransactions.articleId, stockTransactions.locationId);
        for (const row of rows) map.set(`${row.articleId}|${row.locationId}`, Number(row.quantity));
      }
      return map;
    },

    // Batch (#8): today's balance per cell for the batchstyrda articles the
    // file names a batch for (the planner's key, stockBatchCellKey).
    async stockBatchBalances(articleIds: string[]) {
      const map = new Map<string, number>();
      for (const cell of await batchCellsForArticles(db, articleIds)) {
        map.set(stockBatchCellKey(cell.articleId, cell.locationId, cell.batchId === null ? null : cell.batchNumber), cell.quantity);
      }
      return map;
    },

    // Etapp 2: the dates of the batches those articles have today.
    async stockBatchDates(articleIds: string[]) {
      const map = new Map<string, { expiresOn: string | null; batchDate: string | null; kind?: "batch" | "serial" }>();
      for (const part of chunks([...new Set(articleIds)])) {
        if (part.length === 0) continue;
        const rows = await db
          .select({
            articleId: stockBatches.articleId,
            batchNumber: stockBatches.batchNumber,
            expiresOn: stockBatches.expiresOn,
            batchDate: stockBatches.batchDate,
            kind: stockBatches.kind,
          })
          .from(stockBatches)
          .where(inArray(stockBatches.articleId, part));
        for (const row of rows) {
          map.set(stockBatchKey(row.articleId, row.batchNumber), { expiresOn: row.expiresOn, batchDate: row.batchDate, kind: row.kind });
        }
      }
      return map;
    },

    async locationsUnderCount() {
      return locationsUnderCount(db);
    },

    // One transaction: the missing warehouses and locations first, then per
    // row the place resolved, the frysvakt checked, the balance read AGAIN
    // inside the transaction and the difference booked — the plan's numbers
    // are the preview's, not the truth at commit time. The reads and the
    // inserts go in sets where a row's own answer cannot differ (below);
    // the order of the locks and of the log's rows is the file's.
    async executeStockBalancePlan(plan: StockBalanceImportPlan) {
      return db.transaction(async (tx) => {
        // Flera lager off: the plan named one warehouse at most, but a
        // warehouse or place created meanwhile could make it two — checked
        // once every row's place is resolved, below. Only when the plan
        // creates something: the rule's advisory lock is held to commit (a
        // batch preview holds it until its rollback).
        const creates = plan.willCreate.warehouses.length > 0 || plan.willCreate.stockLocations.length > 0;
        const single = creates ? await beginWarehouseWrite(tx) : false;
        const placeWriter = await createImportPlaceWriter(tx, plan.willCreate.warehouses);
        const locationFor = placeWriter.locationFor;

        // Batch (#8). The flag is read FOR KEY SHARE (a flag change in
        // progress is waited out), and every batchstyrd article of the plan
        // takes the article lock the draws take — sorted, in one go, BEFORE
        // any place is resolved (article → place): a decrease is an outflow
        // from the article's cells. Then the batches the plan names are
        // created in (article, number) order, so two imports never wait on
        // each other crosswise in the unique index (the sort is stable and
        // ignores case, so the file's first spelling is the one kept); they all get this
        // transaction's time, and the number decides their order (beslut 16).
        const sorts = await articleTrackingByIds(tx, plan.balances.map((row) => row.articleId));
        const trackedIds = new Set(sorts.keys());
        await lockArticlesForOutflow(tx, [...trackedIds]);
        const batchIds = new Map<string, string>();
        const named = plan.balances.flatMap((row) =>
          row.batch?.kind === "named"
            ? [
                {
                  articleId: row.articleId,
                  batchNumber: row.batch.batchNumber,
                  batchDate: row.batchDate ?? null,
                  expiresOn: row.expiresOn ?? null,
                  kind: row.serial ? ("serial" as const) : ("batch" as const),
                },
              ]
            : []
        );
        // Etapp 2: the dates the file gives each batch (the plan refuses two
        // different ones) — set when the batch is created or lacks them; a
        // batch with another date keeps it ("keep": the plan warned).
        const datesByBatch = new Map<string, { batchDate: string | null; expiresOn: string | null }>();
        for (const item of named) {
          const key = `${item.articleId}|${item.batchNumber.toLocaleLowerCase("sv")}`;
          const dates = datesByBatch.get(key) ?? { batchDate: null, expiresOn: null };
          datesByBatch.set(key, { batchDate: dates.batchDate ?? item.batchDate, expiresOn: dates.expiresOn ?? item.expiresOn });
        }
        named.sort((a, b) => (a.articleId < b.articleId ? -1 : a.articleId > b.articleId ? 1 : a.batchNumber.toLocaleLowerCase("sv").localeCompare(b.batchNumber.toLocaleLowerCase("sv"), "sv", { numeric: true })));
        for (const row of plan.balances) {
          // The article stopped being batchstyrd between the plan and here.
          if (row.batch !== null && !trackedIds.has(row.articleId)) {
            const [article] = await tx.select({ articleNumber: articles.articleNumber }).from(articles).where(eq(articles.id, row.articleId));
            throw new BatchNotTrackedError(article?.articleNumber ?? row.articleId);
          }
        }
        for (const item of named) {
          const key = `${item.articleId}|${item.batchNumber.toLocaleLowerCase("sv")}`;
          if (batchIds.has(key)) continue;
          const dates = datesByBatch.get(key)!;
          batchIds.set(
            key,
            (
              await getOrCreateBatch(tx, {
                articleId: item.articleId,
                batchNumber: item.batchNumber,
                origin: "import",
                batchDate: dates.batchDate,
                expiresOn: dates.expiresOn,
                onExpiryMismatch: "keep",
                // 0215: the row's sort — a number that exists as the other
                // one is refused (409 batch-kind-mismatch; the plan says so).
                kind: item.kind,
              })
            ).id
          );
        }

        // The place of every row first (article → place), then the serial
        // number rows the plan books, locked sorted on id — last in the lock
        // order (serial-numbers.ts) — before anything is booked.
        //
        // The rows are decided one by one in the file's order, as before,
        // but what the usual row needs is read in sets (a query or three
        // per row was most of a large file's time): which of the named
        // places are active, which places a blocking count covers, and the
        // articles' own places. A row whose answer is not the usual one — a
        // place that is unknown or retired, a place under count — goes
        // through the stock module's own function, which revives or throws
        // exactly as it did.
        const activePlaces = new Set<string>();
        const namedPlaces = [...new Set(plan.balances.flatMap((row) => (row.target.kind === "location" ? [row.target.locationId] : [])))];
        for (const part of chunks(namedPlaces)) {
          const rows = await tx
            .select({ id: stockLocations.id })
            .from(stockLocations)
            .where(and(inArray(stockLocations.id, part), eq(stockLocations.active, true)));
          for (const row of rows) activePlaces.add(row.id);
        }
        const underCount = await locationsUnderCount(tx);
        // articleId -> its usable place, for the rows without a place from
        // the current row on. Read again after a place was revived: a later
        // row's article may have that place as its huvudplats.
        let usable: Map<string, string> | null = null;
        let fallbackPlace: string | null = null;
        const rowLocations: string[] = [];
        for (const [index, row] of plan.balances.entries()) {
          let locationId: string;
          if (row.target.kind === "default") {
            if (usable === null) {
              usable = await usableArticleLocations(
                tx,
                plan.balances.slice(index).flatMap((later) => (later.target.kind === "default" ? [later.articleId] : []))
              );
            }
            locationId = usable.get(row.articleId) ?? (fallbackPlace ??= await getOrCreateFallbackLocation(tx));
          } else {
            let justCreated = false;
            if (row.target.kind === "location") {
              locationId = row.target.locationId;
            } else if (row.target.kind === "new") {
              locationId = await locationFor(row.target.warehouseName, row.target.locationName);
              justCreated = !activePlaces.has(locationId) && placeWriter.wasCreated(locationId);
            } else {
              // Lagerplats "***": the one reservplats, whatever Lager the
              // file names — never a second place by that name
              // (StockLocationNameReservedError).
              locationId = fallbackPlace ??= await getOrCreateFallbackLocation(tx);
            }
            if (!activePlaces.has(locationId)) {
              // A place this transaction just created is active. Any other
              // one is unknown (404) or retired (revived here).
              if (!justCreated) {
                await resolveStockLocation(tx, row.articleId, locationId);
                usable = null;
              }
              activePlaces.add(locationId);
            }
          }
          if (underCount.has(locationId)) await assertLocationNotUnderCount(tx, locationId);
          rowLocations.push(locationId);
        }
        if (single) await assertWarehouseLimit(tx);
        const serialKey = (row: (typeof plan.balances)[number]) =>
          row.serial && row.batch?.kind === "named" ? batchIds.get(`${row.articleId}|${row.batch.batchNumber.toLocaleLowerCase("sv")}`)! : null;
        await lockSerials(tx, plan.balances.flatMap((row) => serialKey(row) ?? []));

        let created = 0;
        let updated = 0;
        const stockRow = (row: (typeof plan.balances)[number], locationId: string, delta: number, part: { quantity: number; batchId: string | null }) => ({
          articleId: row.articleId,
          locationId,
          quantityDelta: String(part.quantity),
          transactionType: "inventory_adjustment" as const,
          // Inflows only carry a cost (D0); an outflow is worth what the stock was.
          unitCost: delta > 0 && row.unitCost !== null ? String(row.unitCost) : null,
          note: STOCK_IMPORT_NOTE,
          batchId: part.batchId,
        });

        // One row of a batch- or serienummerstyrd article: its cells, its
        // locks and its draw order are per row, so it is booked on its own.
        const bookTrackedRow = async (index: number) => {
          const row = plan.balances[index]!;
          const locationId = rowLocations[index]!;
          // Antal is the balance of the whole place — or, with Batch, of
          // that cell (null = the Okänd cell); the difference is booked there.
          const batchId =
            row.batch?.kind === "named" ? batchIds.get(`${row.articleId}|${row.batch.batchNumber.toLocaleLowerCase("sv")}`)! : null;
          let current: number;
          if (row.batch === null) {
            const [balance] = await tx
              .select({ quantity: sql<string>`coalesce(sum(${stockTransactions.quantityDelta}), 0)` })
              .from(stockTransactions)
              .where(and(eq(stockTransactions.articleId, row.articleId), eq(stockTransactions.locationId, locationId)));
            current = Number(balance!.quantity);
          } else {
            current = await batchCellQuantity(tx, row.articleId, locationId, batchId);
          }
          const delta = round4(row.quantity - current);
          // Serienummer: a number put in stock must not stand anywhere
          // (here it stands nowhere on this place — the delta is +1).
          if (row.serial && delta > 0) await assertSerialsOutOfStock(tx, [batchId!]);
          if (delta === 0) {
            // A row that only filled in its batch's dates (above).
            if (row.datesOnly) updated++;
            return;
          }
          // Without Batch an increase is Okänd. A decrease of a batchstyrd
          // article's whole place is taken from the place's batches oldest
          // first (Okänd first, what they do not cover as Okänd) — the pure
          // rule with the place chosen, as a negative justering; one row per
          // batch.
          const parts: { quantity: number; batchId: string | null }[] =
            row.batch === null && delta < 0
              ? await decreaseParts(tx, row.articleId, locationId, -delta, sorts.get(row.articleId) === "serial")
              : [{ quantity: delta, batchId }];
          await tx.insert(stockTransactions).values(parts.map((part) => stockRow(row, locationId, delta, part)));
          if (delta < 0) await deactivateEmptyLocation(tx, locationId);
          if (current === 0) created++;
          else updated++;
        };

        // The rows of articles without batch or serial numbers — nearly
        // every row of a file — are booked in sets: their balances read in
        // one query (again inside the transaction, as each row's was) and
        // their rows inserted in one statement, in the file's order. What
        // a single row did is kept by where a set ends:
        //  - at a tracked row, so the log's rows stay in the file's order;
        //  - before a second row of the same article and place (two rows
        //    the plan took for different places), so it reads the first
        //    one's booking;
        //  - right after a decrease on a place that may be retired, so
        //    deactivateEmptyLocation runs with exactly the rows before it
        //    booked. A fast place and "***" are never retired (the
        //    function's own first answer), so they do not end a set.
        const placeKinds = new Map<string, { fixed: boolean; name: string }>();
        for (const part of chunks([...new Set(rowLocations)])) {
          const rows = await tx
            .select({ id: stockLocations.id, fixed: stockLocations.fixed, name: stockLocations.name })
            .from(stockLocations)
            .where(inArray(stockLocations.id, part));
          for (const row of rows) placeKinds.set(row.id, row);
        }
        const neverRetired = (locationId: string) => {
          const place = placeKinds.get(locationId);
          return place !== undefined && (place.fixed || place.name === FALLBACK_LOCATION_NAME);
        };
        const pairKey = (index: number) => `${plan.balances[index]!.articleId}|${rowLocations[index]!}`;
        let pending: number[] = [];
        const pendingPairs = new Set<string>();
        const bookPending = async () => {
          if (pending.length === 0) return;
          const balances = new Map<string, number>();
          const sums = await tx
            .select({
              articleId: stockTransactions.articleId,
              locationId: stockTransactions.locationId,
              quantity: sql<string>`sum(${stockTransactions.quantityDelta})`,
            })
            .from(stockTransactions)
            .where(inArray(stockTransactions.articleId, [...new Set(pending.map((index) => plan.balances[index]!.articleId))]))
            .groupBy(stockTransactions.articleId, stockTransactions.locationId);
          for (const sum of sums) balances.set(`${sum.articleId}|${sum.locationId}`, Number(sum.quantity));
          let values: ReturnType<typeof stockRow>[] = [];
          const insert = async () => {
            if (values.length > 0) await tx.insert(stockTransactions).values(values);
            values = [];
          };
          for (const index of pending) {
            const row = plan.balances[index]!;
            const locationId = rowLocations[index]!;
            const current = balances.get(pairKey(index)) ?? 0;
            const delta = round4(row.quantity - current);
            if (delta === 0) {
              if (row.datesOnly) updated++;
              continue;
            }
            values.push(stockRow(row, locationId, delta, { quantity: delta, batchId: null }));
            if (current === 0) created++;
            else updated++;
            if (delta < 0 && !neverRetired(locationId)) {
              await insert();
              await deactivateEmptyLocation(tx, locationId);
            }
          }
          await insert();
          pending = [];
          pendingPairs.clear();
        };
        for (const [index, row] of plan.balances.entries()) {
          if (trackedIds.has(row.articleId)) {
            await bookPending();
            await bookTrackedRow(index);
            continue;
          }
          const pair = pairKey(index);
          if (pendingPairs.has(pair) || pending.length >= CHUNK) await bookPending();
          pending.push(index);
          pendingPairs.add(pair);
        }
        await bookPending();
        return {
          created,
          updated,
          registersCreated: { units: [], articleGroups: [], warehouses: placeWriter.createdWarehouses, stockLocations: placeWriter.createdLocations },
        };
      });
    },
  };
}

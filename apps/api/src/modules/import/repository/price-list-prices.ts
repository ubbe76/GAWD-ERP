// Prislistepriser (import och export samlat, steg 1) — the planner's lookups
// (PriceListPriceImportDeps, structurally) and the commit.
//
// Locks as prisjusteringen (price-adjustment/repository/price-writers.ts):
// the lists FOR SHARE in id order (their currency is what the plan read),
// then the pairs' existing price_list_rows FOR UPDATE in id order in one
// statement, before any write — never the pair's advisory lock, since one
// file can name thousands of pairs. The set of each pair is diffed against
// the rows the lock shows, not against the plan's read. A step another
// writer inserts meanwhile meets the unique index (the service answers a
// unique violation as "förhandsgranska igen").
import { and, asc, eq, inArray } from "drizzle-orm";
import { priceListRows, priceLists, type Db, type Tx } from "@navet/db";
import { round4 } from "@navet/shared";
import { ImportRegisterConflictError } from "../service/import.service.js";
import type { ExistingPriceList, ExistingPriceListRow, PriceListPriceImportPlan } from "../service/price-list-prices.js";

const CHUNK = 500;
const chunks = <T>(items: T[]) => Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) => items.slice(i * CHUNK, (i + 1) * CHUNK));
const pairKey = (priceListId: string, articleId: string) => `${priceListId}\u0000${articleId}`;

export function createPriceListPriceImportRepository(db: Db | Tx) {
  return {
    async priceListsForImport(): Promise<ExistingPriceList[]> {
      return db
        .select({ id: priceLists.id, code: priceLists.code, name: priceLists.name, currency: priceLists.currency })
        .from(priceLists)
        .orderBy(asc(priceLists.code));
    },

    async priceListRowsFor(priceListIds: string[], articleIds: string[]): Promise<ExistingPriceListRow[]> {
      const rows: ExistingPriceListRow[] = [];
      if (priceListIds.length === 0) return rows;
      for (const part of chunks([...new Set(articleIds)])) {
        rows.push(
          ...(await db
            .select({
              priceListId: priceListRows.priceListId,
              articleId: priceListRows.articleId,
              fromQuantity: priceListRows.fromQuantity,
              unitPrice: priceListRows.unitPrice,
            })
            .from(priceListRows)
            .where(and(inArray(priceListRows.priceListId, priceListIds), inArray(priceListRows.articleId, part))))
        );
      }
      return rows;
    },

    async executePriceListPricePlan(plan: PriceListPriceImportPlan) {
      return db.transaction(async (tx) => {
        const listIdByCode = new Map<string, string>();
        const createdLists: string[] = [];
        for (const list of plan.newPriceLists) {
          const [row] = await tx.insert(priceLists).values(list).returning({ id: priceLists.id });
          listIdByCode.set(list.code.toLowerCase(), row!.id);
          createdLists.push(list.name === list.code ? list.code : `${list.code} · ${list.name}`);
        }

        // The existing lists: held FOR SHARE (a currency change waits) and
        // their currency compared with what the plan read.
        const existingIds = [...new Set(plan.pairs.flatMap((p) => (p.priceListId ? [p.priceListId] : [])))].sort();
        const currencies = new Map<string, string>();
        if (existingIds.length > 0) {
          const rows = await tx
            .select({ id: priceLists.id, currency: priceLists.currency })
            .from(priceLists)
            .where(inArray(priceLists.id, existingIds))
            .orderBy(asc(priceLists.id))
            .for("share");
          for (const row of rows) currencies.set(row.id, row.currency);
        }
        for (const pair of plan.pairs) {
          if (pair.priceListId && currencies.get(pair.priceListId) !== pair.expectCurrency) {
            throw new ImportRegisterConflictError(`Prislistan ${pair.priceListCode} ändrades medan importen pågick — förhandsgranska filen igen`);
          }
        }

        const wanted = new Map<string, { priceListId: string; articleId: string; steps: Map<number, number> }>();
        for (const pair of plan.pairs) {
          const priceListId = pair.priceListId ?? listIdByCode.get(pair.priceListCode.toLowerCase())!;
          wanted.set(pairKey(priceListId, pair.articleId), {
            priceListId,
            articleId: pair.articleId,
            steps: new Map(pair.steps.map((s) => [round4(s.fromQuantity), round4(s.unitPrice)])),
          });
        }

        // The pairs' rows in id order, locked before any write. Chunked on
        // the article (ids sorted), each chunk in id order.
        const locked: { id: string; priceListId: string; articleId: string; fromQuantity: string; unitPrice: string }[] = [];
        if (existingIds.length > 0) {
          const articleIds = [...new Set(plan.pairs.filter((p) => p.priceListId).map((p) => p.articleId))].sort();
          for (const part of chunks(articleIds)) {
            locked.push(
              ...(await tx
                .select({
                  id: priceListRows.id,
                  priceListId: priceListRows.priceListId,
                  articleId: priceListRows.articleId,
                  fromQuantity: priceListRows.fromQuantity,
                  unitPrice: priceListRows.unitPrice,
                })
                .from(priceListRows)
                .where(and(inArray(priceListRows.priceListId, existingIds), inArray(priceListRows.articleId, part)))
                .orderBy(asc(priceListRows.id))
                .for("update"))
            );
          }
        }

        const hadRows = new Set<string>();
        const deletes: string[] = [];
        for (const row of locked) {
          const key = pairKey(row.priceListId, row.articleId);
          const pair = wanted.get(key);
          if (!pair) continue; // a row of the same list and article of ANOTHER pair's cross product
          hadRows.add(key);
          const step = round4(Number(row.fromQuantity));
          const price = pair.steps.get(step);
          if (price === undefined) deletes.push(row.id);
          else {
            pair.steps.delete(step);
            if (round4(Number(row.unitPrice)) !== price) await tx.update(priceListRows).set({ unitPrice: String(price) }).where(eq(priceListRows.id, row.id));
          }
        }
        for (const part of chunks(deletes)) await tx.delete(priceListRows).where(inArray(priceListRows.id, part));
        const inserts = [...wanted.values()].flatMap((pair) =>
          [...pair.steps]
            .sort(([a], [b]) => a - b)
            .map(([fromQuantity, unitPrice]) => ({
              priceListId: pair.priceListId,
              articleId: pair.articleId,
              fromQuantity: String(fromQuantity),
              unitPrice: String(unitPrice),
            }))
        );
        for (const part of chunks(inserts)) await tx.insert(priceListRows).values(part);

        // Counted per (price list, article): a pair that had no rows is
        // created, one whose set was replaced is updated.
        return {
          created: wanted.size - hadRows.size,
          updated: hadRows.size,
          registersCreated: { units: [] as string[], articleGroups: [] as string[], priceLists: createdLists },
        };
      });
    },
  };
}

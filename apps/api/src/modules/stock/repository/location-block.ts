// Spärra lagerplats / Släpp spärr — the two whitelisted transitions (0185)
// inside the caller's transaction, and what the händelselogg says about
// them. Leaf (schema imports only, Tx), so the register's card
// (stock.repository.ts) and the lagerplatsimport make the SAME transition
// and write the SAME audit detail.
import { and, eq, ne, sql } from "drizzle-orm";
import { articles, stockLocations, stockTransactions, type Db, type Tx } from "@navet/db";
import { FALLBACK_LOCATION_NAME } from "../service/outflow-allocation.js";
import {
  FallbackLocationNotBlockableError,
  StockLocationAlreadyBlockedError,
  StockLocationNotBlockedError,
  StockLocationNotFoundError,
} from "../service/stock.errors.js";

export const STOCK_LOCATION_AUDIT_ENTITY = "stock_location";

export interface LocationBlockImpact {
  articlesWithStock: number;
  defaultForArticles: number;
}

// The audit row's detail for blocked/unblocked — one shape for every writer.
export function locationBlockAuditDetail(
  place: { name: string; warehouseName: string | null },
  note: string | null,
  impact: LocationBlockImpact
) {
  return {
    name: place.name,
    warehouseName: place.warehouseName,
    note,
    articlesWithStock: impact.articlesWithStock,
    defaultForArticles: impact.defaultForArticles,
  };
}

// What Spärra/Släpp spärr tells the user afterwards: the articles whose
// balance on the place is not 0, and those that have it as their Lagerplats
// (their inflows go to the next place while it is blocked). Read after the
// UPDATE — which waited for any draw holding the place — so a draw that
// committed meanwhile is counted.
export async function blockImpact(dbc: Db | Tx, id: string): Promise<LocationBlockImpact> {
  const [[withStock], [defaults]] = await Promise.all([
    dbc
      .select({ n: sql<number>`count(*)::int` })
      .from(
        dbc
          .select({ articleId: stockTransactions.articleId })
          .from(stockTransactions)
          .where(eq(stockTransactions.locationId, id))
          .groupBy(stockTransactions.articleId)
          .having(sql`sum(${stockTransactions.quantityDelta}) <> 0`)
          .as("with_stock")
      ),
    dbc.select({ n: sql<number>`count(*)::int` }).from(articles).where(eq(articles.defaultLocationId, id)),
  ]);
  return { articlesWithStock: withStock?.n ?? 0, defaultForArticles: defaults?.n ?? 0 };
}

// Spärra: ONE conditional UPDATE (open, not "***"), so two simultaneous
// blocks give one winner. The UPDATE waits for draws holding the place FOR
// SHARE (outflow-locations.ts) and draws after it see blocked = true. No
// stock_transactions row: a spärr is a property of the place.
export async function blockLocationInTx(tx: Tx, id: string, note: string | null): Promise<LocationBlockImpact> {
  const [row] = await tx
    .update(stockLocations)
    .set({ blocked: true, blockedAt: new Date(), blockedNote: note })
    .where(and(eq(stockLocations.id, id), eq(stockLocations.blocked, false), ne(stockLocations.name, FALLBACK_LOCATION_NAME)))
    .returning({ id: stockLocations.id });
  if (!row) {
    const [current] = await tx
      .select({ name: stockLocations.name, blocked: stockLocations.blocked })
      .from(stockLocations)
      .where(eq(stockLocations.id, id));
    if (!current) throw new StockLocationNotFoundError(id);
    if (current.blocked) throw new StockLocationAlreadyBlockedError(current.name);
    throw new FallbackLocationNotBlockableError();
  }
  return blockImpact(tx, id);
}

// Släpp spärr: the mirror — only a blocked place, the time and note cleared.
// previousNote is for the audit row only (read unlocked first).
export async function unblockLocationInTx(tx: Tx, id: string): Promise<LocationBlockImpact & { previousNote: string | null }> {
  const [before] = await tx.select({ note: stockLocations.blockedNote }).from(stockLocations).where(eq(stockLocations.id, id));
  const [row] = await tx
    .update(stockLocations)
    .set({ blocked: false, blockedAt: null, blockedNote: null })
    .where(and(eq(stockLocations.id, id), eq(stockLocations.blocked, true)))
    .returning({ id: stockLocations.id });
  if (!row) {
    const [current] = await tx.select({ name: stockLocations.name }).from(stockLocations).where(eq(stockLocations.id, id));
    if (!current) throw new StockLocationNotFoundError(id);
    throw new StockLocationNotBlockedError(current.name);
  }
  return { previousNote: before?.note ?? null, ...(await blockImpact(tx, id)) };
}

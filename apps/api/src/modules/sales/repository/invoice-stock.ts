import { alias } from "drizzle-orm/pg-core";
import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import {
  articles,
  invoiceRowLocations,
  invoiceRows,
  stockBatches,
  stockLocations,
  stockTransactions,
  warehouses,
  type Db,
  type Tx,
} from "@navet/db";
import { round4 } from "@navet/shared";
import { batchAgeDateSql } from "../../stock/repository/batch-balances.js";
import { trackedSql } from "../../stock/service/batch-tracking.js";
import { assertLocationNotUnderCount } from "../../stock/service/count-guard.js";
import { deactivateEmptyLocation } from "../../stock/service/location-lifecycle.js";
import { resolveStockLocation } from "../../stock/service/location-resolver.js";
import { compareBatches } from "../../stock/service/outflow-allocation.js";
import { allocateOutflowLocations, lockArticlesForOutflow } from "../../stock/service/outflow-locations.js";
import { assertSerialsOutOfStock, deliverySerialArticles, lockSerials } from "../../stock/service/serial-numbers.js";
import { stockedArticleIds } from "../../stock/service/stocked-article.js";
import { InvoiceStockReturnAmbiguousError, InvoiceStockSerialAtDeliveryError } from "../service/sales.errors.js";

// Dra från lagret (0259): an invoice made by hand can take its goods out of
// stock at Utfärda. A leaf (`Tx`), called by issueInvoice in TWO steps so the
// lock order is deliverBatch's (articles → order rows → order header →
// places): lockInvoiceStockDraw before the order rows are locked,
// bookInvoiceStock last in the transaction. Everything rolls back together —
// a refused draw burns no FA number.
//
// EN rule for which rows: an article row that bills no order row and no
// shipment. An order row's goods left with its utleverans, so drawing them
// here too would take them twice. Tjänster are never stocked.
//
// The movements are ordinary `sales_delivery` rows (the demand's consumption
// and the stock log count them as any delivery), with reference_id = the
// INVOICE's id, which is how the log tells the two apart.

const drawnRow = (invoiceId: string) =>
  and(
    eq(invoiceRows.invoiceId, invoiceId),
    isNotNull(invoiceRows.articleId),
    isNull(invoiceRows.salesOrderRowId),
    isNull(invoiceRows.shipmentId)
  );

// What a row moved, for the event log — the article's base unit.
export interface InvoiceStockMovement {
  articleNumber: string;
  quantity: number;
}

// Step 1, for an invoice that draws: every article FOR NO KEY UPDATE, sorted
// (the outflows' lock) — before issueInvoice locks the order rows.
export async function lockInvoiceStockDraw(tx: Tx, invoiceId: string): Promise<void> {
  const rows = await tx.select({ articleId: invoiceRows.articleId }).from(invoiceRows).where(drawnRow(invoiceId));
  const articleIds = [...new Set(rows.map((row) => row.articleId!))];
  if (articleIds.length === 0) return;
  await lockArticlesForOutflow(tx, articleIds);
  // Serienummer skapas: Vid utleverans — the number is given on the delivery
  // row, and an invoice has none: say so instead of letting the styck leave
  // without its number. Read under the lock (a change of Spårning takes the
  // article FOR UPDATE), so what is checked here is what the draw sees.
  const atDelivery = await deliverySerialArticles(tx, articleIds);
  const first = [...atDelivery.values()].map((article) => article.articleNumber).sort()[0];
  if (first !== undefined) throw new InvoiceStockSerialAtDeliveryError(first);
}

// Step 2: the draw. Automatiskt per row, exactly as an utleverans without a
// chosen place — a shortage is booked as a minus, never refused.
export async function drawInvoiceStock(tx: Tx, invoiceId: string, userId: string): Promise<InvoiceStockMovement[]> {
  const rows = await tx
    .select({ id: invoiceRows.id, articleId: invoiceRows.articleId, articleNumber: articles.articleNumber, quantity: invoiceRows.quantity })
    .from(invoiceRows)
    .innerJoin(articles, eq(articles.id, invoiceRows.articleId))
    .where(drawnRow(invoiceId))
    .orderBy(asc(invoiceRows.createdAt), asc(invoiceRows.id));
  const stocked = await stockedArticleIds(tx, rows.map((row) => row.articleId!));
  const moved: InvoiceStockMovement[] = [];
  for (const row of rows) {
    const articleId = row.articleId!;
    if (!stocked.has(articleId)) continue;
    const quantity = Number(row.quantity);
    const parts = await allocateOutflowLocations(tx, articleId, quantity);
    const places = [...new Set(parts.map((part) => part.locationId))];
    for (const place of places) await assertLocationNotUnderCount(tx, place);
    await bookParts(
      tx,
      { invoiceId, invoiceRowId: row.id, articleId, userId, sign: -1 },
      parts.map((part) => ({ locationId: part.locationId, batchId: part.batchId ?? null, quantity: part.quantity }))
    );
    // The draw may have emptied a temporary location.
    for (const place of places) await deactivateEmptyLocation(tx, place);
    moved.push({ articleNumber: row.articleNumber, quantity });
  }
  return moved;
}

interface StockPart {
  locationId: string;
  batchId: string | null;
  quantity: number;
}

// One stock row and one invoice_row_locations part per (place, batch), the
// stock rows in one INSERT — matched back on (place, batch).
async function bookParts(
  tx: Tx,
  row: { invoiceId: string; invoiceRowId: string; articleId: string; userId: string; sign: 1 | -1 },
  parts: StockPart[]
): Promise<void> {
  if (parts.length === 0) return;
  const movements = await tx
    .insert(stockTransactions)
    .values(
      parts.map((part) => ({
        articleId: row.articleId,
        locationId: part.locationId,
        quantityDelta: String(row.sign * part.quantity),
        transactionType: "sales_delivery" as const,
        referenceId: row.invoiceId,
        createdBy: row.userId,
        batchId: part.batchId,
      }))
    )
    .returning({ id: stockTransactions.id, locationId: stockTransactions.locationId, batchId: stockTransactions.batchId });
  const movementOf = new Map(movements.map((m) => [partKey(m.locationId, m.batchId), m.id]));
  await tx.insert(invoiceRowLocations).values(
    parts.map((part) => ({
      invoiceRowId: row.invoiceRowId,
      locationId: part.locationId,
      quantity: String(part.quantity),
      stockTransactionId: movementOf.get(partKey(part.locationId, part.batchId))!,
    }))
  );
}

const partKey = (locationId: string, batchId: string | null) => `${locationId}|${batchId ?? ""}`;

// Lägg tillbaka i lagret on a credit note: each credit row puts back what the
// source row it mirrors (credited_row_id) drew, on the same places and in the
// same batches — at most what is still out (drawn less what other credit
// notes put back; the source invoice is locked by issueInvoice, so two credit
// notes of one invoice come here one at a time). A row added by hand, or one
// whose article was changed, mirrors nothing and moves nothing.
//
// An inflow like Ångra utleverans: no unit_cost, an emptied place is
// reactivated by the explicit resolve, and a serial number that has come
// back some other way is refused (409 serial-already-in-stock).
export async function returnInvoiceStock(tx: Tx, creditId: string, userId: string): Promise<InvoiceStockMovement[]> {
  const sources = alias(invoiceRows, "source_rows");
  const rows = await tx
    .select({
      id: invoiceRows.id,
      sourceId: sources.id,
      articleId: sources.articleId,
      articleNumber: articles.articleNumber,
      quantity: invoiceRows.quantity,
    })
    .from(invoiceRows)
    .innerJoin(sources, and(eq(sources.id, invoiceRows.creditedRowId), eq(sources.articleId, invoiceRows.articleId)))
    .innerJoin(articles, eq(articles.id, sources.articleId))
    .where(eq(invoiceRows.invoiceId, creditId))
    .orderBy(asc(invoiceRows.createdAt), asc(invoiceRows.id));
  if (rows.length === 0) return [];
  const remaining = await partsStillOut(tx, [...new Set(rows.map((row) => row.sourceId))]);

  const planned: { row: (typeof rows)[number]; parts: StockPart[]; quantity: number }[] = [];
  const serialIds: string[] = [];
  for (const row of rows) {
    const out = (remaining.get(row.sourceId) ?? []).filter((part) => part.quantity > 0);
    const total = round4(out.reduce((sum, part) => sum + part.quantity, 0));
    const quantity = Math.min(Number(row.quantity), total);
    if (quantity <= 0) continue;
    // Part of a row that went out in several batches (or with serial
    // numbers): which of them came back is not known here, and a guess would
    // be a false trace.
    if (quantity < total && (new Set(out.map((part) => part.batchId)).size > 1 || out.some((part) => part.serial))) {
      throw new InvoiceStockReturnAmbiguousError(row.articleNumber);
    }
    const parts: StockPart[] = [];
    let left = quantity;
    for (const part of out) {
      if (left <= 0) break;
      const taken = Math.min(left, part.quantity);
      parts.push({ locationId: part.locationId, batchId: part.batchId, quantity: taken });
      if (part.serial && part.batchId) serialIds.push(part.batchId);
      // Two rows of this credit note may mirror the same source row.
      part.quantity = round4(part.quantity - taken);
      left = round4(left - taken);
    }
    planned.push({ row, parts, quantity });
  }

  // The places first (one check each), then the serial numbers' rows sorted —
  // last in the lock order, as Ångra utleverans takes them.
  const checked = new Set<string>();
  for (const { row, parts } of planned) {
    for (const part of parts) {
      await resolveStockLocation(tx, row.articleId!, part.locationId);
      if (!checked.has(part.locationId)) await assertLocationNotUnderCount(tx, part.locationId);
      checked.add(part.locationId);
    }
  }
  await lockSerials(tx, serialIds);
  await assertSerialsOutOfStock(tx, serialIds);
  for (const { row, parts } of planned) {
    await bookParts(tx, { invoiceId: creditId, invoiceRowId: row.id, articleId: row.articleId!, userId, sign: 1 }, parts);
  }
  return planned.map(({ row, quantity }) => ({ articleNumber: row.articleNumber, quantity }));
}

// Per source row: what it drew less what the credit notes have put back, per
// (place, batch) — ordered by place and batch, never by id.
async function partsStillOut(tx: Tx, sourceRowIds: string[]) {
  const columns = {
    invoiceRowId: invoiceRows.id,
    creditedRowId: invoiceRows.creditedRowId,
    locationId: invoiceRowLocations.locationId,
    batchId: stockTransactions.batchId,
    batchKind: stockBatches.kind,
    quantity: invoiceRowLocations.quantity,
  };
  const read = () =>
    tx
      .select(columns)
      .from(invoiceRowLocations)
      .innerJoin(invoiceRows, eq(invoiceRows.id, invoiceRowLocations.invoiceRowId))
      .innerJoin(stockTransactions, eq(stockTransactions.id, invoiceRowLocations.stockTransactionId))
      .innerJoin(stockLocations, eq(stockLocations.id, invoiceRowLocations.locationId))
      .innerJoin(warehouses, eq(warehouses.id, stockLocations.warehouseId))
      .leftJoin(stockBatches, eq(stockBatches.id, stockTransactions.batchId));
  const order = [asc(warehouses.name), asc(stockLocations.name), asc(stockBatches.batchNumber)] as const;
  const drawn = await read().where(inArray(invoiceRows.id, sourceRowIds)).orderBy(...order);
  const returned = await read().where(inArray(invoiceRows.creditedRowId, sourceRowIds)).orderBy(...order);
  const back = new Map<string, number>();
  for (const part of returned) {
    const key = `${part.creditedRowId}|${partKey(part.locationId, part.batchId)}`;
    back.set(key, round4((back.get(key) ?? 0) + Number(part.quantity)));
  }
  const result = new Map<string, (StockPart & { serial: boolean })[]>();
  for (const part of drawn) {
    const key = `${part.invoiceRowId}|${partKey(part.locationId, part.batchId)}`;
    const quantity = round4(Number(part.quantity) - (back.get(key) ?? 0));
    result.set(part.invoiceRowId, [
      ...(result.get(part.invoiceRowId) ?? []),
      { locationId: part.locationId, batchId: part.batchId, quantity, serial: part.batchKind === "serial" },
    ]);
  }
  return result;
}

// Where each of the invoice's rows was taken from (or put back) — EN läsare
// for the card and the PDF's Batch/Serienummer lines. In compareBatches order
// (Okänd first, then FEFO), as the delivered batches are; `tracked` = the
// article is lagerspårad now (its batches are printed only then).
export interface InvoiceRowStockPart {
  warehouseName: string;
  locationName: string;
  quantity: number;
  batchId: string | null;
  batchNumber: string | null;
  batchKind: "batch" | "serial" | null;
  tracked: boolean;
}

export async function invoiceRowStockParts(db: Db | Tx, invoiceId: string): Promise<Map<string, InvoiceRowStockPart[]>> {
  const rows = await db
    .select({
      invoiceRowId: invoiceRowLocations.invoiceRowId,
      warehouseName: warehouses.name,
      locationName: stockLocations.name,
      quantity: invoiceRowLocations.quantity,
      batchId: stockTransactions.batchId,
      batchNumber: stockBatches.batchNumber,
      batchKind: stockBatches.kind,
      batchCreatedAt: stockBatches.createdAt,
      expiresOn: stockBatches.expiresOn,
      batchAgeDate: batchAgeDateSql,
      tracked: trackedSql(),
    })
    .from(invoiceRowLocations)
    .innerJoin(invoiceRows, eq(invoiceRows.id, invoiceRowLocations.invoiceRowId))
    .innerJoin(articles, eq(articles.id, invoiceRows.articleId))
    .innerJoin(stockTransactions, eq(stockTransactions.id, invoiceRowLocations.stockTransactionId))
    .innerJoin(stockLocations, eq(stockLocations.id, invoiceRowLocations.locationId))
    .innerJoin(warehouses, eq(warehouses.id, stockLocations.warehouseId))
    .leftJoin(stockBatches, eq(stockBatches.id, stockTransactions.batchId))
    .where(eq(invoiceRows.invoiceId, invoiceId))
    .orderBy(asc(warehouses.name), asc(stockLocations.name));
  const result = new Map<string, InvoiceRowStockPart[]>();
  for (const { invoiceRowId, batchCreatedAt: _created, expiresOn: _expires, batchAgeDate: _age, ...part } of [...rows].sort(compareBatches)) {
    result.set(invoiceRowId, [...(result.get(invoiceRowId) ?? []), { ...part, quantity: Number(part.quantity) }]);
  }
  return result;
}

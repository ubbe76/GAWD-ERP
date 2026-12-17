import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
import { articleSupplierPriceBreaks, articleSuppliers, articles, customerPrices, priceListRows, type Tx } from "@navet/db";
import type { PriceAdjustmentKind } from "@navet/shared";
import { pluginEvents } from "../../system/service/plugin-events.js";
import { samePrice } from "../service/adjust-price.js";
import { priceKey } from "./price-selection.js";

// Prisjustering — the conditional price writes, in the caller's transaction.
// Apply and Ångra are the same operation with the prices swapped: a price is
// written only while it still is `expect` ("manuellt vinner"); otherwise the
// row is `changed`, or `removed` when the price no longer exists.
//
// Lock order (after the adjustment's own row, which the caller holds): the
// kind's target rows in ID ORDER, in one statement each, before any write —
//   standard, sales: articles FOR NO KEY UPDATE (writeStandardCostInTx's and
//     the article UPDATE's own lock mode, so a TO or a stock row referencing
//     the article is not held up);
//   supplier: article_suppliers FOR NO KEY UPDATE, then their staffel rows
//     FOR UPDATE — catalog row before staffel, as updateArticleSupplier
//     (the row's UPDATE, then replacePriceBreaks);
//   price_list, customer: the price rows FOR UPDATE ordered by id, as the
//     article card's replace-the-staffel PUT reads its pair's rows
//     (article-sales-prices.ts). The pair's advisory lock is deliberately
//     NOT taken: an adjustment may hold 5 000 pairs (the advisory locks
//     live in the shared lock table), and it never diffs a set — each write
//     is one row's compare-and-set under its row lock.
// Two adjustments applied at once therefore meet in the same order, and so
// does an adjustment and a writer of ONE row of the kind. A writer of several
// rows in another order can still deadlock with it (Postgres aborts one,
// 40P01): updateArticleSupplier with isPrimary locks its row and then demotes
// the article's other catalog row, applyOrderConfirmation locks catalog rows
// in article order. Accepted: the window is one statement wide, the user
// gets an error and can press again, and the job retries on its next tick.

export interface PriceWrite {
  // price_adjustment_rows.id
  rowId: string;
  articleId: string | null;
  articleSupplierId: string | null;
  priceListId: string | null;
  customerId: string | null;
  fromQuantity: string;
  // The price the row must still have, and the one to write.
  expect: string;
  write: string;
}

export type PriceWriteResult = "written" | "changed" | "removed";

// The article module's standard-price writer in this transaction (app.ts
// wires writeStandardCostInTx — the ONE writer, with the history row and
// article.updated), same seam as the purchase module's.
export type StandardCostWriterInTx = (tx: Tx, articleId: string, standardCost: number) => Promise<unknown>;

function distinct(values: (string | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => v !== null))].sort();
}

function decide(current: string | null | undefined, expect: string): PriceWriteResult {
  if (current === undefined) return "removed";
  // A price that was cleared (or a customer rule that became a discount) is
  // a changed price, not a missing one.
  if (current === null || !samePrice(current, expect)) return "changed";
  return "written";
}

async function writeArticlePrices(
  tx: Tx,
  column: "standardCost" | "salesPrice",
  writes: PriceWrite[],
  writeStandardCost: StandardCostWriterInTx
): Promise<Map<string, PriceWriteResult>> {
  const results = new Map<string, PriceWriteResult>();
  const ids = distinct(writes.map((w) => w.articleId));
  const locked =
    ids.length === 0
      ? []
      : await tx
          .select({ id: articles.id, price: articles[column] })
          .from(articles)
          .where(inArray(articles.id, ids))
          .orderBy(asc(articles.id))
          .for("no key update");
  const current = new Map(locked.map((r) => [r.id, r.price]));
  for (const w of writes) {
    // article_id is cleared when the article is deleted.
    const result = w.articleId === null ? "removed" : decide(current.get(w.articleId), w.expect);
    results.set(w.rowId, result);
    if (result !== "written" || w.articleId === null) continue;
    if (column === "standardCost") {
      await writeStandardCost(tx, w.articleId, Number(w.write));
    } else {
      // The trigger nav_article_sales_price_history writes the history.
      const [row] = await tx
        .update(articles)
        .set({ salesPrice: w.write, updatedAt: new Date() })
        .where(eq(articles.id, w.articleId))
        .returning({ id: articles.id, articleNumber: articles.articleNumber });
      // Tillägg: as the article's own UPDATE (updateArticleRow).
      if (row && !samePrice(w.expect, w.write)) {
        await pluginEvents.emit(tx, { type: "article.updated", entityId: row.id, entityNumber: row.articleNumber });
      }
    }
  }
  return results;
}

// The deferred triggers on article_suppliers / article_supplier_price_breaks
// take the catalog's price-history snapshot at commit.
async function writeSupplierPrices(tx: Tx, writes: PriceWrite[]): Promise<Map<string, PriceWriteResult>> {
  const results = new Map<string, PriceWriteResult>();
  const ids = distinct(writes.map((w) => w.articleSupplierId));
  if (ids.length === 0) {
    for (const w of writes) results.set(w.rowId, "removed");
    return results;
  }
  const catalog = await tx
    .select({ id: articleSuppliers.id, price: articleSuppliers.price })
    .from(articleSuppliers)
    .where(inArray(articleSuppliers.id, ids))
    .orderBy(asc(articleSuppliers.id))
    .for("no key update");
  const breaks = await tx
    .select({
      id: articleSupplierPriceBreaks.id,
      articleSupplierId: articleSupplierPriceBreaks.articleSupplierId,
      fromQuantity: articleSupplierPriceBreaks.fromQuantity,
      price: articleSupplierPriceBreaks.price,
    })
    .from(articleSupplierPriceBreaks)
    .where(inArray(articleSupplierPriceBreaks.articleSupplierId, ids))
    .orderBy(asc(articleSupplierPriceBreaks.id))
    .for("update");
  const base = new Map(catalog.map((r) => [r.id, r.price]));
  const steps = new Map(breaks.map((r) => [priceKey.supplier(r.articleSupplierId, r.fromQuantity), r]));
  for (const w of writes) {
    if (w.articleSupplierId === null) {
      results.set(w.rowId, "removed");
      continue;
    }
    if (Number(w.fromQuantity) === 1) {
      const result = decide(base.get(w.articleSupplierId), w.expect);
      results.set(w.rowId, result);
      if (result === "written") {
        await tx.update(articleSuppliers).set({ price: w.write }).where(eq(articleSuppliers.id, w.articleSupplierId));
      }
      continue;
    }
    const step = steps.get(priceKey.supplier(w.articleSupplierId, w.fromQuantity));
    const result = decide(step?.price, w.expect);
    results.set(w.rowId, result);
    if (result === "written") {
      await tx.update(articleSupplierPriceBreaks).set({ price: w.write }).where(eq(articleSupplierPriceBreaks.id, step!.id));
    }
  }
  return results;
}

async function writePriceListPrices(tx: Tx, writes: PriceWrite[]): Promise<Map<string, PriceWriteResult>> {
  const results = new Map<string, PriceWriteResult>();
  const listIds = distinct(writes.map((w) => w.priceListId));
  const articleIds = distinct(writes.map((w) => w.articleId));
  const rows =
    listIds.length === 0 || articleIds.length === 0
      ? []
      : await tx
          .select({
            id: priceListRows.id,
            priceListId: priceListRows.priceListId,
            articleId: priceListRows.articleId,
            fromQuantity: priceListRows.fromQuantity,
            price: priceListRows.unitPrice,
          })
          .from(priceListRows)
          .where(and(inArray(priceListRows.priceListId, listIds), inArray(priceListRows.articleId, articleIds)))
          .orderBy(asc(priceListRows.id))
          .for("update");
  const current = new Map(rows.map((r) => [priceKey.priceList(r.priceListId, r.articleId, r.fromQuantity), r]));
  for (const w of writes) {
    const found =
      w.priceListId === null || w.articleId === null ? undefined : current.get(priceKey.priceList(w.priceListId, w.articleId, w.fromQuantity));
    const result = decide(found?.price, w.expect);
    results.set(w.rowId, result);
    if (result === "written") await tx.update(priceListRows).set({ unitPrice: w.write }).where(eq(priceListRows.id, found!.id));
  }
  return results;
}

async function writeCustomerPrices(tx: Tx, writes: PriceWrite[]): Promise<Map<string, PriceWriteResult>> {
  const results = new Map<string, PriceWriteResult>();
  const customerIds = distinct(writes.map((w) => w.customerId));
  const articleIds = distinct(writes.map((w) => w.articleId));
  const rows =
    customerIds.length === 0 || articleIds.length === 0
      ? []
      : await tx
          .select({
            id: customerPrices.id,
            customerId: customerPrices.customerId,
            articleId: customerPrices.articleId,
            fromQuantity: customerPrices.fromQuantity,
            price: customerPrices.unitPrice,
          })
          .from(customerPrices)
          .where(
            and(
              inArray(customerPrices.customerId, customerIds),
              inArray(customerPrices.articleId, articleIds),
              isNotNull(customerPrices.articleId)
            )
          )
          .orderBy(asc(customerPrices.id))
          .for("update");
  const current = new Map(rows.map((r) => [priceKey.customer(r.customerId, r.articleId!, r.fromQuantity), r]));
  for (const w of writes) {
    const found =
      w.customerId === null || w.articleId === null ? undefined : current.get(priceKey.customer(w.customerId, w.articleId, w.fromQuantity));
    // found.price null = the rule now carries a discount instead of a price.
    const result = found === undefined ? "removed" : decide(found.price, w.expect);
    results.set(w.rowId, result);
    if (result === "written") await tx.update(customerPrices).set({ unitPrice: w.write }).where(eq(customerPrices.id, found!.id));
  }
  return results;
}

export async function writePricesInTx(
  tx: Tx,
  kind: PriceAdjustmentKind,
  writes: PriceWrite[],
  writeStandardCost: StandardCostWriterInTx
): Promise<Map<string, PriceWriteResult>> {
  switch (kind) {
    case "standard":
      return writeArticlePrices(tx, "standardCost", writes, writeStandardCost);
    case "sales":
      return writeArticlePrices(tx, "salesPrice", writes, writeStandardCost);
    case "supplier":
      return writeSupplierPrices(tx, writes);
    case "price_list":
      return writePriceListPrices(tx, writes);
    case "customer":
      return writeCustomerPrices(tx, writes);
  }
}

import { and, eq, exists, inArray, isNotNull, sql, type SQL } from "drizzle-orm";
import {
  articleSupplierPriceBreaks,
  articleSuppliers,
  articles,
  customerPrices,
  customers,
  priceListRows,
  priceLists,
  suppliers,
  type Db,
  type Tx,
} from "@navet/db";
import { ilikePattern, round4, SEK, type PriceAdjustmentKind, type PriceAdjustmentSelection } from "@navet/shared";
import { articleSearchCondition } from "../../article/repository/article-search.js";

// Prisjustering — the prices a selection holds, as they are NOW. One reader
// per price kind behind selectPrices; the preview, the stale check on save
// and nothing else read it. Unlocked: applying compares each price again
// under its row lock (price-writers.ts).

export interface SelectedPrice {
  // The price's natural key (the format is documented on
  // price_adjustment_rows.row_key).
  key: string;
  articleId: string;
  articleNumber: string;
  articleName: string;
  // Supplier, price list or customer; null for standard and sales.
  partner: string | null;
  articleSupplierId: string | null;
  priceListId: string | null;
  customerId: string | null;
  fromQuantity: number;
  currency: string;
  price: number;
}

// A step's quantity in a key: the column's four decimals without trailing
// zeros ("1", "10", "2.5") — "10" and "10.0000" are the same step.
export function quantityKey(fromQuantity: number | string): string {
  return String(round4(Number(fromQuantity)));
}

export const priceKey = {
  supplier: (articleSupplierId: string, fromQuantity: number | string) => `${articleSupplierId}:${quantityKey(fromQuantity)}`,
  article: (articleId: string) => articleId,
  priceList: (priceListId: string, articleId: string, fromQuantity: number | string) =>
    `${priceListId}:${articleId}:${quantityKey(fromQuantity)}`,
  customer: (customerId: string, articleId: string, fromQuantity: number | string) =>
    `${customerId}:${articleId}:${quantityKey(fromQuantity)}`,
};

// The article part of the selection — the same for every kind. Leverantör is
// not here: the supplier kind reads it as the catalog row's supplier, the
// others as the article's huvudleverantör (primarySupplierCondition).
function articleConditions(dbc: Db | Tx, selection: PriceAdjustmentSelection): SQL[] {
  const conditions: SQL[] = [];
  if (selection.articleGroupIds && selection.articleGroupIds.length > 0) {
    conditions.push(inArray(articles.groupId, selection.articleGroupIds));
  }
  if (selection.articleTypes && selection.articleTypes.length > 0) conditions.push(inArray(articles.type, selection.articleTypes));
  if (selection.articleCodeId) conditions.push(eq(articles.articleCodeId, selection.articleCodeId));
  // The register's own search (number, benämning, partners' article numbers).
  if (selection.search) conditions.push(articleSearchCondition(dbc, ilikePattern(selection.search)));
  if (selection.activeOnly) conditions.push(eq(articles.active, true));
  return conditions;
}

function primarySupplierCondition(dbc: Db | Tx, supplierId: string | undefined): SQL[] {
  if (!supplierId) return [];
  return [
    exists(
      dbc
        .select({ one: sql`1` })
        .from(articleSuppliers)
        .where(
          and(eq(articleSuppliers.articleId, articles.id), eq(articleSuppliers.supplierId, supplierId), eq(articleSuppliers.isPrimary, true))
        )
    ),
  ];
}

// `limit` rows at most per query; the caller asks for one more than it may
// hold and refuses the selection when it gets it.
async function supplierPrices(dbc: Db | Tx, selection: PriceAdjustmentSelection, limit: number): Promise<SelectedPrice[]> {
  const where = and(
    ...articleConditions(dbc, selection),
    selection.supplierId ? eq(articleSuppliers.supplierId, selection.supplierId) : undefined,
    selection.currency ? eq(articleSuppliers.currency, selection.currency) : undefined
  );
  const columns = {
    articleSupplierId: articleSuppliers.id,
    articleId: articles.id,
    articleNumber: articles.articleNumber,
    articleName: articles.name,
    partner: suppliers.name,
    currency: articleSuppliers.currency,
  };
  const [base, breaks] = await Promise.all([
    // Grundpriset; a catalog row without a price is not in the selection.
    dbc
      .select({ ...columns, price: articleSuppliers.price })
      .from(articleSuppliers)
      .innerJoin(articles, eq(articles.id, articleSuppliers.articleId))
      .innerJoin(suppliers, eq(suppliers.id, articleSuppliers.supplierId))
      .where(and(where, isNotNull(articleSuppliers.price)))
      .limit(limit),
    // Staffeln follows — each step a price of its own.
    dbc
      .select({ ...columns, price: articleSupplierPriceBreaks.price, fromQuantity: articleSupplierPriceBreaks.fromQuantity })
      .from(articleSupplierPriceBreaks)
      .innerJoin(articleSuppliers, eq(articleSuppliers.id, articleSupplierPriceBreaks.articleSupplierId))
      .innerJoin(articles, eq(articles.id, articleSuppliers.articleId))
      .innerJoin(suppliers, eq(suppliers.id, articleSuppliers.supplierId))
      .where(where)
      .limit(limit),
  ]);
  return [...base.map((r) => ({ ...r, fromQuantity: "1" })), ...breaks].map((r) => ({
    key: priceKey.supplier(r.articleSupplierId, r.fromQuantity),
    articleId: r.articleId,
    articleNumber: r.articleNumber,
    articleName: r.articleName,
    partner: r.partner,
    articleSupplierId: r.articleSupplierId,
    priceListId: null,
    customerId: null,
    fromQuantity: Number(r.fromQuantity),
    currency: r.currency,
    price: Number(r.price),
  }));
}

// Standardpris and the article's own försäljningspris: one price per
// article, in SEK.
async function articlePrices(
  dbc: Db | Tx,
  column: typeof articles.standardCost | typeof articles.salesPrice,
  selection: PriceAdjustmentSelection,
  limit: number
): Promise<SelectedPrice[]> {
  const rows = await dbc
    .select({ articleId: articles.id, articleNumber: articles.articleNumber, articleName: articles.name, price: column })
    .from(articles)
    .where(and(...articleConditions(dbc, selection), ...primarySupplierCondition(dbc, selection.supplierId), isNotNull(column)))
    .limit(limit);
  return rows.map((r) => ({
    key: priceKey.article(r.articleId),
    articleId: r.articleId,
    articleNumber: r.articleNumber,
    articleName: r.articleName,
    partner: null,
    articleSupplierId: null,
    priceListId: null,
    customerId: null,
    fromQuantity: 1,
    currency: SEK,
    price: Number(r.price),
  }));
}

async function priceListPrices(dbc: Db | Tx, selection: PriceAdjustmentSelection, limit: number): Promise<SelectedPrice[]> {
  const rows = await dbc
    .select({
      priceListId: priceLists.id,
      articleId: articles.id,
      articleNumber: articles.articleNumber,
      articleName: articles.name,
      partner: priceLists.name,
      currency: priceLists.currency,
      fromQuantity: priceListRows.fromQuantity,
      price: priceListRows.unitPrice,
    })
    .from(priceListRows)
    .innerJoin(priceLists, eq(priceLists.id, priceListRows.priceListId))
    .innerJoin(articles, eq(articles.id, priceListRows.articleId))
    .where(
      and(
        ...articleConditions(dbc, selection),
        ...primarySupplierCondition(dbc, selection.supplierId),
        selection.priceListId ? eq(priceListRows.priceListId, selection.priceListId) : undefined,
        selection.currency ? eq(priceLists.currency, selection.currency) : undefined
      )
    )
    .limit(limit);
  return rows.map((r) => ({
    key: priceKey.priceList(r.priceListId, r.articleId, r.fromQuantity),
    articleId: r.articleId,
    articleNumber: r.articleNumber,
    articleName: r.articleName,
    partner: r.partner,
    articleSupplierId: null,
    priceListId: r.priceListId,
    customerId: null,
    fromQuantity: Number(r.fromQuantity),
    currency: r.currency,
    price: Number(r.price),
  }));
}

// Kundpriser: only the rules on an ARTICLE that carry a PRICE — not the
// discount rules, not the varugrupp rules, not the ställpris. The currency
// is the customer's (customer rules apply in the customer's currency).
async function customerPriceRows(dbc: Db | Tx, selection: PriceAdjustmentSelection, limit: number): Promise<SelectedPrice[]> {
  const rows = await dbc
    .select({
      customerId: customers.id,
      articleId: articles.id,
      articleNumber: articles.articleNumber,
      articleName: articles.name,
      partner: customers.name,
      currency: customers.currency,
      fromQuantity: customerPrices.fromQuantity,
      price: customerPrices.unitPrice,
    })
    .from(customerPrices)
    .innerJoin(customers, eq(customers.id, customerPrices.customerId))
    .innerJoin(articles, eq(articles.id, customerPrices.articleId))
    .where(
      and(
        ...articleConditions(dbc, selection),
        ...primarySupplierCondition(dbc, selection.supplierId),
        isNotNull(customerPrices.unitPrice),
        selection.customerId ? eq(customerPrices.customerId, selection.customerId) : undefined,
        selection.currency ? eq(customers.currency, selection.currency) : undefined
      )
    )
    .limit(limit);
  return rows.map((r) => ({
    key: priceKey.customer(r.customerId, r.articleId, r.fromQuantity),
    articleId: r.articleId,
    articleNumber: r.articleNumber,
    articleName: r.articleName,
    partner: r.partner,
    articleSupplierId: null,
    priceListId: null,
    customerId: r.customerId,
    fromQuantity: Number(r.fromQuantity),
    currency: r.currency,
    price: Number(r.price),
  }));
}

// The selection's prices, sorted on article number, partner and step.
// Returns up to `limit` rows per query — more than the caller's maximum
// means the selection is too wide.
export async function selectPrices(
  dbc: Db | Tx,
  kind: PriceAdjustmentKind,
  selection: PriceAdjustmentSelection,
  limit: number
): Promise<SelectedPrice[]> {
  const rows =
    kind === "supplier"
      ? await supplierPrices(dbc, selection, limit)
      : kind === "standard"
        ? await articlePrices(dbc, articles.standardCost, selection, limit)
        : kind === "sales"
          ? await articlePrices(dbc, articles.salesPrice, selection, limit)
          : kind === "price_list"
            ? await priceListPrices(dbc, selection, limit)
            : await customerPriceRows(dbc, selection, limit);
  return rows.sort(
    (a, b) =>
      a.articleNumber.localeCompare(b.articleNumber, "sv") ||
      (a.partner ?? "").localeCompare(b.partner ?? "", "sv") ||
      a.fromQuantity - b.fromQuantity ||
      a.key.localeCompare(b.key)
  );
}

// The keys among `keys` that another PLANNED adjustment of the same kind
// still holds (pending rows) — the one applied last skips them.
export async function keysAlreadyPlanned(dbc: Db | Tx, kind: PriceAdjustmentKind, keys: string[]): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const rows = await dbc.execute(sql`
    select distinct r.row_key as key
    from price_adjustment_rows r
    join price_adjustments a on a.id = r.adjustment_id
    where a.status = 'planned' and a.kind = ${kind} and r.outcome = 'pending'
      and r.row_key in ${sql`(${sql.join(keys.map((k) => sql`${k}`), sql`, `)})`}`);
  return new Set(rows.map((r) => (r as { key: string }).key));
}


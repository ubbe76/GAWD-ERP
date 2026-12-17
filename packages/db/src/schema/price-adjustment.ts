import { sql } from "drizzle-orm";
import { check, date, index, jsonb, numeric, pgTable, text, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { articles } from "./article";
import { users } from "./auth";

// Prisjustering i bulk (Artiklar → Prisjustering, migration 0256). One
// adjustment changes many prices of ONE price kind by a percentage or an
// amount, from a chosen day. The rows carry the old and the new price,
// frozen when the adjustment is saved: applying writes a price only while it
// still is the old one, undoing only while it still is the new one
// ("manuellt vinner"). The rows are also the log — price list rows and
// customer prices have no history of their own.

export const priceAdjustments = pgTable(
  "price_adjustments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // PJ-1001, … — number_series key "price_adjustment", allocated inside the
    // insert transaction (document-series convention in number-series.ts).
    number: varchar("number", { length: 20 }).notNull().unique(),
    // supplier | standard | sales | price_list | customer
    kind: varchar("kind", { length: 20 }).notNull(),
    // percent | amount
    method: varchar("method", { length: 10 }).notNull(),
    // The percentage, or the amount in each row's own currency.
    value: numeric("value", { precision: 14, scale: 4 }).notNull(),
    // none (4 decimals) | cent (2) | unit (0) | ten
    rounding: varchar("rounding", { length: 10 }).notNull(),
    // Gäller från — a Stockholm day. Today = applied when saved.
    validFrom: date("valid_from").notNull(),
    // The selection as it was sent (the card, and Ny med samma urval).
    selection: jsonb("selection").notNull(),
    // planned | applied | cancelled | undone
    status: varchar("status", { length: 12 }).notNull().default("planned"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // Null on an applied adjustment = the background job applied it.
    appliedBy: uuid("applied_by").references(() => users.id, { onDelete: "set null" }),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => users.id, { onDelete: "set null" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    undoneBy: uuid("undone_by").references(() => users.id, { onDelete: "set null" }),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
  },
  (table) => [
    // The job's read: planned adjustments whose day has come.
    index("idx_price_adjustments_due").on(table.validFrom).where(sql`${table.status} = 'planned'`),
    check("price_adjustments_kind", sql`${table.kind} IN ('supplier', 'standard', 'sales', 'price_list', 'customer')`),
    check("price_adjustments_method", sql`${table.method} IN ('percent', 'amount')`),
    check("price_adjustments_rounding", sql`${table.rounding} IN ('none', 'cent', 'unit', 'ten')`),
    check("price_adjustments_status", sql`${table.status} IN ('planned', 'applied', 'cancelled', 'undone')`),
    check("price_adjustments_percent_range", sql`${table.method} <> 'percent' OR ${table.value} BETWEEN -99.99 AND 1000`),
    // The time stamps follow the status.
    check(
      "price_adjustments_status_stamps",
      sql`CASE ${table.status}
        WHEN 'planned' THEN ${table.appliedAt} IS NULL AND ${table.cancelledAt} IS NULL AND ${table.undoneAt} IS NULL
        WHEN 'applied' THEN ${table.appliedAt} IS NOT NULL AND ${table.cancelledAt} IS NULL AND ${table.undoneAt} IS NULL
        WHEN 'cancelled' THEN ${table.appliedAt} IS NULL AND ${table.cancelledAt} IS NOT NULL AND ${table.undoneAt} IS NULL
        WHEN 'undone' THEN ${table.appliedAt} IS NOT NULL AND ${table.cancelledAt} IS NULL AND ${table.undoneAt} IS NOT NULL
      END`
    ),
  ]
);

export const priceAdjustmentRows = pgTable(
  "price_adjustment_rows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adjustmentId: uuid("adjustment_id")
      .notNull()
      .references(() => priceAdjustments.id, { onDelete: "cascade" }),
    // The price's NATURAL key as one string — never a row id that a writer
    // may replace (the supplier catalog replaces its staffel as a set):
    //   supplier:   <article_supplier_id>:<from_quantity>
    //   standard,
    //   sales:      <article_id>
    //   price_list: <price_list_id>:<article_id>:<from_quantity>
    //   customer:   <customer_id>:<article_id>:<from_quantity>
    rowKey: varchar("row_key", { length: 120 }).notNull(),
    // The key's parts. article_id is cleared when the article is deleted —
    // the row survives with its snapshot fields. The other ids carry no FK:
    // they are key parts, and a price whose owner is gone is skipped as
    // `removed` when the adjustment is applied or undone.
    articleId: uuid("article_id").references(() => articles.id, { onDelete: "set null" }),
    articleSupplierId: uuid("article_supplier_id"),
    priceListId: uuid("price_list_id"),
    customerId: uuid("customer_id"),
    // 1 = the base price (the catalog row's own price); > 1 = a staffel step.
    fromQuantity: numeric("from_quantity", { precision: 14, scale: 4 }).notNull().default("1"),
    // Snapshots, for the card and the log.
    articleNumber: varchar("article_number", { length: 50 }).notNull(),
    articleName: varchar("article_name", { length: 255 }).notNull(),
    // Supplier, price list or customer; null for standard and sales.
    partnerName: varchar("partner_name", { length: 255 }),
    currency: varchar("currency", { length: 3 }).notNull(),
    oldPrice: numeric("old_price", { precision: 14, scale: 4 }).notNull(),
    newPrice: numeric("new_price", { precision: 14, scale: 4 }).notNull(),
    // Egen ändring (0257): the row's own percentage or amount, in the
    // adjustment's method, when the user gave the row another change than
    // the adjustment's value in the preview; null = the adjustment's value.
    // new_price was computed from it with the adjustment's rounding.
    ownValue: numeric("own_value", { precision: 14, scale: 4 }),
    // pending | applied | skipped | undone | undo_skipped
    outcome: varchar("outcome", { length: 12 }).notNull().default("pending"),
    // changed | removed — why a row was skipped (or not undone).
    reason: varchar("reason", { length: 10 }),
  },
  (table) => [
    unique("price_adjustment_rows_key_unique").on(table.adjustmentId, table.rowKey),
    // "Another planned adjustment already touches this price".
    index("idx_price_adjustment_rows_pending_key").on(table.rowKey).where(sql`${table.outcome} = 'pending'`),
    // The FK's own check: deleting an article finds its rows here (set null),
    // as 0210 indexed the other price tables' article references.
    index("idx_price_adjustment_rows_article").on(table.articleId),
    check("price_adjustment_rows_outcome", sql`${table.outcome} IN ('pending', 'applied', 'skipped', 'undone', 'undo_skipped')`),
    check("price_adjustment_rows_reason", sql`${table.reason} IS NULL OR ${table.reason} IN ('changed', 'removed')`),
    check("price_adjustment_rows_reason_outcome", sql`(${table.reason} IS NOT NULL) = (${table.outcome} IN ('skipped', 'undo_skipped'))`),
    check("price_adjustment_rows_prices", sql`${table.oldPrice} >= 0 AND ${table.newPrice} >= 0`),
    check("price_adjustment_rows_from_quantity", sql`${table.fromQuantity} > 0`),
  ]
);

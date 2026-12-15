import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { purchaseOrderRows, purchaseOrders } from "./purchase";
import { salesOrderRows, salesOrders } from "./sales";

// Ordertexter (migration 0254): free texts on a sales order/quote and on a
// purchase order. A text stands on its own — before or after the rows — or
// belongs to one order row and is printed right under it. Which documents it
// is printed on is chosen per text (the on_* flags); none = an internal text
// that only shows in Nav.
//
// `content` is the formatted document (our own format, keys — never CSS —
// validated by shared's orderTextDocumentSchema before it is written) and
// `text` its plain text, derived by the server (orderTextPlainText): the
// händelselogg's excerpt, searching and the length limit.
//
// The row link is a COMPOSITE foreign key (row id, order id) against the
// unique index (id, <order>_id) on the row table, so a text can never point
// at another order's row. MATCH SIMPLE: only checked when the row id is set.
// A removed row takes its texts with it (cascade), and so does the order.
// The stored document's outer shape. The full type and the one rule are
// shared's OrderTextDocument/orderTextDocumentSchema (packages/db cannot
// import @navet/shared); the API's leaf readers cast to it.
export interface StoredOrderTextDocument {
  type: "doc";
  content: unknown[];
}

export const orderTextPlacementEnum = pgEnum("order_text_placement", ["before_rows", "after_rows", "row"]);

export const salesOrderTexts = pgTable(
  "sales_order_texts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    salesOrderId: uuid("sales_order_id")
      .notNull()
      .references(() => salesOrders.id, { onDelete: "cascade" }),
    salesOrderRowId: uuid("sales_order_row_id"),
    placement: orderTextPlacementEnum("placement").notNull(),
    content: jsonb("content").$type<StoredOrderTextDocument>().notNull(),
    text: text("text").notNull(),
    // Offert/orderbekräftelse — the order's own document; a change of such a
    // text bumps the order's revision like a row change.
    onOrderDocument: boolean("on_order_document").notNull().default(true),
    // Följesedel.
    onDeliveryNote: boolean("on_delivery_note").notNull().default(false),
    // Faktura — read when the invoice PDF is built, i.e. frozen at Utfärda.
    onInvoice: boolean("on_invoice").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "sales_order_texts_row_fk",
      columns: [table.salesOrderRowId, table.salesOrderId],
      foreignColumns: [salesOrderRows.id, salesOrderRows.salesOrderId],
    }).onDelete("cascade"),
    check("sales_order_texts_text_length", sql`length(btrim(${table.text})) BETWEEN 1 AND 2000`),
    check("sales_order_texts_content_object", sql`jsonb_typeof(${table.content}) = 'object'`),
    check("sales_order_texts_placement_row", sql`(${table.placement} = 'row') = (${table.salesOrderRowId} IS NOT NULL)`),
    index("idx_sales_order_texts_order").on(table.salesOrderId, table.createdAt),
    // The cascade from a removed row finds its texts through this.
    index("idx_sales_order_texts_row").on(table.salesOrderRowId),
  ]
);

// The purchase order's texts: the same, with one document — Inköpsorder.
// The förfrågan has no texts.
export const purchaseOrderTexts = pgTable(
  "purchase_order_texts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    purchaseOrderId: uuid("purchase_order_id")
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    purchaseOrderRowId: uuid("purchase_order_row_id"),
    placement: orderTextPlacementEnum("placement").notNull(),
    content: jsonb("content").$type<StoredOrderTextDocument>().notNull(),
    text: text("text").notNull(),
    // Inköpsorder — a change of such a text bumps the order's revision.
    onOrderDocument: boolean("on_order_document").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "purchase_order_texts_row_fk",
      columns: [table.purchaseOrderRowId, table.purchaseOrderId],
      foreignColumns: [purchaseOrderRows.id, purchaseOrderRows.purchaseOrderId],
    }).onDelete("cascade"),
    check("purchase_order_texts_text_length", sql`length(btrim(${table.text})) BETWEEN 1 AND 2000`),
    check("purchase_order_texts_content_object", sql`jsonb_typeof(${table.content}) = 'object'`),
    check(
      "purchase_order_texts_placement_row",
      sql`(${table.placement} = 'row') = (${table.purchaseOrderRowId} IS NOT NULL)`
    ),
    index("idx_purchase_order_texts_order").on(table.purchaseOrderId, table.createdAt),
    index("idx_purchase_order_texts_row").on(table.purchaseOrderRowId),
  ]
);

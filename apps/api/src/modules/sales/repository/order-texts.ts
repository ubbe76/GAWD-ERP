import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { articles, salesOrderRows, salesOrderTexts, salesOrders, type Db, type Tx } from "@navet/db";
import {
  isSalesOrderTextEditableStatus,
  orderTextChangesOrderDocument,
  orderTextDocumentsEqual,
  orderTextPlainText,
  SALES_ORDER_TEXT_DOCUMENT_DEFAULTS,
  type CreateSalesOrderTextInput,
  type OrderTextDocument,
  type OrderTextPlacement,
  type UpdateSalesOrderTextInput,
} from "@navet/shared";
import {
  emptyOrderDocumentTexts,
  groupOrderDocumentTexts,
  type OrderDocumentTexts,
  type OrderTextWriteResult,
} from "../../system/service/order-texts.js";

// Ordertexter (0254), the sales side: the texts on a quote/sales order.
// A leaf (Db | Tx) — the ONE reader of the texts for the card
// (listSalesOrderTexts) and for every PDF (salesTextsForDocument), the copy
// Skapa kundorder från offert makes, and the three writes.
//
// LOCK ORDER of the writes: row → header → text. A row text first takes its
// row FOR KEY SHARE (what the FK would take anyway — taken up front so it is
// never asked for while the header is held), then the order's header FOR
// UPDATE — the status is tested under it and the revision bumped — and only
// then the text itself. Never the header before a row (the row writers and
// the delivery go row → header), and never a text before the header:
// deleteRow holds row + header when its cascade reaches the row's texts, so
// a writer that held a text while waiting for the header would deadlock
// against it. The header is taken FOR UPDATE at once, not upgraded from the
// FK's KEY SHARE (two writers each holding the weaker lock would wait on
// each other — lockOrderHeaderForRowWrite's comment in sales.repository.ts).

export type SalesTextDocument = "order_document" | "delivery_note" | "invoice";

export interface SalesOrderTextRecord {
  id: string;
  placement: OrderTextPlacement;
  rowId: string | null;
  content: OrderTextDocument;
  text: string;
  onOrderDocument: boolean;
  onDeliveryNote: boolean;
  onInvoice: boolean;
  createdAt: Date;
  updatedAt: Date;
}
// With the row's article number — the händelselogg's detail.
export type SalesOrderTextAudit = SalesOrderTextRecord & { articleNumber: string | null };

const textColumns = {
  id: salesOrderTexts.id,
  placement: salesOrderTexts.placement,
  rowId: salesOrderTexts.salesOrderRowId,
  content: salesOrderTexts.content,
  text: salesOrderTexts.text,
  onOrderDocument: salesOrderTexts.onOrderDocument,
  onDeliveryNote: salesOrderTexts.onDeliveryNote,
  onInvoice: salesOrderTexts.onInvoice,
  createdAt: salesOrderTexts.createdAt,
  updatedAt: salesOrderTexts.updatedAt,
};

// The stored document is the shared type: nothing is written that did not
// pass orderTextDocumentSchema.
function toRecord<T extends { content: unknown }>(row: T): Omit<T, "content"> & { content: OrderTextDocument } {
  return { ...row, content: row.content as OrderTextDocument };
}

// Print order: before the rows, the row texts in the rows' own order
// (created_at, id — listRowsByOrder's), after the rows; within one place
// the texts' created_at, then id.
const printOrder = [
  sql`case ${salesOrderTexts.placement} when 'before_rows' then 0 when 'row' then 1 else 2 end`,
  asc(salesOrderRows.createdAt),
  asc(salesOrderRows.id),
  asc(salesOrderTexts.createdAt),
  asc(salesOrderTexts.id),
];

export async function listSalesOrderTexts(db: Db | Tx, orderId: string): Promise<SalesOrderTextRecord[]> {
  const rows = await db
    .select(textColumns)
    .from(salesOrderTexts)
    .leftJoin(salesOrderRows, eq(salesOrderRows.id, salesOrderTexts.salesOrderRowId))
    .where(eq(salesOrderTexts.salesOrderId, orderId))
    .orderBy(...printOrder);
  return rows.map(toRecord);
}

const DOCUMENT_FLAG = {
  order_document: salesOrderTexts.onOrderDocument,
  delivery_note: salesOrderTexts.onDeliveryNote,
  invoice: salesOrderTexts.onInvoice,
} as const;

// EN läsare: the texts of the given orders that are ticked for `document`,
// per order and grouped for the PDF. Every sales PDF goes through this — an
// order without such texts is simply absent (salesDocumentTextsOf).
export async function salesTextsForDocument(
  db: Db | Tx,
  orderIds: readonly string[],
  document: SalesTextDocument
): Promise<Map<string, OrderDocumentTexts>> {
  const ids = [...new Set(orderIds)];
  const result = new Map<string, OrderDocumentTexts>();
  if (ids.length === 0) return result;
  const rows = await db
    .select({ ...textColumns, orderId: salesOrderTexts.salesOrderId })
    .from(salesOrderTexts)
    .leftJoin(salesOrderRows, eq(salesOrderRows.id, salesOrderTexts.salesOrderRowId))
    .where(and(inArray(salesOrderTexts.salesOrderId, ids), DOCUMENT_FLAG[document]))
    .orderBy(asc(salesOrderTexts.salesOrderId), ...printOrder);
  const byOrder = new Map<string, ReturnType<typeof toRecord<(typeof rows)[number]>>[]>();
  for (const row of rows) byOrder.set(row.orderId, [...(byOrder.get(row.orderId) ?? []), toRecord(row)]);
  for (const [orderId, texts] of byOrder) result.set(orderId, groupOrderDocumentTexts(texts));
  return result;
}

export function salesDocumentTextsOf(texts: Map<string, OrderDocumentTexts>, orderId: string): OrderDocumentTexts {
  return texts.get(orderId) ?? emptyOrderDocumentTexts();
}

// Skapa kundorder från offert: the quote's texts onto the new order, every
// flag kept and a row text moved to its row's copy (`rowIds`: quote row id →
// order row id, the mapping setup_for_row_id uses). Inside the caller's
// transaction, which holds the quote's header FOR UPDATE — every text write
// ends on that header, so a write in flight is either committed before the
// lock or not copied at all. Stamped a millisecond apart in print order, so
// the copies sort like the originals.
export async function copySalesOrderTexts(
  tx: Tx,
  fromOrderId: string,
  toOrderId: string,
  rowIds: ReadonlyMap<string, string>,
  createdBy: string | null
): Promise<number> {
  const texts = await listSalesOrderTexts(tx, fromOrderId);
  if (texts.length === 0) return 0;
  const now = Date.now();
  await tx.insert(salesOrderTexts).values(
    texts.map((t, i) => ({
      salesOrderId: toOrderId,
      salesOrderRowId: t.rowId ? rowIds.get(t.rowId)! : null,
      placement: t.placement,
      content: t.content,
      text: t.text,
      onOrderDocument: t.onOrderDocument,
      onDeliveryNote: t.onDeliveryNote,
      onInvoice: t.onInvoice,
      createdBy,
      createdAt: new Date(now + i),
      updatedAt: new Date(now + i),
    }))
  );
  return texts.length;
}

// --- The writes (row → header → text) -------------------------------------

type WriteResult = OrderTextWriteResult<SalesOrderTextAudit>;
// The module's own revision bump (sales.repository.ts's bumpRevision) —
// handed in, since this leaf cannot import the repository that imports it.
type Bump = (tx: Tx, orderId: string) => Promise<void>;

async function lockRowForText(tx: Tx, orderId: string, rowId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: salesOrderRows.id })
    .from(salesOrderRows)
    .where(and(eq(salesOrderRows.id, rowId), eq(salesOrderRows.salesOrderId, orderId)))
    .for("key share");
  return row !== undefined;
}

async function lockHeader(tx: Tx, orderId: string) {
  const [order] = await tx
    .select({ status: salesOrders.status, orderNumber: salesOrders.orderNumber })
    .from(salesOrders)
    .where(eq(salesOrders.id, orderId))
    .for("update");
  return order ?? null;
}

async function articleNumberOfRow(tx: Tx, rowId: string | null): Promise<string | null> {
  if (!rowId) return null;
  const [row] = await tx
    .select({ articleNumber: articles.articleNumber })
    .from(salesOrderRows)
    .innerJoin(articles, eq(articles.id, salesOrderRows.articleId))
    .where(eq(salesOrderRows.id, rowId));
  return row?.articleNumber ?? null;
}

async function withArticle(tx: Tx, text: SalesOrderTextRecord): Promise<SalesOrderTextAudit> {
  return { ...text, articleNumber: await articleNumberOfRow(tx, text.rowId) };
}

const returning = textColumns;

export async function createSalesOrderTextInTx(
  tx: Tx,
  orderId: string,
  input: CreateSalesOrderTextInput,
  userId: string | null,
  bump: Bump
): Promise<WriteResult> {
  if (input.rowId && !(await lockRowForText(tx, orderId, input.rowId))) {
    // No such order at all reads as the order missing, not the row.
    const [order] = await tx.select({ id: salesOrders.id }).from(salesOrders).where(eq(salesOrders.id, orderId));
    return { ok: false, reason: order ? "row_not_found" : "order_not_found" };
  }
  const order = await lockHeader(tx, orderId);
  if (!order) return { ok: false, reason: "order_not_found" };
  if (!isSalesOrderTextEditableStatus(order.status)) return { ok: false, reason: "locked", status: order.status };
  const [created] = await tx
    .insert(salesOrderTexts)
    .values({
      salesOrderId: orderId,
      salesOrderRowId: input.rowId ?? null,
      placement: input.placement,
      content: input.content,
      text: orderTextPlainText(input.content),
      onOrderDocument: input.onOrderDocument ?? SALES_ORDER_TEXT_DOCUMENT_DEFAULTS.onOrderDocument,
      onDeliveryNote: input.onDeliveryNote ?? SALES_ORDER_TEXT_DOCUMENT_DEFAULTS.onDeliveryNote,
      onInvoice: input.onInvoice ?? SALES_ORDER_TEXT_DOCUMENT_DEFAULTS.onInvoice,
      createdBy: userId,
    })
    .returning(returning);
  const after = await withArticle(tx, toRecord(created!));
  const revisionBumped = input.bumpRevision !== false && orderTextChangesOrderDocument(null, after);
  if (revisionBumped) await bump(tx, orderId);
  return { ok: true, orderNumber: order.orderNumber, before: null, after, changed: true, revisionBumped };
}

async function lockText(tx: Tx, orderId: string, textId: string): Promise<SalesOrderTextRecord | null> {
  const [text] = await tx
    .select(textColumns)
    .from(salesOrderTexts)
    .where(and(eq(salesOrderTexts.id, textId), eq(salesOrderTexts.salesOrderId, orderId)))
    .for("update");
  return text ? toRecord(text) : null;
}

export async function updateSalesOrderTextInTx(
  tx: Tx,
  orderId: string,
  textId: string,
  patch: UpdateSalesOrderTextInput,
  bump: Bump
): Promise<WriteResult> {
  if (patch.rowId && !(await lockRowForText(tx, orderId, patch.rowId))) {
    const [order] = await tx.select({ id: salesOrders.id }).from(salesOrders).where(eq(salesOrders.id, orderId));
    return { ok: false, reason: order ? "row_not_found" : "order_not_found" };
  }
  const order = await lockHeader(tx, orderId);
  if (!order) return { ok: false, reason: "order_not_found" };
  const existing = await lockText(tx, orderId, textId);
  if (!existing) return { ok: false, reason: "text_not_found" };
  if (!isSalesOrderTextEditableStatus(order.status)) return { ok: false, reason: "locked", status: order.status };

  const before = await withArticle(tx, existing);
  const placement = patch.placement ?? existing.placement;
  const next = {
    placement,
    // The schema sends placement and rowId together; a text that stays a
    // row text keeps its row.
    rowId: patch.placement === undefined ? existing.rowId : placement === "row" ? patch.rowId! : null,
    content: patch.content ?? existing.content,
    onOrderDocument: patch.onOrderDocument ?? existing.onOrderDocument,
    onDeliveryNote: patch.onDeliveryNote ?? existing.onDeliveryNote,
    onInvoice: patch.onInvoice ?? existing.onInvoice,
  };
  const changed =
    next.placement !== existing.placement ||
    next.rowId !== existing.rowId ||
    !orderTextDocumentsEqual(next.content, existing.content) ||
    next.onOrderDocument !== existing.onOrderDocument ||
    next.onDeliveryNote !== existing.onDeliveryNote ||
    next.onInvoice !== existing.onInvoice;
  if (!changed) {
    return { ok: true, orderNumber: order.orderNumber, before, after: before, changed: false, revisionBumped: false };
  }
  const [updated] = await tx
    .update(salesOrderTexts)
    .set({
      placement: next.placement,
      salesOrderRowId: next.rowId,
      content: next.content,
      text: orderTextPlainText(next.content),
      onOrderDocument: next.onOrderDocument,
      onDeliveryNote: next.onDeliveryNote,
      onInvoice: next.onInvoice,
      updatedAt: new Date(),
    })
    .where(eq(salesOrderTexts.id, textId))
    .returning(returning);
  const after = await withArticle(tx, toRecord(updated!));
  const revisionBumped = patch.bumpRevision !== false && orderTextChangesOrderDocument(before, after);
  if (revisionBumped) await bump(tx, orderId);
  return { ok: true, orderNumber: order.orderNumber, before, after, changed: true, revisionBumped };
}

export async function deleteSalesOrderTextInTx(
  tx: Tx,
  orderId: string,
  textId: string,
  bumpRevision: boolean,
  bump: Bump
): Promise<WriteResult> {
  const order = await lockHeader(tx, orderId);
  if (!order) return { ok: false, reason: "order_not_found" };
  const existing = await lockText(tx, orderId, textId);
  if (!existing) return { ok: false, reason: "text_not_found" };
  if (!isSalesOrderTextEditableStatus(order.status)) return { ok: false, reason: "locked", status: order.status };
  const before = await withArticle(tx, existing);
  await tx.delete(salesOrderTexts).where(eq(salesOrderTexts.id, textId));
  const revisionBumped = bumpRevision && orderTextChangesOrderDocument(before, null);
  if (revisionBumped) await bump(tx, orderId);
  return { ok: true, orderNumber: order.orderNumber, before, after: null, changed: true, revisionBumped };
}

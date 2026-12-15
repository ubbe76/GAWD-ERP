import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { articles, purchaseOrderRows, purchaseOrderTexts, purchaseOrders, type Db, type Tx } from "@navet/db";
import {
  orderTextChangesOrderDocument,
  orderTextDocumentsEqual,
  orderTextPlainText,
  PURCHASE_ORDER_OPEN_STATUSES,
  PURCHASE_ORDER_TEXT_DOCUMENT_DEFAULTS,
  type CreatePurchaseOrderTextInput,
  type OrderTextDocument,
  type OrderTextPlacement,
  type PurchaseOrderStatus,
  type UpdatePurchaseOrderTextInput,
} from "@navet/shared";
import {
  emptyOrderDocumentTexts,
  groupOrderDocumentTexts,
  type OrderDocumentTexts,
  type OrderTextWriteResult,
} from "../../system/service/order-texts.js";

// Ordertexter (0254), the purchase side: the texts on a purchase order — the
// mirror of sales/repository/order-texts.ts with ONE document, Inköpsorder
// (the förfrågan has no texts). A leaf (Db | Tx) — the ONE reader of the
// texts for the card (listPurchaseOrderTexts) and for the PDF
// (purchaseTextsForDocument), and the three writes.
//
// LOCK ORDER of the writes: row → header → text. A row text first takes its
// row FOR KEY SHARE (what the FK would take anyway — taken up front so it is
// never asked for while the header is held), then the order's header FOR
// UPDATE — the status is tested under it and the revision bumped — and only
// then the text itself. Never the header before a row (the row writers and
// the receipt go row → order), and never a text before the header:
// deleteRow holds row + header when its cascade reaches the row's texts, so
// a writer that held a text while waiting for the header would deadlock
// against it. The header is taken FOR UPDATE at once, not upgraded from the
// FK's KEY SHARE (two writers each holding the weaker lock would wait on
// each other).

export type PurchaseTextDocument = "order_document";

export interface PurchaseOrderTextRecord {
  id: string;
  placement: OrderTextPlacement;
  rowId: string | null;
  content: OrderTextDocument;
  text: string;
  onOrderDocument: boolean;
  createdAt: Date;
  updatedAt: Date;
}
// With the row's article number — the händelselogg's detail.
export type PurchaseOrderTextAudit = PurchaseOrderTextRecord & { articleNumber: string | null };

const textColumns = {
  id: purchaseOrderTexts.id,
  placement: purchaseOrderTexts.placement,
  rowId: purchaseOrderTexts.purchaseOrderRowId,
  content: purchaseOrderTexts.content,
  text: purchaseOrderTexts.text,
  onOrderDocument: purchaseOrderTexts.onOrderDocument,
  createdAt: purchaseOrderTexts.createdAt,
  updatedAt: purchaseOrderTexts.updatedAt,
};

// The stored document is the shared type: nothing is written that did not
// pass orderTextDocumentSchema.
function toRecord<T extends { content: unknown }>(row: T): Omit<T, "content"> & { content: OrderTextDocument } {
  return { ...row, content: row.content as OrderTextDocument };
}

// Print order: before the rows, the row texts in the rows' own order
// (created_at, id), after the rows; within one place
// the texts' created_at, then id.
const printOrder = [
  sql`case ${purchaseOrderTexts.placement} when 'before_rows' then 0 when 'row' then 1 else 2 end`,
  asc(purchaseOrderRows.createdAt),
  asc(purchaseOrderRows.id),
  asc(purchaseOrderTexts.createdAt),
  asc(purchaseOrderTexts.id),
];

export async function listPurchaseOrderTexts(db: Db | Tx, orderId: string): Promise<PurchaseOrderTextRecord[]> {
  const rows = await db
    .select(textColumns)
    .from(purchaseOrderTexts)
    .leftJoin(purchaseOrderRows, eq(purchaseOrderRows.id, purchaseOrderTexts.purchaseOrderRowId))
    .where(eq(purchaseOrderTexts.purchaseOrderId, orderId))
    .orderBy(...printOrder);
  return rows.map(toRecord);
}

const DOCUMENT_FLAG = {
  order_document: purchaseOrderTexts.onOrderDocument,
} as const;

// The texts follow the order's rows: open orders only (a whitelist).
function textsEditable(status: PurchaseOrderStatus): boolean {
  return PURCHASE_ORDER_OPEN_STATUSES.includes(status);
}

// EN läsare: the texts of the given orders that are ticked for `document`,
// per order and grouped for the PDF. The inköpsorder PDF goes through this — an
// order without such texts is simply absent (purchaseDocumentTextsOf).
export async function purchaseTextsForDocument(
  db: Db | Tx,
  orderIds: readonly string[],
  document: PurchaseTextDocument
): Promise<Map<string, OrderDocumentTexts>> {
  const ids = [...new Set(orderIds)];
  const result = new Map<string, OrderDocumentTexts>();
  if (ids.length === 0) return result;
  const rows = await db
    .select({ ...textColumns, orderId: purchaseOrderTexts.purchaseOrderId })
    .from(purchaseOrderTexts)
    .leftJoin(purchaseOrderRows, eq(purchaseOrderRows.id, purchaseOrderTexts.purchaseOrderRowId))
    .where(and(inArray(purchaseOrderTexts.purchaseOrderId, ids), DOCUMENT_FLAG[document]))
    .orderBy(asc(purchaseOrderTexts.purchaseOrderId), ...printOrder);
  const byOrder = new Map<string, ReturnType<typeof toRecord<(typeof rows)[number]>>[]>();
  for (const row of rows) byOrder.set(row.orderId, [...(byOrder.get(row.orderId) ?? []), toRecord(row)]);
  for (const [orderId, texts] of byOrder) result.set(orderId, groupOrderDocumentTexts(texts));
  return result;
}

export function purchaseDocumentTextsOf(texts: Map<string, OrderDocumentTexts>, orderId: string): OrderDocumentTexts {
  return texts.get(orderId) ?? emptyOrderDocumentTexts();
}

// --- The writes (row → header → text) -------------------------------------

type WriteResult = OrderTextWriteResult<PurchaseOrderTextAudit>;
// The module's own revision bump (purchase.repository.ts's bumpRevision) —
// handed in, since this leaf cannot import the repository that imports it.
type Bump = (tx: Tx, orderId: string) => Promise<void>;

async function lockRowForText(tx: Tx, orderId: string, rowId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: purchaseOrderRows.id })
    .from(purchaseOrderRows)
    .where(and(eq(purchaseOrderRows.id, rowId), eq(purchaseOrderRows.purchaseOrderId, orderId)))
    .for("key share");
  return row !== undefined;
}

async function lockHeader(tx: Tx, orderId: string) {
  const [order] = await tx
    .select({ status: purchaseOrders.status, orderNumber: purchaseOrders.orderNumber })
    .from(purchaseOrders)
    .where(eq(purchaseOrders.id, orderId))
    .for("update");
  return order ?? null;
}

async function articleNumberOfRow(tx: Tx, rowId: string | null): Promise<string | null> {
  if (!rowId) return null;
  const [row] = await tx
    .select({ articleNumber: articles.articleNumber })
    .from(purchaseOrderRows)
    .innerJoin(articles, eq(articles.id, purchaseOrderRows.articleId))
    .where(eq(purchaseOrderRows.id, rowId));
  return row?.articleNumber ?? null;
}

async function withArticle(tx: Tx, text: PurchaseOrderTextRecord): Promise<PurchaseOrderTextAudit> {
  return { ...text, articleNumber: await articleNumberOfRow(tx, text.rowId) };
}

const returning = textColumns;

export async function createPurchaseOrderTextInTx(
  tx: Tx,
  orderId: string,
  input: CreatePurchaseOrderTextInput,
  userId: string | null,
  bump: Bump
): Promise<WriteResult> {
  if (input.rowId && !(await lockRowForText(tx, orderId, input.rowId))) {
    // No such order at all reads as the order missing, not the row.
    const [order] = await tx.select({ id: purchaseOrders.id }).from(purchaseOrders).where(eq(purchaseOrders.id, orderId));
    return { ok: false, reason: order ? "row_not_found" : "order_not_found" };
  }
  const order = await lockHeader(tx, orderId);
  if (!order) return { ok: false, reason: "order_not_found" };
  if (!textsEditable(order.status)) return { ok: false, reason: "locked", status: order.status };
  const [created] = await tx
    .insert(purchaseOrderTexts)
    .values({
      purchaseOrderId: orderId,
      purchaseOrderRowId: input.rowId ?? null,
      placement: input.placement,
      content: input.content,
      text: orderTextPlainText(input.content),
      onOrderDocument: input.onOrderDocument ?? PURCHASE_ORDER_TEXT_DOCUMENT_DEFAULTS.onOrderDocument,
      createdBy: userId,
    })
    .returning(returning);
  const after = await withArticle(tx, toRecord(created!));
  const revisionBumped = input.bumpRevision !== false && orderTextChangesOrderDocument(null, after);
  if (revisionBumped) await bump(tx, orderId);
  return { ok: true, orderNumber: order.orderNumber, before: null, after, changed: true, revisionBumped };
}

async function lockText(tx: Tx, orderId: string, textId: string): Promise<PurchaseOrderTextRecord | null> {
  const [text] = await tx
    .select(textColumns)
    .from(purchaseOrderTexts)
    .where(and(eq(purchaseOrderTexts.id, textId), eq(purchaseOrderTexts.purchaseOrderId, orderId)))
    .for("update");
  return text ? toRecord(text) : null;
}

export async function updatePurchaseOrderTextInTx(
  tx: Tx,
  orderId: string,
  textId: string,
  patch: UpdatePurchaseOrderTextInput,
  bump: Bump
): Promise<WriteResult> {
  if (patch.rowId && !(await lockRowForText(tx, orderId, patch.rowId))) {
    const [order] = await tx.select({ id: purchaseOrders.id }).from(purchaseOrders).where(eq(purchaseOrders.id, orderId));
    return { ok: false, reason: order ? "row_not_found" : "order_not_found" };
  }
  const order = await lockHeader(tx, orderId);
  if (!order) return { ok: false, reason: "order_not_found" };
  const existing = await lockText(tx, orderId, textId);
  if (!existing) return { ok: false, reason: "text_not_found" };
  if (!textsEditable(order.status)) return { ok: false, reason: "locked", status: order.status };

  const before = await withArticle(tx, existing);
  const placement = patch.placement ?? existing.placement;
  const next = {
    placement,
    // The schema sends placement and rowId together; a text that stays a
    // row text keeps its row.
    rowId: patch.placement === undefined ? existing.rowId : placement === "row" ? patch.rowId! : null,
    content: patch.content ?? existing.content,
    onOrderDocument: patch.onOrderDocument ?? existing.onOrderDocument,
  };
  const changed =
    next.placement !== existing.placement ||
    next.rowId !== existing.rowId ||
    !orderTextDocumentsEqual(next.content, existing.content) ||
    next.onOrderDocument !== existing.onOrderDocument;
  if (!changed) {
    return { ok: true, orderNumber: order.orderNumber, before, after: before, changed: false, revisionBumped: false };
  }
  const [updated] = await tx
    .update(purchaseOrderTexts)
    .set({
      placement: next.placement,
      purchaseOrderRowId: next.rowId,
      content: next.content,
      text: orderTextPlainText(next.content),
      onOrderDocument: next.onOrderDocument,
      updatedAt: new Date(),
    })
    .where(eq(purchaseOrderTexts.id, textId))
    .returning(returning);
  const after = await withArticle(tx, toRecord(updated!));
  const revisionBumped = patch.bumpRevision !== false && orderTextChangesOrderDocument(before, after);
  if (revisionBumped) await bump(tx, orderId);
  return { ok: true, orderNumber: order.orderNumber, before, after, changed: true, revisionBumped };
}

export async function deletePurchaseOrderTextInTx(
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
  if (!textsEditable(order.status)) return { ok: false, reason: "locked", status: order.status };
  const before = await withArticle(tx, existing);
  await tx.delete(purchaseOrderTexts).where(eq(purchaseOrderTexts.id, textId));
  const revisionBumped = bumpRevision && orderTextChangesOrderDocument(before, null);
  if (revisionBumped) await bump(tx, orderId);
  return { ok: true, orderNumber: order.orderNumber, before, after: null, changed: true, revisionBumped };
}

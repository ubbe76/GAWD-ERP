import type { OrderTextDocument, OrderTextPlacement } from "@navet/shared";

// Ordertexter (0254): what the sales and the purchase side of the order
// texts share — the error classes (one set, both sides answer with the same
// codes) and the pure helpers. No DB imports: each side has its own leaf
// reader (sales/repository/order-texts.ts, purchase/repository/order-texts.ts).

// 404 order-text-not-found: no such text on this order.
export class OrderTextNotFoundError extends Error {
  constructor(id: string) {
    super(`Order text ${id} not found`);
    this.name = "OrderTextNotFoundError";
  }
}

// 404 order-text-row-not-found: the row a text should stand under is not a
// row of this order (also another order's row — the composite FK's rule).
export class OrderTextRowNotFoundError extends Error {
  constructor(rowId: string) {
    super(`Order row ${rowId} not found on this order`);
    this.name = "OrderTextRowNotFoundError";
  }
}

// 409 order-text-locked: the order's status no longer allows its texts to
// be changed (checked under the order's lock).
export class OrderTextLockedError extends Error {
  constructor(readonly status: string) {
    super(`The texts of an order in status "${status}" cannot be changed`);
    this.name = "OrderTextLockedError";
  }
}

// One order's texts for ONE document, ready for the PDF: the freestanding
// ones before and after the rows, and the row texts per order row id — each
// list in print order.
export interface OrderDocumentTexts {
  before: OrderTextDocument[];
  after: OrderTextDocument[];
  byRowId: Map<string, OrderTextDocument[]>;
}

export function emptyOrderDocumentTexts(): OrderDocumentTexts {
  return { before: [], after: [], byRowId: new Map() };
}

// Groups texts that already come in print order (the leaf readers' ORDER BY).
export function groupOrderDocumentTexts(
  texts: readonly { placement: OrderTextPlacement; rowId: string | null; content: OrderTextDocument }[]
): OrderDocumentTexts {
  const grouped = emptyOrderDocumentTexts();
  for (const t of texts) {
    if (t.placement === "before_rows") grouped.before.push(t.content);
    else if (t.placement === "after_rows") grouped.after.push(t.content);
    else if (t.rowId) grouped.byRowId.set(t.rowId, [...(grouped.byRowId.get(t.rowId) ?? []), t.content]);
  }
  return grouped;
}

// A samlingsfaktura with rows from several orders says which order each
// freestanding text belongs to: "KO-1234: " in front of the text's first
// line (its own line when the text starts with a list). The document itself
// is never changed — a copy is returned.
export function prefixOrderTextDocument(doc: OrderTextDocument, prefix: string): OrderTextDocument {
  const label = { type: "text" as const, text: `${prefix}: ` };
  const [first, ...rest] = doc.content;
  if (first && (first.type === "paragraph" || first.type === "heading")) {
    return { type: "doc", content: [{ ...first, content: [label, ...first.content] }, ...rest] };
  }
  return {
    type: "doc",
    content: [{ type: "paragraph", attrs: { align: "left" }, content: [{ type: "text", text: `${prefix}:` }] }, ...doc.content],
  };
}

// The händelselogg's excerpt of a text's plain text: one line, the first 80
// characters.
export const ORDER_TEXT_PREVIEW_LENGTH = 80;
export function orderTextPreview(text: string): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > ORDER_TEXT_PREVIEW_LENGTH ? `${oneLine.slice(0, ORDER_TEXT_PREVIEW_LENGTH)}…` : oneLine;
}

// The outcome of a text write inside the repository's transaction. `before`
// is null for a new text, `after` null for a removed one; `changed` false =
// a PATCH that changed nothing (nothing written, nothing logged).
export type OrderTextWriteResult<T> =
  | { ok: true; orderNumber: string; before: T | null; after: T | null; changed: boolean; revisionBumped: boolean }
  | { ok: false; reason: "order_not_found" | "text_not_found" | "row_not_found" }
  | { ok: false; reason: "locked"; status: string };

// The händelselogg's picture of a text (text_added/text_deleted's detail,
// and each side of text_updated's before/after): where it stands, the row's
// article number, the excerpt and the document flags of its side.
export function orderTextAuditDetail(text: {
  placement: OrderTextPlacement;
  articleNumber: string | null;
  text: string;
  onOrderDocument: boolean;
  onDeliveryNote?: boolean;
  onInvoice?: boolean;
}) {
  return {
    placement: text.placement,
    articleNumber: text.articleNumber,
    text: orderTextPreview(text.text),
    onOrderDocument: text.onOrderDocument,
    ...(text.onDeliveryNote !== undefined ? { onDeliveryNote: text.onDeliveryNote } : {}),
    ...(text.onInvoice !== undefined ? { onInvoice: text.onInvoice } : {}),
  };
}

// Turns a refused write into its error; narrows the result to the ok branch.
export function assertOrderTextWritten<T>(
  result: OrderTextWriteResult<T>,
  ids: { textId?: string; rowId?: string },
  orderNotFound: () => Error
): asserts result is Extract<OrderTextWriteResult<T>, { ok: true }> {
  if (result.ok) return;
  switch (result.reason) {
    case "order_not_found":
      throw orderNotFound();
    case "text_not_found":
      throw new OrderTextNotFoundError(ids.textId ?? "");
    case "row_not_found":
      throw new OrderTextRowNotFoundError(ids.rowId ?? "");
    case "locked":
      throw new OrderTextLockedError(result.status);
  }
}

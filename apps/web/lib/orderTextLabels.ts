// Ordertexter (0254): the little labels the card shows with a text — where it
// is printed — and the placement choices of the dialog. Pure, so tested.
import {
  ORDER_TEXT_INTERNAL_LABEL,
  ORDER_TEXT_PLACEMENT_LABELS,
  PURCHASE_ORDER_TEXT_DOCUMENT_LABELS,
  type OrderTextPlacement,
} from "./orderTextCatalog";

export type OrderTextSide = "sales" | "purchase";
// The sales order's own document: the offert while it is a quote, the
// orderbekräftelse once it is an order (one flag for both).
export type OrderTextDocumentKind = "quote" | "order";

export interface OrderTextFlags {
  onOrderDocument: boolean;
  onDeliveryNote?: boolean;
  onInvoice?: boolean;
}

export function ownDocumentLabel(side: OrderTextSide, kind: OrderTextDocumentKind): string {
  if (side === "purchase") return PURCHASE_ORDER_TEXT_DOCUMENT_LABELS.onOrderDocument;
  return kind === "quote" ? "Offert" : "Orderbekräftelse";
}

// "Orderbekräftelse · Faktura", or "Intern" with no document ticked.
export function orderTextPrintLabel(text: OrderTextFlags, side: OrderTextSide, kind: OrderTextDocumentKind): string {
  const parts: string[] = [];
  if (text.onOrderDocument) parts.push(ownDocumentLabel(side, kind));
  if (side === "sales" && text.onDeliveryNote) parts.push("Följesedel");
  if (side === "sales" && text.onInvoice) parts.push("Faktura");
  return parts.length > 0 ? parts.join(" · ") : ORDER_TEXT_INTERNAL_LABEL;
}

// The dialog's Placering value: "before_rows", "after_rows" or "row:<id>".
export function placementValue(placement: OrderTextPlacement, rowId: string | null): string {
  return placement === "row" && rowId ? `row:${rowId}` : placement === "row" ? "after_rows" : placement;
}

export function parsePlacementValue(value: string): { placement: OrderTextPlacement; rowId: string | null } {
  if (value.startsWith("row:")) return { placement: "row", rowId: value.slice(4) };
  return { placement: value === "before_rows" ? "before_rows" : "after_rows", rowId: null };
}

export interface PlacementRow {
  id: string;
  articleNumber: string;
  articleName: string;
}

export function placementOptions(rows: readonly PlacementRow[]): { value: string; label: string }[] {
  return [
    { value: "before_rows", label: ORDER_TEXT_PLACEMENT_LABELS.before_rows },
    { value: "after_rows", label: ORDER_TEXT_PLACEMENT_LABELS.after_rows },
    ...rows.map((row, index) => ({
      value: `row:${row.id}`,
      label: `${ORDER_TEXT_PLACEMENT_LABELS.row} ${index + 1}: ${row.articleNumber}${row.articleName ? ` ${row.articleName}` : ""}`,
    })),
  ];
}

// What the row's Ta bort says about its texts ("" without any).
export function rowTextsWarning(count: number): string {
  if (count === 0) return "";
  return count === 1 ? "Raden har 1 text som också tas bort." : `Raden har ${count} texter som också tas bort.`;
}

// The statuses in which an order's texts can be changed (mirrors shared
// SALES_ORDER_TEXT_EDITABLE_STATUSES and PURCHASE_ORDER_OPEN_STATUSES;
// web-order-text-editor.test.ts compares them): a delivered order too, so
// a text for the invoice can still be added.
export const SALES_ORDER_TEXT_EDITABLE_STATUSES: readonly string[] = ["quote", "ordered", "confirmed", "in_production", "delivered"];
export const PURCHASE_ORDER_TEXT_EDITABLE_STATUSES: readonly string[] = ["draft", "sent", "confirmed", "partially_received"];

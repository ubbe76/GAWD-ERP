// Ordertexter (0254): the constants, labels and pure rules of the texts on
// sales orders/quotes and purchase orders — the document format with its
// palette, typefaces and sizes included. Import-free on purpose — the web
// cannot import @navet/shared and copies this file byte for byte.

export const ORDER_TEXT_PLACEMENTS = ["before_rows", "after_rows", "row"] as const;
export type OrderTextPlacement = (typeof ORDER_TEXT_PLACEMENTS)[number];

// The limits. The plain text derived from the document (orderTextPlainText)
// is 1–2 000 characters — an empty document is refused — the stored JSON at
// most 20 kB, and lists nest three levels deep.
export const ORDER_TEXT_MAX_LENGTH = 2000;
export const ORDER_TEXT_CONTENT_MAX_BYTES = 20000;
export const ORDER_TEXT_MAX_LIST_DEPTH = 3;
export const ORDER_TEXT_LIST_START_MAX = 9999;

// --- Formatting: the keys the document stores (never CSS) -----------------

// Document colours for paper, not theme colours. `black` is the default.
export const ORDER_TEXT_COLORS = {
  black: "#000000",
  gray: "#555555",
  red: "#c0392b",
  orange: "#c25400",
  green: "#1e7d3a",
  blue: "#1f5fa8",
  purple: "#7d3c98",
  brown: "#7b4a12",
} as const;
export type OrderTextColor = keyof typeof ORDER_TEXT_COLORS;
export const ORDER_TEXT_COLOR_KEYS = Object.keys(ORDER_TEXT_COLORS) as [OrderTextColor, ...OrderTextColor[]];
export const ORDER_TEXT_DEFAULT_COLOR: OrderTextColor = "black";
export const ORDER_TEXT_COLOR_LABELS: Record<OrderTextColor, string> = {
  black: "Svart",
  gray: "Grå",
  red: "Röd",
  orange: "Orange",
  green: "Grön",
  blue: "Blå",
  purple: "Lila",
  brown: "Brun",
};

// Sans is the documents' own typeface (Liberation Sans), serif Liberation
// Serif and mono Liberation Mono — all with bold, italic and bold italic.
export const ORDER_TEXT_FONTS = ["sans", "serif", "mono"] as const;
export type OrderTextFont = (typeof ORDER_TEXT_FONTS)[number];
export const ORDER_TEXT_DEFAULT_FONT: OrderTextFont = "sans";
export const ORDER_TEXT_FONT_LABELS: Record<OrderTextFont, string> = {
  sans: "Sans",
  serif: "Serif",
  mono: "Fast bredd",
};

// Point sizes as printed. Normal is the documents' body text.
export const ORDER_TEXT_SIZES = { small: 8, normal: 9, large: 11 } as const;
export type OrderTextSize = keyof typeof ORDER_TEXT_SIZES;
export const ORDER_TEXT_SIZE_KEYS = Object.keys(ORDER_TEXT_SIZES) as [OrderTextSize, ...OrderTextSize[]];
export const ORDER_TEXT_DEFAULT_SIZE: OrderTextSize = "normal";
export const ORDER_TEXT_SIZE_LABELS: Record<OrderTextSize, string> = {
  small: "Liten",
  normal: "Normal",
  large: "Stor",
};
// A heading is always this size and bold, whatever its marks say about size.
export const ORDER_TEXT_HEADING_SIZE_PT = 13;

export const ORDER_TEXT_ALIGNMENTS = ["left", "center", "right"] as const;
export type OrderTextAlign = (typeof ORDER_TEXT_ALIGNMENTS)[number];
export const ORDER_TEXT_ALIGN_LABELS: Record<OrderTextAlign, string> = {
  left: "Vänster",
  center: "Centrerad",
  right: "Höger",
};

// --- The document ---------------------------------------------------------
// A strict subset in ProseMirror/TipTap shape. The zod rule is
// orderTextDocumentSchema (order-texts.ts); these are its types.

export type OrderTextMark =
  | { type: "bold" }
  | { type: "italic" }
  | { type: "underline" }
  | { type: "strike" }
  | { type: "textStyle"; attrs: { color?: OrderTextColor; font?: OrderTextFont; size?: OrderTextSize } };
export type OrderTextInline = { type: "text"; text: string; marks?: OrderTextMark[] } | { type: "hardBreak" };
export interface OrderTextParagraph {
  type: "paragraph";
  attrs: { align: OrderTextAlign };
  content: OrderTextInline[];
}
export interface OrderTextHeading {
  type: "heading";
  attrs: { align: OrderTextAlign };
  content: OrderTextInline[];
}
export interface OrderTextBulletList {
  type: "bulletList";
  content: OrderTextListItem[];
}
export interface OrderTextOrderedList {
  type: "orderedList";
  attrs: { start: number };
  content: OrderTextListItem[];
}
export type OrderTextList = OrderTextBulletList | OrderTextOrderedList;
export interface OrderTextListItem {
  type: "listItem";
  content: (OrderTextParagraph | OrderTextList)[];
}
export type OrderTextBlock = OrderTextParagraph | OrderTextHeading | OrderTextList;
export interface OrderTextDocument {
  type: "doc";
  content: OrderTextBlock[];
}

// A plain, unformatted text as a document: one paragraph per line.
export function orderTextDocumentFromPlainText(text: string): OrderTextDocument {
  return {
    type: "doc",
    content: text.split("\n").map((line) => ({
      type: "paragraph" as const,
      attrs: { align: "left" as const },
      content: line === "" ? [] : [{ type: "text" as const, text: line }],
    })),
  };
}

function inlinePlainText(content: readonly OrderTextInline[]): string {
  return content.map((node) => (node.type === "text" ? node.text : "\n")).join("");
}

function listPlainLines(list: OrderTextList, indent: string): string[] {
  const lines: string[] = [];
  list.content.forEach((item, index) => {
    const marker = list.type === "bulletList" ? "• " : `${list.attrs.start + index}. `;
    let first = true;
    for (const child of item.content) {
      if (child.type === "paragraph") {
        // A line break inside the item keeps the text under the marker.
        const [head, ...rest] = inlinePlainText(child.content).split("\n");
        lines.push(`${indent}${first ? marker : "  "}${head}`, ...rest.map((line) => `${indent}  ${line}`));
        first = false;
      } else {
        lines.push(...listPlainLines(child, `${indent}  `));
      }
    }
  });
  return lines;
}

// The plain text of a document — what the server stores in `text` next to
// the document: the händelselogg's excerpt, searching and the length limit.
// Paragraphs and headings on lines of their own, list items as "• " /
// "1. " (nested ones indented two spaces per level), trimmed.
export function orderTextPlainText(doc: OrderTextDocument): string {
  const lines: string[] = [];
  for (const block of doc.content) {
    if (block.type === "paragraph" || block.type === "heading") lines.push(inlinePlainText(block.content));
    else lines.push(...listPlainLines(block, ""));
  }
  return lines
    .map((line) => line.replace(/[ \u00a0]+$/, ""))
    .join("\n")
    .trim();
}

// Key order never matters (jsonb reorders the keys it stores).
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}
export function orderTextDocumentsEqual(a: OrderTextDocument, b: OrderTextDocument): boolean {
  return canonicalJson(a) === canonicalJson(b);
}

export const ORDER_TEXT_PLACEMENT_LABELS: Record<OrderTextPlacement, string> = {
  before_rows: "Före raderna",
  after_rows: "Efter raderna",
  row: "Under rad",
};

// The documents a text can be printed on, per side, in the dialog's order.
// The sales order's own document is the offert while the record is a quote
// and the orderbekräftelse once it is an order — one flag for both.
export const SALES_ORDER_TEXT_DOCUMENTS = ["onOrderDocument", "onDeliveryNote", "onInvoice"] as const;
export type SalesOrderTextDocument = (typeof SALES_ORDER_TEXT_DOCUMENTS)[number];
export const PURCHASE_ORDER_TEXT_DOCUMENTS = ["onOrderDocument"] as const;
export type PurchaseOrderTextDocument = (typeof PURCHASE_ORDER_TEXT_DOCUMENTS)[number];

export const SALES_ORDER_TEXT_DOCUMENT_LABELS: Record<SalesOrderTextDocument, string> = {
  onOrderDocument: "Offert/orderbekräftelse",
  onDeliveryNote: "Följesedel",
  onInvoice: "Faktura",
};
export const PURCHASE_ORDER_TEXT_DOCUMENT_LABELS: Record<PurchaseOrderTextDocument, string> = {
  onOrderDocument: "Inköpsorder",
};
// A text with no document ticked only shows in Nav.
export const ORDER_TEXT_INTERNAL_LABEL = "Intern";

// What a new text gets when the body leaves a flag out.
export const SALES_ORDER_TEXT_DOCUMENT_DEFAULTS: Record<SalesOrderTextDocument, boolean> = {
  onOrderDocument: true,
  onDeliveryNote: false,
  onInvoice: false,
};
export const PURCHASE_ORDER_TEXT_DOCUMENT_DEFAULTS: Record<PurchaseOrderTextDocument, boolean> = {
  onOrderDocument: true,
};

// The part of a text that decides whether a change touches the order's OWN
// document (offert/orderbekräftelse, inköpsorder).
export interface OrderTextDocumentState {
  placement: OrderTextPlacement;
  rowId: string | null;
  content: OrderTextDocument;
  onOrderDocument: boolean;
}

// The revision rule — ONE implementation for the API (which bumps) and the
// web (which asks before saving): a change bumps the order's revision exactly
// when it changes what the order's own document prints. `before` null = a
// new text, `after` null = a removed one. A text that is not on the order
// document before or after (internal, delivery note or invoice only) never
// does; neither does a change of the other flags alone.
export function orderTextChangesOrderDocument(
  before: OrderTextDocumentState | null,
  after: OrderTextDocumentState | null
): boolean {
  const printedBefore = before?.onOrderDocument ?? false;
  const printedAfter = after?.onOrderDocument ?? false;
  if (!printedBefore && !printedAfter) return false;
  if (printedBefore !== printedAfter) return true;
  return (
    before!.placement !== after!.placement ||
    before!.rowId !== after!.rowId ||
    !orderTextDocumentsEqual(before!.content, after!.content)
  );
}

// A text node holds no control characters (tab, line feed …): a line break
// is a hardBreak node. What a converter does with pasted text before it
// builds the node — tabs and line breaks become spaces, the rest goes.
export const ORDER_TEXT_CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
// Nor half a surrogate pair (a cut-off emoji): Postgres refuses it in jsonb.
// With the u flag a whole pair is ONE code point, so the class only meets
// the lone halves.
export const ORDER_TEXT_LONE_SURROGATE = /[\ud800-\udfff]/u;
export function sanitizeOrderTextNodeText(text: string): string {
  return text
    .replace(/[\t\n\r]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\ud800-\udfff]/gu, "");
}

import { z } from "zod";
import {
  ORDER_TEXT_ALIGNMENTS,
  ORDER_TEXT_COLOR_KEYS,
  ORDER_TEXT_CONTENT_MAX_BYTES,
  ORDER_TEXT_CONTROL_CHARACTERS,
  ORDER_TEXT_FONTS,
  ORDER_TEXT_LIST_START_MAX,
  ORDER_TEXT_LONE_SURROGATE,
  ORDER_TEXT_MAX_LENGTH,
  ORDER_TEXT_MAX_LIST_DEPTH,
  ORDER_TEXT_PLACEMENTS,
  ORDER_TEXT_SIZE_KEYS,
  orderTextPlainText,
  type OrderTextDocument,
  type OrderTextPlacement,
} from "./order-text-catalog.js";

export * from "./order-text-catalog.js";

// Ordertexter (0254): the document rule and the bodies of POST/PATCH
// /sales-orders/:id/texts and /purchase-orders/:id/texts.

// --- The document (orderTextDocumentSchema) -------------------------------
// ONE rule, strict at every level: an unknown node, mark, attribute, colour,
// typeface or size is a 400 — the client sends keys, never CSS. The server
// derives the plain text (orderTextPlainText) and stores it next to the
// document; the client never sends it.

const markSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("bold") }),
  z.strictObject({ type: z.literal("italic") }),
  z.strictObject({ type: z.literal("underline") }),
  z.strictObject({ type: z.literal("strike") }),
  z.strictObject({
    type: z.literal("textStyle"),
    attrs: z.strictObject({
      color: z.enum(ORDER_TEXT_COLOR_KEYS).optional(),
      font: z.enum(ORDER_TEXT_FONTS).optional(),
      size: z.enum(ORDER_TEXT_SIZE_KEYS).optional(),
    }),
  }),
]);

const inlineSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("text"),
    text: z
      .string()
      .min(1)
      .max(ORDER_TEXT_MAX_LENGTH)
      .refine((text) => !ORDER_TEXT_CONTROL_CHARACTERS.test(text), { message: "A text node cannot hold control characters" })
      // Half a surrogate pair is not text: Postgres refuses it in jsonb (a
      // 500 before this rule).
      .refine((text) => !ORDER_TEXT_LONE_SURROGATE.test(text), { message: "A text node must be well-formed Unicode" }),
    // Each mark at most once.
    marks: z
      .array(markSchema)
      .max(5)
      .refine((marks) => new Set(marks.map((mark) => mark.type)).size === marks.length, { message: "Duplicate mark" })
      .optional(),
  }),
  z.strictObject({ type: z.literal("hardBreak") }),
]);

const alignAttrs = z.strictObject({ align: z.enum(ORDER_TEXT_ALIGNMENTS) });
const paragraphSchema = z.strictObject({ type: z.literal("paragraph"), attrs: alignAttrs, content: z.array(inlineSchema) });
const headingSchema = z.strictObject({ type: z.literal("heading"), attrs: alignAttrs, content: z.array(inlineSchema) });

// Lists nest ORDER_TEXT_MAX_LIST_DEPTH levels: the schema of each level is
// built from the one below, so a list one level too deep is simply not a
// node the innermost list item knows. A list item starts with a paragraph
// (its marker's line), as in ProseMirror.
function listSchemas(level: number): z.ZodType[] {
  const children: z.ZodType[] = level < ORDER_TEXT_MAX_LIST_DEPTH ? [paragraphSchema, ...listSchemas(level + 1)] : [paragraphSchema];
  const child = children.length === 1 ? children[0]! : z.union(children as [z.ZodType, z.ZodType, ...z.ZodType[]]);
  const listItem = z.strictObject({
    type: z.literal("listItem"),
    content: z
      .array(child)
      .min(1)
      .refine((content) => (content[0] as { type?: string } | undefined)?.type === "paragraph", {
        message: "A list item starts with a paragraph",
      }),
  });
  return [
    z.strictObject({ type: z.literal("bulletList"), content: z.array(listItem).min(1) }),
    z.strictObject({
      type: z.literal("orderedList"),
      attrs: z.strictObject({ start: z.number().int().min(1).max(ORDER_TEXT_LIST_START_MAX) }),
      content: z.array(listItem).min(1),
    }),
  ];
}

function jsonBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export const orderTextDocumentSchema = z
  .strictObject({
    type: z.literal("doc"),
    content: z.array(z.union([paragraphSchema, headingSchema, ...listSchemas(1)])).min(1),
  })
  .transform((doc) => doc as OrderTextDocument)
  .superRefine((doc, ctx) => {
    if (jsonBytes(doc) > ORDER_TEXT_CONTENT_MAX_BYTES) {
      ctx.addIssue({ code: "custom", message: `The document is larger than ${ORDER_TEXT_CONTENT_MAX_BYTES} bytes` });
      return;
    }
    const length = orderTextPlainText(doc).length;
    if (length < 1) ctx.addIssue({ code: "custom", message: "The text is empty" });
    else if (length > ORDER_TEXT_MAX_LENGTH) {
      ctx.addIssue({ code: "custom", message: `The text is longer than ${ORDER_TEXT_MAX_LENGTH} characters` });
    }
  });

// --- The bodies -----------------------------------------------------------
// `rowId` is required exactly when the placement is "row". `bumpRevision:
// false` saves without bumping the order's revision (a directive like the
// row schemas'; it only matters for a text on the order's own document —
// orderTextChangesOrderDocument).

const placementSchema = z.enum(ORDER_TEXT_PLACEMENTS);

// The placement/rowId pair: a row text names its row, a freestanding text
// names none. On a PATCH the pair travels together — a rowId without
// placement "row" is refused rather than guessed at.
function placementIssue(data: { placement?: OrderTextPlacement; rowId?: string }): string | null {
  if (data.placement === "row") return data.rowId === undefined ? "rowId is required when placement is \"row\"" : null;
  return data.rowId !== undefined ? "rowId is only allowed when placement is \"row\"" : null;
}
function checkPlacement(data: { placement?: OrderTextPlacement; rowId?: string }, ctx: z.RefinementCtx) {
  const message = placementIssue(data);
  if (message) ctx.addIssue({ code: "custom", message, path: ["rowId"] });
}

const DIRECTIVES = new Set(["bumpRevision"]);
function hasChange(data: Record<string, unknown>): boolean {
  return Object.entries(data).some(([key, value]) => !DIRECTIVES.has(key) && value !== undefined);
}

const salesFields = {
  content: orderTextDocumentSchema,
  placement: placementSchema,
  rowId: z.string().uuid().optional(),
  onOrderDocument: z.boolean().optional(),
  onDeliveryNote: z.boolean().optional(),
  onInvoice: z.boolean().optional(),
  bumpRevision: z.boolean().optional(),
};
const purchaseFields = {
  content: orderTextDocumentSchema,
  placement: placementSchema,
  rowId: z.string().uuid().optional(),
  onOrderDocument: z.boolean().optional(),
  bumpRevision: z.boolean().optional(),
};

export const createSalesOrderTextSchema = z.strictObject(salesFields).superRefine(checkPlacement);
export type CreateSalesOrderTextInput = z.infer<typeof createSalesOrderTextSchema>;

export const updateSalesOrderTextSchema = z
  .strictObject({ ...salesFields, content: orderTextDocumentSchema.optional(), placement: placementSchema.optional() })
  .superRefine(checkPlacement)
  .refine(hasChange, { message: "At least one field must be provided" });
export type UpdateSalesOrderTextInput = z.infer<typeof updateSalesOrderTextSchema>;

export const createPurchaseOrderTextSchema = z.strictObject(purchaseFields).superRefine(checkPlacement);
export type CreatePurchaseOrderTextInput = z.infer<typeof createPurchaseOrderTextSchema>;

export const updatePurchaseOrderTextSchema = z
  .strictObject({ ...purchaseFields, content: orderTextDocumentSchema.optional(), placement: placementSchema.optional() })
  .superRefine(checkPlacement)
  .refine(hasChange, { message: "At least one field must be provided" });
export type UpdatePurchaseOrderTextInput = z.infer<typeof updatePurchaseOrderTextSchema>;

// A text as GET /sales-orders/:id and GET /purchase-orders/:id carry it in
// `texts`, in print order, and as the text routes answer. The purchase
// order's texts have no onDeliveryNote/onInvoice.
export interface OrderText {
  id: string;
  placement: OrderTextPlacement;
  rowId: string | null;
  // The formatted document, and its plain text as the server derived it.
  content: OrderTextDocument;
  text: string;
  onOrderDocument: boolean;
  onDeliveryNote?: boolean;
  onInvoice?: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

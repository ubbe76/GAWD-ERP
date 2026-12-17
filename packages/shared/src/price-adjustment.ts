import { z } from "zod";
import { articleTypeSchema } from "./article.js";
import { businessDateSchema } from "./business-date.js";
import { blankSafe, numericMax, optionalText } from "./coerce.js";
import { currencyCodeSchema } from "./currency.js";
import { listQuerySchema, sortParam } from "./list.js";
import { round4 } from "./money.js";

// Prisjustering i bulk (Artiklar → Prisjustering, migration 0256): many
// prices of ONE kind changed by a percentage or an amount, from a chosen
// day. The pure price rule is the API's price-adjustment/service/adjust-price.ts.

export const PRICE_ADJUSTMENT_KINDS = ["supplier", "standard", "sales", "price_list", "customer"] as const;
export const priceAdjustmentKindSchema = z.enum(PRICE_ADJUSTMENT_KINDS);
export type PriceAdjustmentKind = z.infer<typeof priceAdjustmentKindSchema>;
export const PRICE_ADJUSTMENT_KIND_LABELS: Record<PriceAdjustmentKind, string> = {
  supplier: "Leverantörspris",
  standard: "Standardpris",
  sales: "Försäljningspris",
  price_list: "Prislista",
  customer: "Kundpris",
};

export const PRICE_ADJUSTMENT_METHODS = ["percent", "amount"] as const;
export const priceAdjustmentMethodSchema = z.enum(PRICE_ADJUSTMENT_METHODS);
export type PriceAdjustmentMethod = z.infer<typeof priceAdjustmentMethodSchema>;

// none = the price column's four decimals, cent = öre, unit = hela kronor,
// ten = tiotal.
export const PRICE_ADJUSTMENT_ROUNDINGS = ["none", "cent", "unit", "ten"] as const;
export const priceAdjustmentRoundingSchema = z.enum(PRICE_ADJUSTMENT_ROUNDINGS);
export type PriceAdjustmentRounding = z.infer<typeof priceAdjustmentRoundingSchema>;
export const PRICE_ADJUSTMENT_ROUNDING_LABELS: Record<PriceAdjustmentRounding, string> = {
  none: "Ingen",
  cent: "Öre",
  unit: "Hela kronor",
  ten: "Tiotal",
};

export const PRICE_ADJUSTMENT_STATUSES = ["planned", "applied", "cancelled", "undone"] as const;
export const priceAdjustmentStatusSchema = z.enum(PRICE_ADJUSTMENT_STATUSES);
export type PriceAdjustmentStatus = z.infer<typeof priceAdjustmentStatusSchema>;
export const PRICE_ADJUSTMENT_STATUS_LABELS: Record<PriceAdjustmentStatus, string> = {
  planned: "Planerad",
  applied: "Genomförd",
  cancelled: "Avbruten",
  undone: "Ångrad",
};

export const PRICE_ADJUSTMENT_ROW_OUTCOMES = ["pending", "applied", "skipped", "undone", "undo_skipped"] as const;
export type PriceAdjustmentRowOutcome = (typeof PRICE_ADJUSTMENT_ROW_OUTCOMES)[number];
// Why a row was skipped (or not undone): the price is no longer the one the
// row expects, or the price no longer exists.
export const PRICE_ADJUSTMENT_ROW_REASONS = ["changed", "removed"] as const;
export type PriceAdjustmentRowReason = (typeof PRICE_ADJUSTMENT_ROW_REASONS)[number];

// The most prices one adjustment (and one preview) may hold.
export const PRICE_ADJUSTMENT_MAX_ROWS = 5000;
export const PRICE_ADJUSTMENT_PERCENT_MIN = -99.99;
export const PRICE_ADJUSTMENT_PERCENT_MAX = 1000;
const PRICE_MAX = numericMax(14, 4);

// Urvalet. Which fields a kind reads: supplierId (supplier: the supplier's
// catalog rows; the others: articles with the supplier as huvudleverantör),
// articleGroupIds, articleTypes, articleCodeId, search and activeOnly — all
// kinds; currency — supplier, price_list, customer; priceListId — price_list;
// customerId — customer. A field the kind does not read is dropped.
export const priceAdjustmentSelectionSchema = z.object({
  supplierId: z.string().uuid().optional(),
  articleGroupIds: z.array(z.string().uuid()).max(200).optional(),
  articleTypes: z.array(articleTypeSchema).max(articleTypeSchema.options.length).optional(),
  articleCodeId: z.string().uuid().optional(),
  search: z.string().trim().max(100).optional(),
  activeOnly: z.boolean().default(true),
  currency: currencyCodeSchema.optional(),
  priceListId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
});
export type PriceAdjustmentSelection = z.infer<typeof priceAdjustmentSelectionSchema>;

// Percent: −99,99 … +1 000. Amount: ±, in each row's own currency.
// Rounded to the four decimals price_adjustments.value (and a row's
// own_value) keeps, so the prices are computed from the value the card shows
// (2.55555 % ⇒ 2.5556).
const changeValueSchema = blankSafe(z.coerce.number().min(-PRICE_MAX).max(PRICE_MAX)).transform(round4);

const changeFields = {
  kind: priceAdjustmentKindSchema,
  selection: priceAdjustmentSelectionSchema,
  method: priceAdjustmentMethodSchema,
  value: changeValueSchema,
  rounding: priceAdjustmentRoundingSchema,
};

function percentValueInRange(value: number, path: (string | number)[], ctx: z.RefinementCtx): void {
  if (value < PRICE_ADJUSTMENT_PERCENT_MIN) {
    ctx.addIssue({
      code: "too_small",
      origin: "number",
      minimum: PRICE_ADJUSTMENT_PERCENT_MIN,
      inclusive: true,
      path,
      message: `A percentage must be at least ${PRICE_ADJUSTMENT_PERCENT_MIN}`,
    });
  } else if (value > PRICE_ADJUSTMENT_PERCENT_MAX) {
    ctx.addIssue({
      code: "too_big",
      origin: "number",
      maximum: PRICE_ADJUSTMENT_PERCENT_MAX,
      inclusive: true,
      path,
      message: `A percentage must be at most ${PRICE_ADJUSTMENT_PERCENT_MAX}`,
    });
  }
}

// The adjustment's percentage and every row's own one hold the same limits.
function percentInRange(
  input: { method: PriceAdjustmentMethod; value: number; rows?: { value?: number | null }[] },
  ctx: z.RefinementCtx
): void {
  if (input.method !== "percent") return;
  percentValueInRange(input.value, ["value"], ctx);
  input.rows?.forEach((row, i) => {
    if (row.value !== undefined && row.value !== null) percentValueInRange(row.value, ["rows", i, "value"], ctx);
  });
}

// POST /price-adjustments/preview
export const previewPriceAdjustmentSchema = z.object(changeFields).superRefine(percentInRange);
export type PreviewPriceAdjustmentInput = z.infer<typeof previewPriceAdjustmentSchema>;

// POST /price-adjustments — the selection and the change again, the day and
// the rows the user left ticked, each with the price the preview showed and,
// when the user gave the row another change (Egen ändring), its own
// percentage or amount in the adjustment's method. The server computes the
// row's new price from it with the adjustment's rounding.
export const createPriceAdjustmentSchema = z
  .object({
    ...changeFields,
    validFrom: businessDateSchema,
    note: optionalText(2000).optional(),
    rows: z
      .array(
        z.object({
          key: z.string().min(1).max(120),
          oldPrice: blankSafe(z.coerce.number().min(0).max(PRICE_MAX)),
          value: changeValueSchema.nullable().optional(),
        })
      )
      .min(1)
      .max(PRICE_ADJUSTMENT_MAX_ROWS)
      .refine((rows) => new Set(rows.map((r) => r.key)).size === rows.length, { message: "Duplicate row key" }),
  })
  .superRefine(percentInRange);
export type CreatePriceAdjustmentInput = z.infer<typeof createPriceAdjustmentSchema>;

export const listPriceAdjustmentsQuerySchema = listQuerySchema.extend({
  status: priceAdjustmentStatusSchema.optional(),
  kind: priceAdjustmentKindSchema.optional(),
  sort: sortParam(["number", "kind", "validFrom", "status", "createdAt"]),
});
export type ListPriceAdjustmentsQuery = z.infer<typeof listPriceAdjustmentsQuerySchema>;

// --- Answers ---

// negative: the new price would be below zero; out_of_range: above what the
// price column holds. Such a row cannot be saved.
export type PriceAdjustmentRowProblem = "negative" | "out_of_range";

export interface PriceAdjustmentPreviewRow {
  // The price's natural key — sent back in createPriceAdjustmentSchema.rows.
  key: string;
  articleId: string;
  articleNumber: string;
  articleName: string;
  // Supplier, price list or customer; null for standard and sales.
  partner: string | null;
  // 1 = the base price; above = a staffel step.
  fromQuantity: number;
  currency: string;
  oldPrice: number;
  newPrice: number;
  problem: PriceAdjustmentRowProblem | null;
  // Another planned adjustment already holds this price — the one applied
  // last skips it.
  alreadyPlanned: boolean;
}

export interface PriceAdjustmentPreview {
  rows: PriceAdjustmentPreviewRow[];
  // The currencies in the selection, sorted.
  currencies: string[];
  // How many of the rows have alreadyPlanned.
  alreadyPlannedCount: number;
}

// The names behind the selection's ids, read live (null = no longer there).
export interface PriceAdjustmentSelectionNames {
  supplier: string | null;
  articleGroups: string[];
  articleCode: string | null;
  priceList: string | null;
  customer: string | null;
}

export interface PriceAdjustmentRowCounts {
  pending: number;
  applied: number;
  skipped: number;
  undone: number;
  undoSkipped: number;
}

export interface PriceAdjustmentListRow {
  id: string;
  number: string;
  kind: PriceAdjustmentKind;
  method: PriceAdjustmentMethod;
  value: number;
  rounding: PriceAdjustmentRounding;
  validFrom: string;
  selection: PriceAdjustmentSelection;
  selectionNames: PriceAdjustmentSelectionNames;
  status: PriceAdjustmentStatus;
  note: string | null;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  appliedBy: string | null;
  appliedByName: string | null;
  appliedAt: string | null;
  cancelledBy: string | null;
  cancelledByName: string | null;
  cancelledAt: string | null;
  undoneBy: string | null;
  undoneByName: string | null;
  undoneAt: string | null;
  rowCount: number;
  counts: PriceAdjustmentRowCounts;
}

export interface PriceAdjustmentRow {
  id: string;
  key: string;
  articleId: string | null;
  articleNumber: string;
  articleName: string;
  partnerName: string | null;
  fromQuantity: number;
  currency: string;
  oldPrice: number;
  newPrice: number;
  // Egen ändring: the row's own percentage or amount (the adjustment's
  // method); null = the adjustment's value.
  ownValue: number | null;
  outcome: PriceAdjustmentRowOutcome;
  reason: PriceAdjustmentRowReason | null;
}

export interface PriceAdjustmentDetail extends PriceAdjustmentListRow {
  rows: PriceAdjustmentRow[];
}

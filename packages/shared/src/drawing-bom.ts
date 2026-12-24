import { z } from "zod";
import { articleTypeSchema, type ArticleType } from "./article.js";
import { blankSafe, numericMax, numericStep, optionalText } from "./coerce.js";

// Läs in från ritning (Beredning): the parts list (stycklista/BOM) printed on
// a drawing as a proposal for the article's structure. Nothing is stored
// until the user has reviewed the list and pressed Lägg till.

// Rules read the PDF's text on the server; the AI is only asked when the user
// presses Tolka med AI.
export const DRAWING_BOM_ENGINES = ["rules", "ai"] as const;
export type DrawingBomEngine = (typeof DRAWING_BOM_ENGINES)[number];
export const interpretDrawingBomSchema = z.object({ engine: z.enum(DRAWING_BOM_ENGINES).default("rules") }).strict();

// What the reading came to: rows, no parts list found, a PDF without text
// (scanned, or its text drawn as lines), a PDF that could not be read, or a
// picture — which only the AI can read.
export type DrawingBomOutcome = "rows" | "no_table" | "no_text" | "unreadable" | "image";

export interface DrawingBomArticle {
  id: string;
  articleNumber: string;
  name: string;
  type: ArticleType;
  active: boolean;
  // The base unit first (unitId ""), then the alternative ones; factor =
  // quantity_per_base.
  units: { unitId: string; code: string; factor: number }[];
}

// How an article that does not have the printed number as its article number
// was found — a suggestion the user takes or leaves.
export type DrawingBomSuggestionVia = "format" | "drawing" | "supplier" | "customer" | "name";

export interface DrawingBomRow {
  // As printed.
  position: string | null;
  articleNumber: string | null;
  name: string | null;
  quantity: number | null;
  // Lower case; "st" for every way of saying pieces.
  unit: string | null;
  lengthMm: number | null;
  material: string | null;
  // The AI was not sure of the row.
  uncertain: boolean;
  // The article whose article number is the printed one.
  article: DrawingBomArticle | null;
  suggestion: { article: DrawingBomArticle; via: DrawingBomSuggestionVia } | null;
  // The printed number is the article's own.
  self: boolean;
  // Pos. 1.2 under a Pos. 1 on the same list: a part of that one.
  partOf: string | null;
}

export interface DrawingBomProposal {
  engine: DrawingBomEngine;
  outcome: DrawingBomOutcome;
  rows: DrawingBomRow[];
  // Tolka med AI is offered (a mode is chosen and a key saved).
  aiAvailable: boolean;
  // Why Tolka med AI gave no rows, or only some (Swedish text).
  aiError: string | null;
  // The model that answered; null for the rules and a failed call.
  aiModel: string | null;
}

// The reviewed list, written in one go: every row or none. A row is an
// article in the register or a new one; the quantity of a new article is in
// its base unit.
export const BOM_ROWS_MAX = 500;
const newBomArticleSchema = z
  .object({
    // null = the next number in the default article series. The same number on
    // several rows is one article.
    articleNumber: z.string().trim().min(1).max(50).nullable(),
    name: z.string().trim().min(1).max(255),
    type: articleTypeSchema,
    // Omitted = "st".
    unitId: z.string().uuid().nullable().optional(),
  })
  .strict();
export const addBomRowsSchema = z
  .object({
    rows: z
      .array(
        z
          .object({
            componentArticleId: z.string().uuid().optional(),
            newArticle: newBomArticleSchema.optional(),
            quantity: blankSafe(z.coerce.number().min(numericStep(4)).max(numericMax(14, 4))),
            unitId: z.string().uuid().nullable().optional(),
            position: optionalText(20).optional(),
          })
          .strict()
          .refine((row) => (row.componentArticleId === undefined) !== (row.newArticle === undefined), "Either componentArticleId or newArticle")
          .refine((row) => row.newArticle === undefined || !row.unitId, "A new article's quantity is in its base unit")
      )
      .min(1)
      .max(BOM_ROWS_MAX),
  })
  .strict();
export type AddBomRowsInput = z.infer<typeof addBomRowsSchema>;

export interface AddBomRowsResult {
  added: number;
  created: { id: string; articleNumber: string }[];
}

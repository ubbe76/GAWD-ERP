import { z } from "zod";

// Stycklistan på ritningen — what an AI interpretation answers with: the
// rows as printed, without any article id (matching is done locally on the
// answer). Pure: the service validates every answer against this, whatever
// the interpreter.

export const aiDrawingBomRowSchema = z.object({
  position: z.string().nullable(),
  articleNumber: z.string().nullable(),
  name: z.string().nullable(),
  quantity: z.number().finite().nullable(),
  unit: z.string().nullable(),
  lengthMm: z.number().finite().nullable(),
  material: z.string().nullable(),
  confidence: z.enum(["high", "low"]),
});
export const aiDrawingBomRowsSchema = z.array(aiDrawingBomRowSchema);
export type AiDrawingBomRow = z.infer<typeof aiDrawingBomRowSchema>;

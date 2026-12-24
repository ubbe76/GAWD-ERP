import { z } from "zod";

// Filer på dokument (2026-12-24): which of an article's files follow an
// order's documents — on paper and by e-mail alike. The choice is made once,
// per file on the article card (for a drawing revision's file: per drawing
// number, so a new revision inherits it).
//   manufacturing — the TO printout
//   purchase      — förfrågan and inköpsorder
//   sales         — offert and orderbekräftelse
// Plocklista, följesedel and faktura never carry files.
export const FILE_DOCUMENT_AREAS = ["manufacturing", "purchase", "sales"] as const;
export type FileDocumentArea = (typeof FILE_DOCUMENT_AREAS)[number];
export const fileDocumentAreaSchema = z.enum(FILE_DOCUMENT_AREAS);

// What a new file follows until the setting newFileDocuments says otherwise —
// the same as the columns' defaults: nothing goes to a customer by itself.
export const DEFAULT_NEW_FILE_DOCUMENTS: readonly FileDocumentArea[] = ["manufacturing", "purchase"];

// PATCH /articles/:id/files/:fileId.
export const updateArticleFileSchema = z
  .object({
    withManufacturing: z.boolean().optional(),
    withPurchase: z.boolean().optional(),
    withSales: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");
export type UpdateArticleFileInput = z.infer<typeof updateArticleFileSchema>;

// The files chosen for ONE printout or mail, as keys: the drawing's id for a
// revision's file, the file's own id for a loose one.
export const DOCUMENT_FILE_KEYS_MAX = 1000;
export const documentFileKeysSchema = z.array(z.string().uuid()).max(DOCUMENT_FILE_KEYS_MAX);

// ?files= on the document PDFs: omitted = the preselected files, "none" (or
// empty) = no files, otherwise the keys. Bounded lower than the mail's: the
// keys travel in the URL.
export const DOCUMENT_FILE_QUERY_MAX = 300;
export const documentFilesQuerySchema = z.object({
  files: z
    .string()
    .transform((raw) =>
      raw === "none"
        ? []
        : raw
            .split(",")
            .map((part) => part.trim())
            .filter((part) => part !== "")
    )
    .pipe(z.array(z.string().uuid()).max(DOCUMENT_FILE_QUERY_MAX))
    .optional(),
});

// One row of GET …/document-files: a file that can follow the document.
export interface DocumentFile {
  key: string;
  // The article file, or the lego operation's own file (articleId null).
  fileId: string;
  articleId: string | null;
  articleNumber: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  drawingNumber: string | null;
  revision: string | null;
  // The article card's choice for this kind of document.
  preselected: boolean;
  // A DXF follows a mail but can't be printed.
  printable: boolean;
  // A lego row's drawing: always sent, whatever is chosen.
  locked: boolean;
}

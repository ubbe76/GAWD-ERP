import { z } from "zod";
import {
  sendDocumentEmailSchema,
  sendPurchaseOrderEmailSchema,
  sendPurchaseReminderSchema,
  sendSalesOrderEmailSchema,
  sendSupplierDocumentEmailSchema,
} from "./mail.js";
import { sendDeviationEmailSchema } from "./quality.js";
import { sendReminderSchema } from "./sales.js";

// Eget e-postprogram (0265): gawd makes the mail ready as a draft file the
// user opens and sends in their own program — every document mail a user
// sends. `mail` is the body the document's own send route takes
// (…/send-email, …/reminders, …/email), so the two buttons of a send dialog
// post the same thing.
const draftOf = <K extends string, M extends z.ZodType>(document: K, mail: M) =>
  z.object({ document: z.literal(document), documentId: z.string().uuid(), mail });

export const createEmailDraftSchema = z.discriminatedUnion("document", [
  draftOf("inquiry", sendSupplierDocumentEmailSchema),
  draftOf("purchase_order", sendPurchaseOrderEmailSchema),
  draftOf("purchase_reminder", sendPurchaseReminderSchema),
  // Quote or order confirmation: the mail's `variant`.
  draftOf("sales_order", sendSalesOrderEmailSchema),
  draftOf("invoice", sendDocumentEmailSchema),
  draftOf("payment_reminder", sendReminderSchema),
  draftOf("deviation", sendDeviationEmailSchema),
]);
export type CreateEmailDraftInput = z.infer<typeof createEmailDraftSchema>;

export const listEmailDraftsQuerySchema = z.object({ documentId: z.string().uuid() });

// The file's answer carries the draft's id beside it.
export const EMAIL_DRAFT_ID_HEADER = "x-email-draft-id";

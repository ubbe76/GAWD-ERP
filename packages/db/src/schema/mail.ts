import { boolean, customType, index, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./auth";

// Same pattern as article.ts/system.ts — no built-in bytea helper.
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// Which business document an email carried. "test" rows come from the
// "Skicka testmejl" button on /system/installningar and have no documentId.
// A "payment_reminder" (B3) carries the invoice's OWN id as documentId — the
// reminder is not a document of its own, it is an event on the invoice, so
// the invoice card's send history shows invoice and reminder emails together.
// "alert_digest" is the daily aviseringar sammanställning (migration 0134):
// no documentId, and never resent — the content would be stale.
// "deviation" is the reklamationsrapport of an avvikelse (migration 0153).
export const emailDocumentTypeEnum = pgEnum("email_document_type", [
  "inquiry",
  "purchase_order",
  "quote",
  "order_confirmation",
  "invoice",
  "payment_reminder",
  "test",
  "alert_digest",
  "deviation",
  // Påminnelse till leverantören (0247): against the purchase order's id.
  "purchase_order_confirmation_reminder",
  "purchase_order_delivery_reminder",
]);

export const emailStatusEnum = pgEnum("email_status", ["sent", "failed"]);

// Append-only outbound email log. Every SMTP attempt gets a row — successful
// or not — so users can audit what actually reached customers/suppliers and
// retry failures from /system/e-postlogg.
export const emailLog = pgTable("email_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  documentType: emailDocumentTypeEnum("document_type").notNull(),
  documentId: uuid("document_id"),
  recipient: varchar("recipient", { length: 255 }).notNull(),
  subject: varchar("subject", { length: 255 }).notNull(),
  // Body text as sent — lets "Skicka om" resend a failed email faithfully.
  message: text("message").notNull().default(""),
  // Whether article drawings were attached — reused on resend.
  attachDrawings: boolean("attach_drawings").notNull().default(false),
  // The chosen files' keys (0260): the drawing's id for a revision's file,
  // the file's own id for a loose one — Skicka om sends the same choice, with
  // the revision in force then. Null = logged before 0260, or not applicable.
  attachedFiles: text("attached_files").array(),
  // Visa tilläggspriser as sent (quote/order confirmation only; null = not
  // applicable) — reused on resend (configurator 4b).
  showConfigurationPrices: boolean("show_configuration_prices"),
  // Avvikelser (migration 0153): the reklamationsrapport was sent with
  // Orsaksanalys/Åtgärd/Beslut — reused on resend. Null = not applicable.
  includeDetails: boolean("include_details"),
  // Kopia (migration 0217): the cc addresses as sent (inquiry / purchase
  // order) — reused on resend. Empty = no copy.
  cc: text("cc")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  // E-postsignatur (migration 0219): the user the mail was sent as — whose
  // signature it carried; Skicka om signs with the same user's. Null = no
  // user behind it (test mail, the digest) or sent before 0219.
  senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
  // Orderbekräftelsen "ändrad sedan dess" (migration 0251): the revision of
  // the document the attachment was rendered from (quote / order
  // confirmation). Null = not applicable, or sent before 0251.
  documentRevision: integer("document_revision"),
  // Eget e-postprogram (migration 0265): not sent by gawd — the user opened
  // gawd's draft in their own mail program and said it was sent. `status` is
  // then "sent" and the row is written when they said so.
  ownClient: boolean("own_client").notNull().default(false),
  status: emailStatusEnum("status").notNull(),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  // A document's mails, newest first: the cards' history and the IO list's
  // Påmind (the latest reminder per order, read per row) — 0247.
  index("email_log_document_idx").on(table.documentId, table.createdAt),
]);

// A betalningspåminnelse in a draft: what the PDF says, so the reminder is
// registered as it was printed when the user says the mail has gone.
export interface EmailDraftReminder {
  level: number;
  fee: number;
  // YYYY-MM-DD, the PDF's date — the påminnelseavgift is booked on it.
  reminderDate: string;
  filename: string;
}

// Eget e-postprogram (migration 0265): a mail gawd made ready and handed over
// as a file, waiting for the answer to "Har du skickat mejlet?". gawd cannot
// see whether it went, so nothing has happened to the document yet. Yes writes
// the email_log row, does what a sent mail does and takes the row away; no
// only takes it away. The mail itself is not kept — except a påminnelse's
// PDF, which is archived as sent.
export const emailDrafts = pgTable("email_drafts", {
  id: uuid("id").primaryKey().defaultRandom(),
  // The rest is email_log's, column for column.
  documentType: emailDocumentTypeEnum("document_type").notNull(),
  documentId: uuid("document_id").notNull(),
  recipient: varchar("recipient", { length: 255 }).notNull(),
  subject: varchar("subject", { length: 255 }).notNull(),
  message: text("message").notNull().default(""),
  attachedFiles: text("attached_files").array(),
  showConfigurationPrices: boolean("show_configuration_prices"),
  includeDetails: boolean("include_details"),
  cc: text("cc")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
  documentRevision: integer("document_revision"),
  // payment_reminder only.
  reminder: jsonb("reminder").$type<EmailDraftReminder>(),
  reminderPdf: bytea("reminder_pdf"),
  // Someone answered yes and it is being carried out (mail-drafts.repository.ts).
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("email_drafts_document_idx").on(table.documentId, table.createdAt)]);

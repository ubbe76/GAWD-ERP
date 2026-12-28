import type { CreateEmailDraftInput } from "@navet/shared";
import type { EmailDraftReminder } from "@navet/db";
import type { MailDraftsRepository } from "../repository/mail-drafts.repository.js";
import type { PurchaseService } from "../../purchase/service/purchase.service.js";
import type { InvoiceService } from "../../sales/service/invoice.service.js";
import type { SalesService } from "../../sales/service/sales.service.js";
import type { QualityService } from "../../quality/service/quality.service.js";
import { composeMail } from "./mail-compose.js";
import { draftFileName, mailDraftFile } from "./mail-draft-file.js";
import type { MailSignatureService } from "./mail-signature.js";
import { loggedMail, type OutgoingMail } from "./mail.service.js";

export class EmailDraftNotFoundError extends Error {
  constructor(id: string) {
    super(`E-mail draft ${id} is already answered`);
    this.name = "EmailDraftNotFoundError";
  }
}

// Eget e-postprogram (2026-12-28, the user's wish): the mail gawd would have
// sent, handed over as a file the user opens and sends in their own program.
// Each document's module makes its mail ready with the same function whether
// gawd sends it or not (…Mail) and knows what happens when it has gone
// (…MailSent). gawd never sees the user's program send it, so a draft changes
// nothing until the user says it was sent — then exactly what a mail of
// gawd's own would have changed.
export function createMailDraftsService(deps: {
  repo: MailDraftsRepository;
  signatures: Pick<MailSignatureService, "forSending">;
  purchase: Pick<
    PurchaseService,
    "inquiryMail" | "inquiryMailSent" | "purchaseOrderMail" | "purchaseOrderMailSent" | "reminderMail" | "reminderMailSent"
  >;
  sales: Pick<SalesService, "salesOrderMail" | "salesOrderMailSent">;
  invoices: Pick<InvoiceService, "invoiceMail" | "reminderMail" | "reminderMailSent">;
  quality: Pick<QualityService, "deviationMail" | "deviationMailSent">;
}) {
  const { repo, signatures, purchase, sales, invoices, quality } = deps;

  type Prepared = { mail: OutgoingMail; reminder?: EmailDraftReminder; reminderPdf?: Buffer };

  async function prepare(input: CreateEmailDraftInput, user: { id: string; name: string }): Promise<Prepared> {
    const id = input.documentId;
    switch (input.document) {
      case "inquiry":
        return { mail: await purchase.inquiryMail(id, input.mail, user.id) };
      case "purchase_order":
        return { mail: await purchase.purchaseOrderMail(id, input.mail, user.id) };
      case "purchase_reminder":
        return { mail: await purchase.reminderMail(id, input.mail, user) };
      case "sales_order":
        return { mail: await sales.salesOrderMail(id, input.mail, user.id) };
      case "invoice":
        return { mail: await invoices.invoiceMail(id, input.mail, user.id) };
      case "payment_reminder": {
        const { mail, reminder } = await invoices.reminderMail(id, input.mail, user.id);
        const { document, ...rest } = reminder;
        return { mail, reminder: { ...rest, filename: document.filename }, reminderPdf: document.content };
      }
      case "deviation":
        return { mail: await quality.deviationMail(id, input.mail, user.id) };
    }
  }

  return {
    async create(input: CreateEmailDraftInput, user: { id: string; name: string }) {
      const { mail, reminder = null, reminderPdf = null } = await prepare(input, user);
      const composed = await composeMail(mail, signatures);
      const content = await mailDraftFile({ to: mail.to, subject: mail.subject, ...composed });
      const { attachDrawings: _derived, ...logged } = loggedMail(mail, composed.cc);
      const id = await repo.create({ ...logged, documentId: input.documentId, reminder, reminderPdf });
      return { id, filename: draftFileName(composed.attachments), content };
    },

    list: (documentId: string) => repo.list(documentId),

    async documentType(id: string) {
      const type = await repo.documentType(id);
      if (type === null) throw new EmailDraftNotFoundError(id);
      return type;
    },

    // "Ja": the mail has gone. The document may have changed since the draft
    // was made — that stops nothing, as little as for a mail of gawd's own.
    // Only a påminnelse can be refused (paid meanwhile, its month locked):
    // it is registered first, and the draft then stays for a new try.
    async confirmSent(id: string, userId: string) {
      const draft = await repo.claim(id);
      if (!draft) throw new EmailDraftNotFoundError(id);
      if (draft.reminder) {
        const { filename, ...rest } = draft.reminder;
        try {
          await invoices.reminderMailSent(draft.documentId, { ...rest, document: { filename, content: draft.reminderPdf! } }, userId);
        } catch (err) {
          await repo.release(id);
          throw err;
        }
      }
      const logged = await repo.complete(draft);
      switch (draft.documentType) {
        case "inquiry":
          await purchase.inquiryMailSent(draft.documentId);
          break;
        case "purchase_order":
          await purchase.purchaseOrderMailSent(draft.documentId);
          break;
        case "purchase_order_confirmation_reminder":
        case "purchase_order_delivery_reminder":
          await purchase.reminderMailSent(
            draft.documentId,
            {
              kind: draft.documentType === "purchase_order_confirmation_reminder" ? "confirmation" : "delivery",
              to: draft.recipient,
              cc: draft.cc,
            },
            userId
          );
          break;
        case "quote":
          await sales.salesOrderMailSent(draft.documentId, "quote");
          break;
        case "order_confirmation":
          await sales.salesOrderMailSent(draft.documentId, "confirmation");
          break;
        case "deviation":
          await quality.deviationMailSent(draft.documentId, logged, userId);
          break;
        // An invoice stays as it is; the påminnelse was registered above.
        // The test mail and the digest are never drafts.
        case "invoice":
        case "payment_reminder":
        case "test":
        case "alert_digest":
          break;
      }
    },

    // "Nej": nothing went out, and nothing has happened to the document.
    async remove(id: string) {
      if (!(await repo.remove(id))) throw new EmailDraftNotFoundError(id);
    },
  };
}

export type MailDraftsService = ReturnType<typeof createMailDraftsService>;

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  createEmailDraftSchema,
  EMAIL_DRAFT_ID_HEADER,
  listEmailDraftsQuerySchema,
  satisfiesRule,
  type CreateEmailDraftInput,
  type EmailDocumentType,
} from "@navet/shared";
import { ForbiddenError } from "../../auth/middleware/permission.middleware.js";
import { inquiryError, purchaseOrderMailError } from "../../purchase/routes/purchase.routes.js";
import { qualityError } from "../../quality/routes/quality.routes.js";
import { invoiceError } from "../../sales/routes/invoice.routes.js";
import { salesOrderMailError } from "../../sales/routes/sales.routes.js";
import { contentDisposition } from "../../system/service/content-disposition.js";
import { errorBody } from "../../system/service/error-body.js";
import { EmailDraftNotFoundError, type MailDraftsService } from "../service/mail-drafts.service.js";
import { resendAccessRule } from "../service/resend-access.js";

// What a document's own send route answers when it refuses, and the type its
// access rule is read from (resendAccessRule: Inköp, Försäljning or Kvalitet).
const DOCUMENTS: Record<
  CreateEmailDraftInput["document"],
  { type: EmailDocumentType; refusal: (err: unknown, reply: FastifyReply) => unknown }
> = {
  inquiry: { type: "inquiry", refusal: inquiryError },
  purchase_order: { type: "purchase_order", refusal: purchaseOrderMailError },
  purchase_reminder: { type: "purchase_order_confirmation_reminder", refusal: purchaseOrderMailError },
  sales_order: { type: "quote", refusal: salesOrderMailError },
  invoice: { type: "invoice", refusal: invoiceError },
  payment_reminder: { type: "payment_reminder", refusal: invoiceError },
  deviation: { type: "deviation", refusal: qualityError },
};

// Eget e-postprogram. Registered in the protected scope with the e-mail
// log's rules: the cards read their unanswered drafts like their history, and
// the document's type decides who may make and answer one.
export async function mailDraftRoutes(app: FastifyInstance, opts: { service: MailDraftsService }) {
  const { service } = opts;

  const mayWrite = (req: FastifyRequest, type: EmailDocumentType) => satisfiesRule(req.user!, resendAccessRule(type));

  app.get("/email-drafts", async (req) => service.list(listEmailDraftsQuerySchema.parse(req.query).documentId));

  // Answers with the file itself; the draft's id is in a header.
  app.post("/email-drafts", async (req, reply) => {
    const input = createEmailDraftSchema.parse(req.body);
    const { type, refusal } = DOCUMENTS[input.document];
    if (!mayWrite(req, type)) return reply.code(403).send(errorBody(new ForbiddenError()));
    try {
      const { id, filename, content } = await service.create(input, { id: req.user!.id, name: req.user!.name });
      reply.header("Content-Type", "message/rfc822");
      reply.header("Content-Disposition", contentDisposition(filename));
      reply.header(EMAIL_DRAFT_ID_HEADER, id);
      return await reply.code(201).send(content);
    } catch (err) {
      return refusal(err, reply);
    }
  });

  // "Har du skickat mejlet?" — Ja.
  app.post<{ Params: { id: string } }>("/email-drafts/:id/confirm", async (req, reply) => {
    try {
      if (!mayWrite(req, await service.documentType(req.params.id))) return reply.code(403).send(errorBody(new ForbiddenError()));
      await service.confirmSent(req.params.id, req.user!.id);
      return await reply.code(204).send();
    } catch (err) {
      if (err instanceof EmailDraftNotFoundError) return reply.code(404).send(errorBody(err));
      // Only registering a påminnelse can be refused here.
      return invoiceError(err, reply);
    }
  });

  // Nej, ta bort.
  app.delete<{ Params: { id: string } }>("/email-drafts/:id", async (req, reply) => {
    try {
      if (!mayWrite(req, await service.documentType(req.params.id))) return reply.code(403).send(errorBody(new ForbiddenError()));
      await service.remove(req.params.id);
      return await reply.code(204).send();
    } catch (err) {
      if (err instanceof EmailDraftNotFoundError) return reply.code(404).send(errorBody(err));
      throw err;
    }
  });
}

import { and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { emailDrafts, emailLog, users, type Db } from "@navet/db";

export type NewEmailDraft = Omit<typeof emailDrafts.$inferInsert, "id" | "claimedAt" | "createdAt">;
export type EmailDraftRow = typeof emailDrafts.$inferSelect;

// Eget e-postprogram (0265): the mails handed over as a file, waiting for the
// answer to "Har du skickat mejlet?".
export function createMailDraftsRepository(db: Db) {
  // Nobody is carrying out a yes: never claimed, or the server went down in
  // the middle of one.
  const unclaimed = or(isNull(emailDrafts.claimedAt), lt(emailDrafts.claimedAt, sql`now() - interval '1 minute'`));

  return {
    async create(draft: NewEmailDraft): Promise<string> {
      const [row] = await db.insert(emailDrafts).values(draft).returning({ id: emailDrafts.id });
      return row!.id;
    },

    async list(documentId: string) {
      return db
        .select({
          id: emailDrafts.id,
          documentType: emailDrafts.documentType,
          recipient: emailDrafts.recipient,
          cc: emailDrafts.cc,
          subject: emailDrafts.subject,
          senderName: users.name,
          createdAt: emailDrafts.createdAt,
        })
        .from(emailDrafts)
        .leftJoin(users, eq(users.id, emailDrafts.senderId))
        .where(eq(emailDrafts.documentId, documentId))
        .orderBy(desc(emailDrafts.createdAt), emailDrafts.id);
    },

    async documentType(id: string) {
      const [row] = await db.select({ documentType: emailDrafts.documentType }).from(emailDrafts).where(eq(emailDrafts.id, id));
      return row?.documentType ?? null;
    },

    // Yes: one answer at a time. Null = answered already, or being answered.
    async claim(id: string): Promise<EmailDraftRow | null> {
      const [row] = await db
        .update(emailDrafts)
        .set({ claimedAt: sql`now()` })
        .where(and(eq(emailDrafts.id, id), unclaimed))
        .returning();
      return row ?? null;
    },

    async release(id: string): Promise<void> {
      await db.update(emailDrafts).set({ claimedAt: null }).where(eq(emailDrafts.id, id));
    },

    // The mail has gone: the e-mail log's row, and the draft away — together.
    async complete(draft: EmailDraftRow) {
      const { documentType, documentId, recipient, cc, subject, message, attachedFiles } = draft;
      const { showConfigurationPrices, includeDetails, senderId, documentRevision } = draft;
      return db.transaction(async (tx) => {
        await tx.delete(emailDrafts).where(eq(emailDrafts.id, draft.id));
        const [row] = await tx
          .insert(emailLog)
          .values({
            documentType,
            documentId,
            recipient,
            cc,
            subject,
            message,
            attachDrawings: (attachedFiles?.length ?? 0) > 0,
            attachedFiles,
            showConfigurationPrices,
            includeDetails,
            senderId,
            documentRevision,
            ownClient: true,
            status: "sent",
            error: null,
          })
          .returning();
        return row!;
      });
    },

    // No: false = answered already, or being answered.
    async remove(id: string): Promise<boolean> {
      const rows = await db
        .delete(emailDrafts)
        .where(and(eq(emailDrafts.id, id), unclaimed))
        .returning({ id: emailDrafts.id });
      return rows.length > 0;
    },
  };
}

export type MailDraftsRepository = ReturnType<typeof createMailDraftsRepository>;

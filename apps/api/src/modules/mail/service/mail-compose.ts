import type { MailSignatureService } from "./mail-signature.js";
import { SIGNATURE_LOGO_CID, signMail } from "./mail-signature.js";
import type { OutgoingMail } from "./mail.service.js";

export interface MailPart {
  filename: string;
  content: Buffer;
  // The signature's inline logo (referenced as cid: in the HTML part).
  cid?: string;
  contentType?: string;
}

export interface ComposedMail {
  cc: string[];
  text: string;
  html: string | undefined;
  attachments: MailPart[];
}

// The copy as sent: trimmed, without duplicates (case-insensitive) and
// without the recipient itself.
export function normalizeCc(cc: string[] | undefined, to: string): string[] {
  const seen = new Set([to.trim().toLowerCase()]);
  const result: string[] = [];
  for (const raw of cc ?? []) {
    const address = raw.trim();
    const key = address.toLowerCase();
    if (!address || seen.has(key)) continue;
    seen.add(key);
    result.push(address);
  }
  return result;
}

// What the recipient gets — the same whether gawd sends it (sendMail) or the
// user does from their own program (mail-draft-file.ts): the message with the
// sender's signature under it (only for a mail without its own HTML part),
// the attachments and the signature's logo last among them.
export async function composeMail(
  mail: OutgoingMail,
  signatures: Pick<MailSignatureService, "forSending"> | null
): Promise<ComposedMail> {
  const signature =
    mail.sender && signatures && mail.html === undefined
      ? await signatures.forSending(mail.sender.userId, mail.sender.language)
      : null;
  const signed = signature ? signMail(mail.message, signature) : null;
  const attachments: MailPart[] = [...(mail.attachments ?? [])];
  if (signed?.logo) {
    attachments.push({
      filename: signed.logo.filename,
      content: signed.logo.content,
      cid: SIGNATURE_LOGO_CID,
      contentType: signed.logo.contentType,
    });
  }
  return {
    cc: normalizeCc(mail.cc, mail.to),
    text: signed ? signed.text : mail.message,
    html: signed ? signed.html : mail.html,
    attachments,
  };
}

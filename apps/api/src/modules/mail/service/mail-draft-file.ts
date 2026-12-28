import nodemailer from "nodemailer";
import type { ComposedMail } from "./mail-compose.js";

// Eget e-postprogram: the mail as a file (.eml) the user's own program opens.
//
// - X-Unsent: 1 — Outlook (and Thunderbird) opens the file as a draft to
//   change and send.
// - Apple Mail has no such header (tried 2026-12-28 with its own draft headers
//   and as .emlx): it always shows the file as a received mail, and Brev →
//   Skicka igen turns it into a new one with everything kept. The dialog says
//   so (lib/mailDraft.ts).
// - No From, Date or Message-ID: the program fills in the user's own account
//   and the time it is sent. A From of gawd's made Outlook ask for an account
//   it does not have, and a Message-ID would be the same in every copy sent
//   from one file.
const UNSENT_HEADERS = ["From", "Date", "Message-ID"];

const HEADER_END = Buffer.from("\r\n\r\n");

// The header block without the named headers (a folded header's continuation
// lines go with it) and with X-Unsent first. Bytes in, bytes out: the body is
// never decoded.
export function asUnsent(raw: Buffer): Buffer {
  const end = raw.indexOf(HEADER_END);
  const head = raw.subarray(0, end).toString("latin1");
  const drop = new Set(UNSENT_HEADERS.map((name) => name.toLowerCase()));
  const kept = head
    .split(/\r\n(?![ \t])/)
    .filter((header) => !drop.has(header.slice(0, header.indexOf(":")).trim().toLowerCase()));
  return Buffer.concat([Buffer.from(["X-Unsent: 1", ...kept].join("\r\n"), "latin1"), raw.subarray(end)]);
}

// nodemailer's own composer, answered as bytes instead of sent anywhere.
const composer = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "windows" });

export async function mailDraftFile(mail: { to: string; subject: string } & ComposedMail): Promise<Buffer> {
  const { message } = await composer.sendMail({
    to: mail.to,
    cc: mail.cc.length > 0 ? mail.cc : undefined,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    attachments: mail.attachments.length > 0 ? mail.attachments : undefined,
  });
  return asUnsent(message as Buffer);
}

// "IO-1042.pdf" → "IO-1042.eml".
export function draftFileName(attachments: readonly { filename: string }[]): string {
  return `${(attachments[0]?.filename ?? "Utkast").replace(/\.pdf$/i, "")}.eml`;
}

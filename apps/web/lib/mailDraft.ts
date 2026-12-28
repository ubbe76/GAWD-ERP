import { API_URL, apiErrorFromBody } from "./api";
import { saveResponse } from "./downloadResponse";
import type { Permission } from "./permissions";
import type { EmailDocumentType } from "./types";

// Eget e-postprogram (0265): gawd makes a document's mail ready as a file
// that opens as an unsent mail in the user's own program (Outlook, Apple
// Mail), and registers it as sent when the user answers that it is. The web
// can't import @navet/shared: MAIL_CLIENTS mirrors user-settings.ts, the
// header mail-drafts.ts (web-mail-draft.test.ts).
export const MAIL_CLIENTS = ["gawd", "own"] as const;
export type MailClient = (typeof MAIL_CLIENTS)[number];
export const MAIL_CLIENT_LABELS: Record<MailClient, string> = { gawd: "gawd", own: "Mitt e-postprogram" };
export function mailClientOf(value: unknown): MailClient {
  return value === "own" ? "own" : "gawd";
}

export const EMAIL_DRAFT_ID_HEADER = "x-email-draft-id";

// What the mail is about: the API's `document` and its id.
export interface MailDraftTarget {
  document: "inquiry" | "purchase_order" | "purchase_reminder" | "sales_order" | "invoice" | "payment_reminder" | "deviation";
  documentId: string;
}

// A draft nobody has answered for yet (GET /email-drafts?documentId=).
export interface EmailDraft {
  id: string;
  documentType: EmailDocumentType;
  recipient: string;
  cc: string[];
  subject: string;
  senderName: string | null;
  createdAt: string;
}

// Who may send, and answer for, the document's mails (the API's resendAccessRule).
export function draftRule(type: EmailDocumentType): Permission[] {
  if (type === "deviation") return ["kvalitet"];
  return type === "inquiry" || type.startsWith("purchase_order") ? ["inkop"] : ["forsaljning"];
}

export interface OpenedDraft {
  id: string;
  fileName: string;
}

// The dialog's two ways to send, as the user's own choice orders them: the
// first is the primary button, and what Enter does.
export type MailAction = "send" | "draft";
export function mailActions(client: MailClient, draftable: boolean): { action: MailAction; label: string; pendingLabel: string }[] {
  const send = { action: "send" as const, label: "Skicka", pendingLabel: "Skickar…" };
  if (!draftable) return [send];
  const draft = { action: "draft" as const, label: "Öppna i e-postprogram", pendingLabel: "Skapar mejlet…" };
  return client === "own" ? [draft, { ...send, label: "Skicka med gawd" }] : [send, draft];
}

// `mail` is the body the document's own send route takes. The file is saved
// by the browser; opening it is the user's next step.
export async function downloadMailDraft(target: MailDraftTarget, mail: object): Promise<OpenedDraft> {
  const res = await fetch(`${API_URL}/api/v1/email-drafts`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...target, mail }),
  });
  if (!res.ok) throw apiErrorFromBody(res.status, await res.json().catch(() => null), "Mejlet kunde inte skapas");
  const id = res.headers.get(EMAIL_DRAFT_ID_HEADER) ?? "";
  return { id, fileName: await saveResponse(res, "Utkast") };
}

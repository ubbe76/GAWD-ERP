// Orderbekräftelse on the kundorder card: has it been sent? Derived from the
// e-mail log at every read (nothing stored). Pure — no React, no formatting
// imports; the component passes the date and recipient formatters in.

export interface ConfirmationLogEntry {
  createdAt: string;
  recipient: string;
  cc: string[];
  status: "sent" | "failed" | string;
}

export interface ConfirmationHistory {
  // The newest successfully sent confirmation.
  sent: { at: string; recipient: string; cc: string[] } | null;
  // A failed attempt newer than `sent` (or any failed one when nothing was sent).
  failedAfter: { at: string } | null;
}

const time = (iso: string) => new Date(iso).getTime();

export function confirmationHistory(entries: readonly ConfirmationLogEntry[]): ConfirmationHistory {
  let sent: ConfirmationLogEntry | null = null;
  for (const e of entries) if (e.status === "sent" && (!sent || time(e.createdAt) > time(sent.createdAt))) sent = e;
  let failed: ConfirmationLogEntry | null = null;
  for (const e of entries) {
    if (e.status !== "failed") continue;
    if (sent && time(e.createdAt) <= time(sent.createdAt)) continue;
    if (!failed || time(e.createdAt) > time(failed.createdAt)) failed = e;
  }
  return {
    sent: sent ? { at: sent.createdAt, recipient: sent.recipient, cc: sent.cc ?? [] } : null,
    failedAfter: failed ? { at: failed.createdAt } : null,
  };
}

export interface ConfirmationLine {
  tone: "neutral" | "warning";
  text: string;
  // The "Skicka orderbekräftelse…" link is offered after the text.
  offerSend: boolean;
}

export const CONFIRMATION_LABEL = "Orderbekräftelse:";
export const CONFIRMATION_SEND_LABEL = "Skicka orderbekräftelse…";
export const CONFIRMATION_UNSAVED = "Spara ändringarna innan du skickar — e-posten skapas av det sparade dokumentet.";

// Whitelists (sales.md: every status set for a kundorder is one): the order
// statuses with a line at all, and those where a missing confirmation is
// worth pointing out. A new status shows nothing until it is added here.
const LINE_STATUSES: readonly string[] = ["confirmed", "in_production", "delivered", "invoiced"];
const NOT_SENT_STATUSES: readonly string[] = ["confirmed", "in_production"];

// What the line says, or null for no line (a quote, a cancelled order, or a
// delivered/invoiced order without a mailed confirmation). `history` null =
// the log could not be read: never claim "Inte skickad".
export function confirmationLine(
  history: ConfirmationHistory | null,
  orderStatus: string,
  format: { dateTime: (iso: string) => string; recipients: (recipient: string, cc: string[]) => string }
): ConfirmationLine | null {
  if (!history) return null;
  if (!LINE_STATUSES.includes(orderStatus)) return null;
  if (history.sent) {
    let text = `Skickad ${format.dateTime(history.sent.at)} till ${format.recipients(history.sent.recipient, history.sent.cc)}`;
    if (history.failedAfter) text += ` · ett senare försök misslyckades ${format.dateTime(history.failedAfter.at)}`;
    return { tone: "neutral", text, offerSend: false };
  }
  if (!NOT_SENT_STATUSES.includes(orderStatus)) return null;
  let text = "Inte skickad";
  if (history.failedAfter) text += ` · försöket ${format.dateTime(history.failedAfter.at)} misslyckades`;
  return { tone: "warning", text, offerSend: true };
}

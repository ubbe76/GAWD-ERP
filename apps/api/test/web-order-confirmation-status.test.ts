import { describe, expect, it } from "vitest";
import { confirmationHistory, confirmationLine } from "../../web/lib/orderConfirmationStatus.js";

const fmt = { dateTime: (iso: string) => iso.slice(0, 16).replace("T", " "), recipients: (r: string, cc: string[]) => (cc.length ? `${r} (kopia: ${cc.join(", ")})` : r) };
const e = (createdAt: string, status: string, recipient = "anna@kund.se", cc: string[] = [], documentRevision?: number | null) => ({
  createdAt,
  status,
  recipient,
  cc,
  ...(documentRevision === undefined ? {} : { documentRevision }),
});
// The order as the card knows it: revision 1, the customer has an e-mail.
const order = { revision: 1, hasRecipient: true };

describe("confirmationHistory", () => {
  it("is empty without entries", () => {
    expect(confirmationHistory([])).toEqual({ sent: null, failedAfter: null });
  });
  it("finds the newest sent", () => {
    const h = confirmationHistory([e("2026-12-14T09:00:00Z", "sent", "b@k.se"), e("2026-12-13T09:00:00Z", "sent")]);
    expect(h.sent?.recipient).toBe("b@k.se");
    expect(h.failedAfter).toBeNull();
  });
  it("reports a failure newer than the sent one", () => {
    const h = confirmationHistory([e("2026-12-14T09:00:00Z", "failed"), e("2026-12-13T09:00:00Z", "sent")]);
    expect(h.failedAfter?.at).toBe("2026-12-14T09:00:00Z");
  });
  it("ignores a failure older than the sent one", () => {
    const h = confirmationHistory([e("2026-12-14T09:00:00Z", "sent"), e("2026-12-13T09:00:00Z", "failed")]);
    expect(h.failedAfter).toBeNull();
  });
  it("reports only failed", () => {
    const h = confirmationHistory([e("2026-12-13T09:00:00Z", "failed"), e("2026-12-12T09:00:00Z", "failed")]);
    expect(h.sent).toBeNull();
    expect(h.failedAfter?.at).toBe("2026-12-13T09:00:00Z");
  });
});

describe("confirmationLine", () => {
  const none = confirmationHistory([]);
  const sent = confirmationHistory([e("2026-12-13T10:42:00Z", "sent", "anna@kund.se", ["b@k.se"])]);
  it("shows nothing when the log could not be read", () => {
    expect(confirmationLine(null, "confirmed", order, fmt)).toBeNull();
  });
  it("sent, with cc, in every live status", () => {
    for (const s of ["confirmed", "in_production", "delivered", "invoiced"]) {
      expect(confirmationLine(sent, s, order, fmt)).toEqual({
        tone: "neutral",
        text: "Skickad 2026-12-13 10:42 till anna@kund.se (kopia: b@k.se)",
        offerSend: false,
      });
    }
  });
  it("sent then a newer failure", () => {
    const h = confirmationHistory([e("2026-12-14T09:00:00Z", "failed"), e("2026-12-13T10:42:00Z", "sent")]);
    expect(confirmationLine(h, "confirmed", order, fmt)?.text).toBe(
      "Skickad 2026-12-13 10:42 till anna@kund.se · ett senare försök misslyckades 2026-12-14 09:00"
    );
  });
  it("not sent while confirmed or in production", () => {
    for (const s of ["confirmed", "in_production"]) {
      expect(confirmationLine(none, s, order, fmt)).toEqual({ tone: "warning", text: "Inte skickad", offerSend: true });
    }
  });
  it("not sent with a failed attempt", () => {
    const h = confirmationHistory([e("2026-12-13T10:42:00Z", "failed")]);
    expect(confirmationLine(h, "confirmed", order, fmt)?.text).toBe("Inte skickad · försöket 2026-12-13 10:42 misslyckades");
  });
  it("not sent shows nothing when delivered, invoiced, cancelled or a quote", () => {
    for (const s of ["delivered", "invoiced", "cancelled", "quote", "ordered", "lost"]) {
      expect(confirmationLine(none, s, order, fmt)).toBeNull();
    }
  });
  it("cancelled hides even a sent line", () => {
    expect(confirmationLine(sent, "cancelled", order, fmt)).toBeNull();
  });
  it("a status outside the whitelist shows nothing, even with a sent confirmation", () => {
    for (const s of ["quote", "ordered", "lost", "some_future_status"]) {
      expect(confirmationLine(sent, s, order, fmt)).toBeNull();
    }
  });
});

describe("confirmationHistory — the revision as mailed", () => {
  it("carries the newest sent row's revision; null for a row from before the column", () => {
    expect(confirmationHistory([e("2026-12-13T10:42:00Z", "sent", "anna@kund.se", [], 2)]).sent?.revision).toBe(2);
    expect(confirmationHistory([e("2026-12-13T10:42:00Z", "sent", "anna@kund.se", [], null)]).sent?.revision).toBeNull();
    expect(confirmationHistory([e("2026-12-13T10:42:00Z", "sent")]).sent?.revision).toBeNull();
  });
  it("only the newest sent counts, not an older one with another revision or a failed one", () => {
    const h = confirmationHistory([
      e("2026-12-15T09:00:00Z", "failed", "anna@kund.se", [], 3),
      e("2026-12-14T09:00:00Z", "sent", "anna@kund.se", [], 2),
      e("2026-12-13T09:00:00Z", "sent", "anna@kund.se", [], 1),
    ]);
    expect(h.sent?.revision).toBe(2);
  });
});

describe("confirmationLine — ordern ändrad sedan dess", () => {
  const sentRev = (revision: number | null) => confirmationHistory([e("2026-12-13T10:42:00Z", "sent", "anna@kund.se", [], revision)]);
  it("an older revision than the order's: says so, warning tone, offers the send", () => {
    for (const s of ["confirmed", "in_production", "delivered", "invoiced"]) {
      expect(confirmationLine(sentRev(1), s, { revision: 2, hasRecipient: true }, fmt)).toEqual({
        tone: "warning",
        text: "Skickad 2026-12-13 10:42 till anna@kund.se (Rev 1 — ordern ändrad sedan dess)",
        offerSend: true,
      });
    }
    expect(confirmationLine(sentRev(2), "confirmed", { revision: 5, hasRecipient: true }, fmt)?.text).toBe(
      "Skickad 2026-12-13 10:42 till anna@kund.se (Rev 2 — ordern ändrad sedan dess)"
    );
  });
  it("the same revision: as before", () => {
    expect(confirmationLine(sentRev(2), "confirmed", { revision: 2, hasRecipient: true }, fmt)).toEqual({
      tone: "neutral",
      text: "Skickad 2026-12-13 10:42 till anna@kund.se",
      offerSend: false,
    });
  });
  it("an unknown revision (a row from before the column): no claim", () => {
    expect(confirmationLine(sentRev(null), "confirmed", { revision: 7, hasRecipient: true }, fmt)).toEqual({
      tone: "neutral",
      text: "Skickad 2026-12-13 10:42 till anna@kund.se",
      offerSend: false,
    });
  });
  it("a newer sent confirmation of the current revision clears it", () => {
    const h = confirmationHistory([
      e("2026-12-14T08:00:00Z", "sent", "anna@kund.se", [], 2),
      e("2026-12-13T10:42:00Z", "sent", "anna@kund.se", [], 1),
    ]);
    expect(confirmationLine(h, "confirmed", { revision: 2, hasRecipient: true }, fmt)).toEqual({
      tone: "neutral",
      text: "Skickad 2026-12-14 08:00 till anna@kund.se",
      offerSend: false,
    });
  });
  it("changed, and a later attempt failed", () => {
    const h = confirmationHistory([
      e("2026-12-14T09:00:00Z", "failed", "anna@kund.se", [], 2),
      e("2026-12-13T10:42:00Z", "sent", "anna@kund.se", ["b@k.se"], 1),
    ]);
    expect(confirmationLine(h, "confirmed", { revision: 2, hasRecipient: true }, fmt)).toEqual({
      tone: "warning",
      text: "Skickad 2026-12-13 10:42 till anna@kund.se (kopia: b@k.se) (Rev 1 — ordern ändrad sedan dess) · ett senare försök misslyckades 2026-12-14 09:00",
      offerSend: true,
    });
  });
  it("cancelled hides it even when changed", () => {
    expect(confirmationLine(sentRev(1), "cancelled", { revision: 2, hasRecipient: true }, fmt)).toBeNull();
  });
  it("does not depend on the customer having an e-mail", () => {
    expect(confirmationLine(sentRev(1), "confirmed", { revision: 2, hasRecipient: false }, fmt)?.tone).toBe("warning");
    expect(confirmationLine(sentRev(1), "confirmed", { revision: 1, hasRecipient: false }, fmt)?.tone).toBe("neutral");
  });
});

describe("confirmationLine — no e-mail address to send to", () => {
  const noRecipient = { revision: 1, hasRecipient: false };
  it("not sent is neutral and says via e-post; the link is still offered", () => {
    for (const s of ["confirmed", "in_production"]) {
      expect(confirmationLine(confirmationHistory([]), s, noRecipient, fmt)).toEqual({
        tone: "neutral",
        text: "Inte skickad via e-post",
        offerSend: true,
      });
    }
  });
  it("with a failed attempt (an address typed in the dialog)", () => {
    const h = confirmationHistory([e("2026-12-13T10:42:00Z", "failed")]);
    expect(confirmationLine(h, "confirmed", noRecipient, fmt)).toEqual({
      tone: "neutral",
      text: "Inte skickad via e-post · försöket 2026-12-13 10:42 misslyckades",
      offerSend: true,
    });
  });
  it("still nothing when delivered, invoiced, cancelled or a quote", () => {
    for (const s of ["delivered", "invoiced", "cancelled", "quote"]) {
      expect(confirmationLine(confirmationHistory([]), s, noRecipient, fmt)).toBeNull();
    }
  });
  it("a sent one reads as with an address", () => {
    const h = confirmationHistory([e("2026-12-13T10:42:00Z", "sent", "skriven@kund.se", [], 1)]);
    expect(confirmationLine(h, "confirmed", noRecipient, fmt)).toEqual({
      tone: "neutral",
      text: "Skickad 2026-12-13 10:42 till skriven@kund.se",
      offerSend: false,
    });
  });
});

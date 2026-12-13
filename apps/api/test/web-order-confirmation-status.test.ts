import { describe, expect, it } from "vitest";
import { confirmationHistory, confirmationLine } from "../../web/lib/orderConfirmationStatus.js";

const fmt = { dateTime: (iso: string) => iso.slice(0, 16).replace("T", " "), recipients: (r: string, cc: string[]) => (cc.length ? `${r} (kopia: ${cc.join(", ")})` : r) };
const e = (createdAt: string, status: string, recipient = "anna@kund.se", cc: string[] = []) => ({ createdAt, status, recipient, cc });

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
    expect(confirmationLine(null, "confirmed", fmt)).toBeNull();
  });
  it("sent, with cc, in every live status", () => {
    for (const s of ["confirmed", "in_production", "delivered", "invoiced"]) {
      expect(confirmationLine(sent, s, fmt)).toEqual({
        tone: "neutral",
        text: "Skickad 2026-12-13 10:42 till anna@kund.se (kopia: b@k.se)",
        offerSend: false,
      });
    }
  });
  it("sent then a newer failure", () => {
    const h = confirmationHistory([e("2026-12-14T09:00:00Z", "failed"), e("2026-12-13T10:42:00Z", "sent")]);
    expect(confirmationLine(h, "confirmed", fmt)?.text).toBe(
      "Skickad 2026-12-13 10:42 till anna@kund.se · ett senare försök misslyckades 2026-12-14 09:00"
    );
  });
  it("not sent while confirmed or in production", () => {
    for (const s of ["confirmed", "in_production"]) {
      expect(confirmationLine(none, s, fmt)).toEqual({ tone: "warning", text: "Inte skickad", offerSend: true });
    }
  });
  it("not sent with a failed attempt", () => {
    const h = confirmationHistory([e("2026-12-13T10:42:00Z", "failed")]);
    expect(confirmationLine(h, "confirmed", fmt)?.text).toBe("Inte skickad · försöket 2026-12-13 10:42 misslyckades");
  });
  it("not sent shows nothing when delivered, invoiced, cancelled or a quote", () => {
    for (const s of ["delivered", "invoiced", "cancelled", "quote", "ordered", "lost"]) {
      expect(confirmationLine(none, s, fmt)).toBeNull();
    }
  });
  it("cancelled hides even a sent line", () => {
    expect(confirmationLine(sent, "cancelled", fmt)).toBeNull();
  });
  it("a status outside the whitelist shows nothing, even with a sent confirmation", () => {
    for (const s of ["quote", "ordered", "lost", "some_future_status"]) {
      expect(confirmationLine(sent, s, fmt)).toBeNull();
    }
  });
});

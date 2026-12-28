import { describe, expect, it } from "vitest";
import { createEmailDraftSchema, EMAIL_DRAFT_ID_HEADER, MAIL_CLIENTS } from "@navet/shared";
// The web mirror (the web can't import @navet/shared).
import * as web from "../../web/lib/mailDraft.js";
import { resendAccessRule } from "../src/modules/mail/service/resend-access.js";

describe("Eget e-postprogram in the web", () => {
  it("mirrors the choices, the header and the documents", () => {
    expect([...web.MAIL_CLIENTS]).toEqual([...MAIL_CLIENTS]);
    expect(web.EMAIL_DRAFT_ID_HEADER).toBe(EMAIL_DRAFT_ID_HEADER);
    const documents: Record<web.MailDraftTarget["document"], true> = {
      inquiry: true,
      purchase_order: true,
      purchase_reminder: true,
      sales_order: true,
      invoice: true,
      payment_reminder: true,
      deviation: true,
    };
    expect(Object.keys(documents).sort()).toEqual(createEmailDraftSchema.options.map((o) => o.shape.document.value).sort());
  });

  it("shows the question to those who may answer it", () => {
    for (const type of [
      "inquiry",
      "purchase_order",
      "purchase_order_confirmation_reminder",
      "purchase_order_delivery_reminder",
      "quote",
      "order_confirmation",
      "invoice",
      "payment_reminder",
      "deviation",
    ] as const) {
      expect(web.draftRule(type), type).toEqual(resendAccessRule(type));
    }
  });

  it("puts the user's choice first — the button Enter presses", () => {
    const labels = (client: web.MailClient, draftable = true) => web.mailActions(client, draftable).map((a) => a.label);
    expect(labels("gawd")).toEqual(["Skicka", "Öppna i e-postprogram"]);
    expect(labels("own")).toEqual(["Öppna i e-postprogram", "Skicka med gawd"]);
    // A mail only gawd can send has one button, whatever the choice.
    expect(labels("own", false)).toEqual(["Skicka"]);
  });

  it("reads an unknown or missing choice as gawd", () => {
    expect([undefined, null, "outlook", "gawd", "own"].map(web.mailClientOf)).toEqual(["gawd", "gawd", "gawd", "gawd", "own"]);
  });
});

import { describe, expect, it } from "vitest";
import {
  LEASING_END_OUTCOME_LABELS,
  LEASING_NOTICE_MONTHS_MAX,
  LEASING_OBJECT_TYPE_LABELS,
  LEASING_PAYMENT_INTERVAL_LABELS,
  LEASING_STATUS_LABELS,
  LEASING_TERM_MONTHS_MAX,
} from "@navet/shared";
import * as web from "../../web/lib/leasing.js";

// The web cannot import @navet/shared, so apps/web/lib/leasing.ts mirrors the
// labels and limits the forms and lists show. They must stay identical.
describe("leasing web mirror", () => {
  it("has the same labels as shared", () => {
    expect(web.LEASING_OBJECT_TYPE_LABELS).toEqual(LEASING_OBJECT_TYPE_LABELS);
    expect(web.LEASING_PAYMENT_INTERVAL_LABELS).toEqual(LEASING_PAYMENT_INTERVAL_LABELS);
    expect(web.LEASING_END_OUTCOME_LABELS).toEqual(LEASING_END_OUTCOME_LABELS);
    expect(web.LEASING_STATUS_LABELS).toEqual(LEASING_STATUS_LABELS);
  });

  it("has the same limits as shared", () => {
    expect(web.LEASING_TERM_MONTHS_MAX).toBe(LEASING_TERM_MONTHS_MAX);
    expect(web.LEASING_NOTICE_MONTHS_MAX).toBe(LEASING_NOTICE_MONTHS_MAX);
  });

  it("maps the list's address to the API's status, unknown values to Ej avslutade", () => {
    expect(web.leasingListStatus(undefined)).toBe("open");
    expect(web.leasingListStatus(null)).toBe("open");
    expect(web.leasingListStatus("")).toBe("open");
    expect(web.leasingListStatus("foo")).toBe("open");
    expect(web.leasingListStatus("attention")).toBe("attention");
    expect(web.leasingListStatus("ended")).toBe("ended");
    expect(web.leasingListStatus(["ended", "open"])).toBe("ended");
    expect(web.leasingListStatus("all")).toBe("");
  });
});

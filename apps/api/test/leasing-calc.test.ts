import { describe, expect, it } from "vitest";
import { createLeasingContractSchema, updateLeasingContractSchema } from "@navet/shared";
import {
  endDateOf,
  leasingAlert,
  leasingAmounts,
  leasingRecurringWarnings,
  leasingStatus,
  noticeDateOf,
  paymentPlan,
  perMonthOf,
  type LeasingTerms,
} from "../src/modules/economy/service/leasing-calc.js";

// Leasingavtal — the pure rules: the payment plan with Postgres' end-of-month
// clamping, what is left on the due day itself, an ended contract, the one
// status definition, the alert's row and the bokföringskopplingens warnings.

const terms = (over: Partial<LeasingTerms> = {}): LeasingTerms => ({
  startDate: "2027-01-01",
  termMonths: 36,
  paymentInterval: "month",
  paymentAmount: 4500,
  firstPaymentAmount: null,
  endedOn: null,
  ...over,
});

describe("dates", () => {
  it("ends the day before the term's anniversary", () => {
    expect(endDateOf("2027-01-01", 36)).toBe("2029-12-31");
    expect(endDateOf("2027-03-15", 12)).toBe("2028-03-14");
  });

  it("clamps to the month's last day as Postgres' date + interval does", () => {
    // 31 Jan + 1 month = 28 Feb (29 in a leap year), minus one day.
    expect(endDateOf("2027-01-31", 1)).toBe("2027-02-27");
    expect(endDateOf("2028-01-31", 1)).toBe("2028-02-28");
    expect(endDateOf("2027-08-31", 6)).toBe("2028-02-28");
    expect(endDateOf("2028-02-29", 12)).toBe("2029-02-27");
  });

  it("gives the last day to give notice, or null without a notice period", () => {
    expect(noticeDateOf("2027-01-01", 36, 3)).toBe("2029-09-30");
    expect(noticeDateOf("2027-01-31", 12, 11)).toBe("2027-02-27");
    expect(noticeDateOf("2027-01-01", 36, null)).toBeNull();
  });
});

describe("paymentPlan", () => {
  it("has one payment per month, in advance, from the start date", () => {
    const plan = paymentPlan(terms({ termMonths: 3 }));
    expect(plan).toEqual([
      { date: "2027-01-01", amount: 4500 },
      { date: "2027-02-01", amount: 4500 },
      { date: "2027-03-01", amount: 4500 },
    ]);
  });

  it("counts every payment from the start date, so the 31st comes back after February", () => {
    const plan = paymentPlan(terms({ startDate: "2027-01-31", termMonths: 4 }));
    expect(plan.map((p) => p.date)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("pays per quarter and per year", () => {
    expect(paymentPlan(terms({ termMonths: 12, paymentInterval: "quarter" })).map((p) => p.date)).toEqual([
      "2027-01-01",
      "2027-04-01",
      "2027-07-01",
      "2027-10-01",
    ]);
    expect(paymentPlan(terms({ startDate: "2028-02-29", termMonths: 36, paymentInterval: "year" })).map((p) => p.date)).toEqual([
      "2028-02-29",
      "2029-02-28",
      "2030-02-28",
    ]);
  });

  it("uses the raised first payment for the first payment only", () => {
    const plan = paymentPlan(terms({ termMonths: 3, firstPaymentAmount: 30000 }));
    expect(plan.map((p) => p.amount)).toEqual([30000, 4500, 4500]);
    // 0 is a first payment of nothing, not "the same as the others".
    expect(paymentPlan(terms({ termMonths: 2, firstPaymentAmount: 0 })).map((p) => p.amount)).toEqual([0, 4500]);
  });
});

describe("leasingAmounts", () => {
  it("counts a payment due today as paid", () => {
    const amounts = leasingAmounts(terms({ termMonths: 3 }), "2027-02-01");
    expect(amounts.remainingPayments).toBe(1);
    expect(amounts.remainingAmount).toBe(4500);
    expect(amounts.paidAmount).toBe(9000);
    expect(amounts.totalCost).toBe(13500);
    expect(amounts.payments.map((p) => p.due)).toEqual([false, false, true]);
    // The day before, the February payment is still to come.
    expect(leasingAmounts(terms({ termMonths: 3 }), "2027-01-31").remainingPayments).toBe(2);
  });

  it("has everything left before the start and nothing after the last payment", () => {
    expect(leasingAmounts(terms({ termMonths: 3 }), "2026-12-31")).toMatchObject({ remainingPayments: 3, remainingAmount: 13500, paidAmount: 0 });
    expect(leasingAmounts(terms({ termMonths: 3 }), "2027-03-01")).toMatchObject({ remainingPayments: 0, remainingAmount: 0, paidAmount: 13500 });
  });

  it("includes the raised first payment in total and paid", () => {
    const amounts = leasingAmounts(terms({ termMonths: 12, paymentInterval: "quarter", paymentAmount: 12000, firstPaymentAmount: 40000 }), "2027-05-10");
    expect(amounts.totalCost).toBe(76000);
    expect(amounts.paidAmount).toBe(52000);
    expect(amounts.remainingAmount).toBe(24000);
    expect(amounts.remainingPayments).toBe(2);
    expect(amounts.perMonth).toBe(4000);
  });

  it("leaves nothing to pay on an ended contract and marks the payments after the end as cancelled", () => {
    const amounts = leasingAmounts(terms({ termMonths: 4, endedOn: "2027-02-15" }), "2027-02-20");
    expect(amounts.remainingAmount).toBe(0);
    expect(amounts.remainingPayments).toBe(0);
    expect(amounts.totalCost).toBe(18000);
    expect(amounts.paidAmount).toBe(9000);
    expect(amounts.payments).toEqual([
      { date: "2027-01-01", amount: 4500, due: false, cancelled: false },
      { date: "2027-02-01", amount: 4500, due: false, cancelled: false },
      { date: "2027-03-01", amount: 4500, due: false, cancelled: true },
      { date: "2027-04-01", amount: 4500, due: false, cancelled: true },
    ]);
  });

  it("rounds per month to öre", () => {
    expect(perMonthOf({ paymentAmount: 10000, paymentInterval: "quarter" })).toBe(3333.33);
    expect(perMonthOf({ paymentAmount: 10000, paymentInterval: "year" })).toBe(833.33);
    expect(perMonthOf({ paymentAmount: 4500, paymentInterval: "month" })).toBe(4500);
  });
});

describe("leasingStatus and leasingAlert", () => {
  const today = "2027-06-01";
  const horizon = "2027-07-01";
  const dates = (endDate: string, noticeDate: string | null = null, endedOn: string | null = null) => ({ endDate, noticeDate, endedOn });

  it("is ended whenever Avslutat is set, whatever the dates", () => {
    expect(leasingStatus(dates("2027-01-31", null, "2027-01-31"), today, horizon)).toBe("ended");
    expect(leasingAlert(dates("2027-01-31", null, "2027-01-31"), today, horizon)).toBeNull();
  });

  it("is expired once the end date has passed", () => {
    expect(leasingStatus(dates("2027-05-31"), today, horizon)).toBe("expired");
    expect(leasingAlert(dates("2027-05-31"), today, horizon)).toEqual({
      reason: "expired",
      date: "2027-05-31",
      severity: "red",
      text: "Löpte ut 2027-05-31 — avsluta eller förläng avtalet",
    });
  });

  it("is expiring when the end date is today or inside the window", () => {
    expect(leasingStatus(dates("2027-06-01"), today, horizon)).toBe("expiring");
    expect(leasingStatus(dates("2027-07-01"), today, horizon)).toBe("expiring");
    expect(leasingStatus(dates("2027-07-02"), today, horizon)).toBe("active");
    expect(leasingAlert(dates("2027-06-20"), today, horizon)).toEqual({ reason: "expiring", date: "2027-06-20", severity: "yellow", text: "Löper ut 2027-06-20" });
    expect(leasingAlert(dates("2027-07-02"), today, horizon)).toBeNull();
  });

  it("is expiring when the last day to give notice is ahead and inside the window", () => {
    const contract = dates("2027-12-31", "2027-06-30");
    expect(leasingStatus(contract, today, horizon)).toBe("expiring");
    expect(leasingAlert(contract, today, horizon)).toEqual({
      reason: "notice",
      date: "2027-06-30",
      severity: "yellow",
      text: "Sista dag att säga upp 2027-06-30",
    });
    // Today is still a day to give notice on.
    expect(leasingAlert(dates("2027-12-31", today), today, horizon)?.reason).toBe("notice");
    // Outside the window.
    expect(leasingStatus(dates("2027-12-31", "2027-07-02"), today, horizon)).toBe("active");
  });

  it("gives a passed notice day no row of its own", () => {
    // Passed notice day, end date far ahead: nothing to do yet.
    expect(leasingStatus(dates("2027-12-31", "2027-05-31"), today, horizon)).toBe("active");
    expect(leasingAlert(dates("2027-12-31", "2027-05-31"), today, horizon)).toBeNull();
    // Passed notice day, end date inside the window: the end date's row.
    expect(leasingAlert(dates("2027-06-15", "2027-03-15"), today, horizon)?.reason).toBe("expiring");
  });

  it("gives a row exactly when the status is expiring or expired", () => {
    const days = ["2027-05-01", "2027-05-31", "2027-06-01", "2027-06-15", "2027-07-01", "2027-07-02", "2028-01-01"];
    for (const endDate of days) {
      for (const noticeDate of [null, ...days]) {
        if (noticeDate !== null && noticeDate > endDate) continue;
        for (const endedOn of [null, "2027-05-15"]) {
          const contract = dates(endDate, noticeDate, endedOn);
          const status = leasingStatus(contract, today, horizon);
          expect(leasingAlert(contract, today, horizon) !== null, JSON.stringify(contract)).toBe(status === "expiring" || status === "expired");
        }
      }
    }
  });

  it("with a window of 0 days only today counts as ahead", () => {
    expect(leasingStatus(dates("2027-06-01"), today, today)).toBe("expiring");
    expect(leasingStatus(dates("2027-06-02"), today, today)).toBe("active");
  });
});

describe("leasingRecurringWarnings", () => {
  const contract = { startDate: "2027-01-15", endDate: "2027-12-14", endedOn: null as string | null };

  it("is silent when the post covers the contract's months", () => {
    expect(leasingRecurringWarnings(contract, { startMonth: "2027-01", endMonth: "2027-12", active: true })).toEqual([]);
    expect(leasingRecurringWarnings(contract, { startMonth: "2026-12", endMonth: "2027-11", active: false })).toEqual([]);
  });

  it("warns when the post has no end month or one after the contract's", () => {
    const text = "Det återkommande verifikatet fortsätter efter avtalets slut (2027-12). Sätt en slutmånad på det.";
    expect(leasingRecurringWarnings(contract, { startMonth: "2027-01", endMonth: null, active: true })).toEqual([
      { code: "recurring-continues-after-end", message: text },
    ]);
    expect(leasingRecurringWarnings(contract, { startMonth: "2027-01", endMonth: "2028-01", active: true })).toEqual([
      { code: "recurring-continues-after-end", message: text },
    ]);
  });

  it("warns when the post starts after the contract", () => {
    expect(leasingRecurringWarnings(contract, { startMonth: "2027-03", endMonth: "2027-12", active: true })).toEqual([
      { code: "recurring-starts-after-start", message: "Det återkommande verifikatet börjar först 2027-03, avtalet 2027-01." },
    ]);
  });

  it("warns about an ended contract whose post is active with months left, and only then", () => {
    const ended = { ...contract, endedOn: "2027-06-10" };
    expect(leasingRecurringWarnings(ended, { startMonth: "2027-01", endMonth: null, active: true })).toEqual([
      { code: "recurring-active-after-ended", message: "Avtalet är avslutat men det återkommande verifikatet skapar fortfarande verifikat." },
    ]);
    expect(leasingRecurringWarnings(ended, { startMonth: "2027-01", endMonth: "2027-12", active: true }).map((w) => w.code)).toEqual([
      "recurring-active-after-ended",
    ]);
    // Paused, or its last month is the month the contract ended.
    expect(leasingRecurringWarnings(ended, { startMonth: "2027-01", endMonth: null, active: false })).toEqual([]);
    expect(leasingRecurringWarnings(ended, { startMonth: "2027-01", endMonth: "2027-06", active: true })).toEqual([]);
  });
});

describe("the shared schemas", () => {
  const base = { objectName: "Kantpress", startDate: "2027-01-01", termMonths: 36, paymentAmount: 4500 };

  it("fills in the defaults", () => {
    expect(createLeasingContractSchema.parse(base)).toMatchObject({ objectType: "other", paymentInterval: "month", residualValue: 0 });
  });

  it("requires the term to be a multiple of the payment interval", () => {
    const quarter = createLeasingContractSchema.safeParse({ ...base, termMonths: 35, paymentInterval: "quarter" });
    expect(quarter.success).toBe(false);
    expect(quarter.error!.issues[0]!.path).toEqual(["termMonths"]);
    expect(createLeasingContractSchema.safeParse({ ...base, termMonths: 30, paymentInterval: "year" }).success).toBe(false);
    expect(createLeasingContractSchema.safeParse({ ...base, termMonths: 36, paymentInterval: "year" }).success).toBe(true);
  });

  it("requires the notice period to be shorter than the term", () => {
    const equal = createLeasingContractSchema.safeParse({ ...base, termMonths: 12, noticeMonths: 12 });
    expect(equal.success).toBe(false);
    expect(equal.error!.issues[0]!.path).toEqual(["noticeMonths"]);
    expect(createLeasingContractSchema.safeParse({ ...base, termMonths: 12, noticeMonths: 11 }).success).toBe(true);
    expect(createLeasingContractSchema.safeParse({ ...base, noticeMonths: 37 }).success).toBe(false);
  });

  it("refuses a blank number, a negative amount, a term past 360 months and an amount past the column", () => {
    expect(createLeasingContractSchema.safeParse({ ...base, paymentAmount: "" }).success).toBe(false);
    expect(createLeasingContractSchema.safeParse({ ...base, paymentAmount: null }).success).toBe(false);
    expect(createLeasingContractSchema.safeParse({ ...base, paymentAmount: -1 }).success).toBe(false);
    expect(createLeasingContractSchema.safeParse({ ...base, termMonths: 361 }).success).toBe(false);
    expect(createLeasingContractSchema.safeParse({ ...base, termMonths: 0 }).success).toBe(false);
    expect(createLeasingContractSchema.safeParse({ ...base, residualValue: 1e12 }).success).toBe(false);
    expect(createLeasingContractSchema.safeParse({ ...base, startDate: "2027-13-01" }).success).toBe(false);
  });

  it("lets a PATCH clear the optional fields and refuses an empty one", () => {
    expect(updateLeasingContractSchema.parse({ firstPaymentAmount: null, noticeMonths: null, supplierId: null, note: "" })).toEqual({
      firstPaymentAmount: null,
      noticeMonths: null,
      supplierId: null,
      note: null,
    });
    expect(updateLeasingContractSchema.safeParse({}).success).toBe(false);
    expect(updateLeasingContractSchema.safeParse({ firstPaymentAmount: "" }).success).toBe(false);
  });
});

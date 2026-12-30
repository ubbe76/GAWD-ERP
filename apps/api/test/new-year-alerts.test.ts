import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db, fiscalYears, holidays, weekSchedules } from "@navet/db";
import { nextFiscalYearDefaults } from "../../web/lib/fiscalYear.js";
import { createAlertsRepository } from "../src/modules/alerts/repository/alerts.repository.js";
import { createAlertsService } from "../src/modules/alerts/service/alerts.service.js";
import { fiscalYearGap, yearsWithoutHolidays } from "../src/modules/alerts/service/new-year.js";

// Årsskiftet: Räkenskapsår som saknas, Helgdagar som saknas and what
// + Nytt räkenskapsår is prefilled with.

const span = (startDate: string, endDate: string, label = startDate.slice(0, 4)) => ({ label, startDate, endDate });
const Y2026 = span("2026-01-01", "2026-12-31");
const Y2027 = span("2027-01-01", "2027-12-31");
const Y2028 = span("2028-01-01", "2028-12-31");

describe("fiscalYearGap", () => {
  it("begins 30 days before the last covered day and turns red on the first day outside", () => {
    expect(fiscalYearGap([Y2026], "2026-11-30")).toBeNull();
    expect(fiscalYearGap([Y2026], "2026-12-01")).toEqual({ severity: "yellow", from: "2027-01-01", previous: Y2026 });
    expect(fiscalYearGap([Y2026], "2026-12-31")).toMatchObject({ severity: "yellow" });
    expect(fiscalYearGap([Y2026], "2027-01-01")).toMatchObject({ severity: "red", from: "2027-01-01" });
  });

  it("is silent once the next year is there, whatever order the years come in", () => {
    expect(fiscalYearGap([Y2027, Y2026], "2026-12-31")).toBeNull();
    expect(fiscalYearGap([Y2027, Y2026], "2027-12-15")).toMatchObject({ severity: "yellow", from: "2028-01-01" });
  });

  it("sees a skipped year, and a brutet räkenskapsår by its own end", () => {
    expect(fiscalYearGap([Y2026, Y2028], "2026-12-15")).toMatchObject({ severity: "yellow", from: "2027-01-01" });
    expect(fiscalYearGap([Y2026, Y2028], "2027-06-01")).toMatchObject({ severity: "red", previous: Y2026 });
    const broken = span("2026-05-01", "2027-04-30", "2026/2027");
    expect(fiscalYearGap([broken], "2026-12-31")).toBeNull();
    expect(fiscalYearGap([broken], "2027-04-10")).toMatchObject({ severity: "yellow", from: "2027-05-01" });
  });

  it("says nothing without years or before the first one begins", () => {
    expect(fiscalYearGap([], "2026-12-31")).toBeNull();
    expect(fiscalYearGap([Y2027], "2026-12-31")).toBeNull();
  });
});

describe("yearsWithoutHolidays", () => {
  it("asks for this year always and the next from 30 days before New Year", () => {
    expect(yearsWithoutHolidays(new Set([2026]), "2026-12-01")).toEqual([]);
    expect(yearsWithoutHolidays(new Set([2026]), "2026-12-02")).toEqual([2027]);
    expect(yearsWithoutHolidays(new Set([2026, 2027]), "2026-12-31")).toEqual([]);
    expect(yearsWithoutHolidays(new Set([2026]), "2027-01-01")).toEqual([2027]);
    expect(yearsWithoutHolidays(new Set(), "2026-12-31")).toEqual([2026, 2027]);
  });
});

describe("nextFiscalYearDefaults", () => {
  const open = (y: ReturnType<typeof span>) => ({ ...y, status: "open" as const });
  const closed = (y: ReturnType<typeof span>) => ({ ...y, status: "closed" as const });

  it("is the year after the last one, on both sides of New Year", () => {
    const expected = { label: "2027", start: "2027-01-01", end: "2027-12-31" };
    expect(nextFiscalYearDefaults([open(Y2026)], "2026-12-30")).toEqual(expected);
    expect(nextFiscalYearDefaults([open(Y2026)], "2027-01-04")).toEqual(expected);
    expect(nextFiscalYearDefaults([open(Y2027), open(Y2026)], "2027-01-04")).toMatchObject({ label: "2028" });
  });

  it("fills a skipped year first, but never one before a closed year", () => {
    expect(nextFiscalYearDefaults([open(Y2028), open(Y2026)], "2027-01-04")).toMatchObject({ label: "2027", end: "2027-12-31" });
    expect(nextFiscalYearDefaults([closed(Y2028), closed(Y2026)], "2029-01-04")).toMatchObject({ label: "2029" });
  });

  it("follows a brutet räkenskapsår and stops at the year that follows", () => {
    const broken = open(span("2025-05-01", "2026-04-30"));
    expect(nextFiscalYearDefaults([broken], "2026-04-01")).toEqual({ label: "2026/2027", start: "2026-05-01", end: "2027-04-30" });
    expect(nextFiscalYearDefaults([broken, open(Y2027)], "2026-04-01")).toEqual({ label: "2026", start: "2026-05-01", end: "2026-12-31" });
  });

  it("is today's calendar year when nothing is registered", () => {
    expect(nextFiscalYearDefaults([], "2026-12-30")).toEqual({ label: "2026", start: "2026-01-01", end: "2026-12-31" });
  });
});

describe("the alerts against the database", () => {
  const TRUNCATE = sql`TRUNCATE accounting_periods, fiscal_years, holidays, week_schedules CASCADE`;
  beforeEach(async () => {
    await db.execute(TRUNCATE);
  });
  afterAll(async () => {
    await db.execute(TRUNCATE);
  });

  const days = async () => 30;
  const groups = async (today: string) => {
    const service = createAlertsService({
      repo: createAlertsRepository(db),
      planning: { requirementProposals: async () => [], orderPlanSummaries: async () => new Map(), deliveryRiskOrders: async () => [] },
      settings: { supplierInvoiceDays: days, quoteFollowupDays: days, batchExpiryDays: days, leasingDays: days, calibrationDays: days },
      today: () => today,
    });
    const { groups } = await service.computeAlerts(["fiscal_year_missing", "holidays_missing"]);
    return groups.map((g) => ({ error: g.error, severity: g.severity, items: g.items.map((i) => [i.primary, i.secondary, i.href]) }));
  };

  it("lists nothing in an installation with neither räkenskapsår nor veckoscheman", async () => {
    expect((await groups("2026-12-30")).map((g) => [g.error, g.items])).toEqual([
      [false, []],
      [false, []],
    ]);
  });

  it("tells of both before New Year, in red for the räkenskapsår after it, and is gone once they are in place", async () => {
    await db.insert(fiscalYears).values(Y2026);
    await db.insert(weekSchedules).values({ code: "DAG", name: "Dagtid" });
    await db.insert(holidays).values({ date: "2026-12-25", name: "Juldagen" });

    const [year, holiday] = await groups("2026-12-30");
    expect(year).toEqual({
      error: false,
      severity: "yellow",
      items: [
        [
          "Räkenskapsår från 2027-01-01 saknas",
          "2026 tar slut 2026-12-31 (om 1 dag) · utan ett nytt går det inte att bokföra eller utfärda fakturor",
          "/ekonomi/rakenskapsar",
        ],
      ],
    });
    expect(holiday!.items).toEqual([
      [
        "Helgdagarna för 2027 är inte ifyllda",
        "Röda dagar räknas som vanliga arbetsdagar i scheman, planering och löneunderlag",
        "/tillverkning/scheman?flik=helgdagar&ar=2027",
      ],
    ]);

    const [after] = await groups("2027-01-04");
    expect([after!.severity, after!.items[0]![0]]).toEqual(["red", "Inget räkenskapsår täcker dagens datum"]);

    await db.insert(fiscalYears).values(Y2027);
    await db.insert(holidays).values({ date: "2027-01-01", name: "Nyårsdagen" });
    expect((await groups("2027-01-04")).map((g) => g.items)).toEqual([[], []]);
  });
});

import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db, leasingContracts, suppliers, systemSettings } from "@navet/db";
import {
  createLeasingContractSchema,
  LEASING_STATUSES,
  LEASING_STATUS_FILTERS,
  listLeasingContractsQuerySchema,
  updateLeasingContractSchema,
  type LeasingStatus,
} from "@navet/shared";
import { createAlertsRepository } from "../src/modules/alerts/repository/alerts.repository.js";
import { createAlertsService } from "../src/modules/alerts/service/alerts.service.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createEconomyRepository } from "../src/modules/economy/repository/economy.repository.js";
import { createRecurringVerificationRepository } from "../src/modules/economy/repository/recurring-verification.repository.js";
import { createVerificationTemplateRepository } from "../src/modules/economy/repository/verification-template.repository.js";
import { createEconomyService } from "../src/modules/economy/service/economy.service.js";
import { endDateOf, noticeDateOf } from "../src/modules/economy/service/leasing-calc.js";
import {
  createLeasingContractService,
  InvalidLeasingContractError,
  InvalidLeasingEndDateError,
  LeasingContractAlreadyEndedError,
  LeasingContractNotEndedError,
  LeasingContractNotFoundError,
  LeasingRecurringAlreadyLinkedError,
  LeasingRecurringNotFoundError,
  LeasingSupplierNotFoundError,
} from "../src/modules/economy/service/leasing-contract.service.js";
import { createRecurringVerificationService } from "../src/modules/economy/service/recurring-verification.service.js";
import { createVerificationTemplateService } from "../src/modules/economy/service/verification-template.service.js";
import { ALERT_LEASING_DAYS_KEY, decodeAlertLeasingDays } from "../src/modules/system/service/alert-settings.js";
import type { AuditEntry } from "../src/modules/system/repository/audit.repository.js";
import { isCheckViolation, isUniqueViolation } from "../src/modules/system/service/db-errors.js";
import { parsed } from "./helpers/parsed.js";

// Leasingavtal against Postgres with a pinned "today": the generated dates
// against the pure date arithmetic, the LE series, the merged-row rules of a
// PATCH, Avsluta/Öppna igen, the status filter against the pure status, the
// alert's rows = the list filtered on `attention`, the summary, and the
// link to an återkommande verifikat (one post per contract, ON DELETE SET
// NULL, the runs with their amounts, the warnings). All data made up.

const YEAR = 2031;
let today = `${YEAR}-06-01`;
const auditEntries: AuditEntry[] = [];
const audit = { log: async (entry: AuditEntry) => void auditEntries.push(entry) };
const service = createLeasingContractService({ db, audit, today: () => today });

const economyRepo = createEconomyRepository(db);
const economy = createEconomyService(economyRepo, { log: async () => {} });
const templateRepo = createVerificationTemplateRepository(db);
const templates = createVerificationTemplateService({ repo: templateRepo, economy: economyRepo, audit: { log: async () => {} } });
const recurring = createRecurringVerificationService({
  repo: createRecurringVerificationRepository(db),
  templates: templateRepo,
  economy: economyRepo,
  economyService: economy,
  audit: { log: async () => {} },
  today: () => today,
  log: () => {},
});

// The alert reads its window as the app wires it: the stored setting.
async function leasingDays(): Promise<number> {
  const [row] = await db.select().from(systemSettings).where(eq(systemSettings.key, ALERT_LEASING_DAYS_KEY));
  return decodeAlertLeasingDays(row?.value);
}
const alerts = createAlertsService({
  repo: createAlertsRepository(db),
  planning: { requirementProposals: async () => [], orderPlanSummaries: async () => new Map(), deliveryRiskOrders: async () => [] },
  settings: { supplierInvoiceDays: async () => 7, quoteFollowupDays: async () => 7, batchExpiryDays: async () => 30, leasingDays, calibrationDays: async () => 30 },
  today: () => today,
  log: () => {},
});

const TRUNCATE = sql`TRUNCATE leasing_contracts, suppliers, recurring_verification_runs, recurring_verifications, verification_template_rows, verification_templates, verification_rows, verifications, verification_counters, verification_series, accounting_periods, fiscal_years, accounts, audit_log, users CASCADE`;
const RESET = async () => {
  await db.execute(TRUNCATE);
  await db.execute(sql`UPDATE number_series SET next_number = 1 WHERE key = 'leasing_contract'`);
  await db.delete(systemSettings).where(eq(systemSettings.key, ALERT_LEASING_DAYS_KEY));
};

let userId: string;

beforeEach(async () => {
  today = `${YEAR}-06-01`;
  auditEntries.length = 0;
  await RESET();
  const user = await createAuthRepository(db).create({ email: `leasing-${crypto.randomUUID()}@example.com`, passwordHash: "x", name: "Ekonom", role: "admin" });
  userId = user.id;
});
afterAll(RESET);

type CreateBody = import("zod").z.input<typeof createLeasingContractSchema>;
const input = (over: Partial<CreateBody> = {}) =>
  parsed(createLeasingContractSchema, { objectName: "Kantpress", startDate: `${YEAR}-01-01`, termMonths: 36, paymentAmount: 4500, ...over });

async function supplier(name = "Exempel Finans AB") {
  const [row] = await db.insert(suppliers).values({ supplierNumber: `L${crypto.randomUUID().slice(0, 8)}`, name }).returning();
  return row!;
}

async function recurringPost(over: { startMonth?: string; endMonth?: string | null; name?: string } = {}) {
  await economy.createFiscalYear({ label: String(YEAR), startDate: `${YEAR}-01-01`, endDate: `${YEAR}-12-31` }).catch(() => undefined);
  const series = (await economyRepo.listSeries()).find((s) => s.code === "A") ?? (await economy.createSeries({ code: "A", name: "Manuella verifikat" }));
  for (const [number, name] of [
    ["1930", "Företagskonto"],
    ["5220", "Leasing av maskiner"],
  ] as const) {
    if (!(await economyRepo.findAccountByNumber(number))) await economy.createAccount({ number, name });
  }
  const template = await templates.create(
    {
      name: over.name ?? "Leasing kantpress",
      seriesId: series.id,
      description: "Leasingavgift",
      rows: [
        { accountNumber: "5220", debit: 4500 },
        { accountNumber: "1930", credit: 4500 },
      ],
    },
    userId
  );
  return recurring.create(
    { templateId: template.id, dayOfMonth: 1, startMonth: over.startMonth ?? `${YEAR}-01`, endMonth: over.endMonth === undefined ? null : over.endMonth, mode: "draft" },
    userId
  );
}

describe("the generated dates", () => {
  it("are the pure date arithmetic for every start day, term and notice period", async () => {
    const starts = ["2027-01-01", "2027-01-29", "2027-01-30", "2027-01-31", "2028-01-31", "2028-02-29", "2027-03-31", "2027-05-31", "2027-08-31", "2027-10-31", "2027-12-31", "2027-06-15"];
    const terms = [1, 2, 3, 11, 12, 13, 24, 36, 49, 360];
    const values = starts.flatMap((startDate, i) =>
      terms.map((termMonths, j) => ({
        contractNumber: `T-${i}-${j}`,
        objectName: "Datumprov",
        startDate,
        termMonths,
        paymentAmount: "100",
        noticeMonths: termMonths > 1 ? Math.min(36, Math.max(1, Math.floor(termMonths / 2))) : null,
      }))
    );
    await db.insert(leasingContracts).values(values);
    const rows = await db.select().from(leasingContracts);
    expect(rows).toHaveLength(starts.length * terms.length);
    for (const row of rows) {
      const label = `${row.startDate} + ${row.termMonths} (notice ${row.noticeMonths})`;
      expect(row.endDate, label).toBe(endDateOf(row.startDate, row.termMonths));
      expect(row.noticeDate, label).toBe(noticeDateOf(row.startDate, row.termMonths, row.noticeMonths));
    }
  });

  it("follow a changed start date, term and notice period", async () => {
    const created = await service.create(input({ startDate: "2031-01-31", termMonths: 1 }), userId);
    expect(created.endDate).toBe("2031-02-27");
    expect(created.noticeDate).toBeNull();
    const changed = await service.update(created.id, parsed(updateLeasingContractSchema, { termMonths: 13, noticeMonths: 3 }), userId);
    expect(changed.endDate).toBe("2032-02-28");
    expect(changed.noticeDate).toBe("2031-11-29");
  });
});

describe("the table's rules", () => {
  const row = (over: Record<string, unknown>) => ({ contractNumber: `C-${crypto.randomUUID().slice(0, 8)}`, objectName: "Prov", startDate: "2031-01-01", termMonths: 12, paymentAmount: "100", ...over });

  it.each([
    ["leasing_contract_term", { termMonths: 0 }],
    ["leasing_contract_term", { termMonths: 361 }],
    ["leasing_contract_term_interval", { termMonths: 13, paymentInterval: "quarter" }],
    ["leasing_contract_term_interval", { termMonths: 18, paymentInterval: "year" }],
    ["leasing_contract_payment_amount", { paymentAmount: "-1" }],
    ["leasing_contract_first_payment_amount", { firstPaymentAmount: "-0.01" }],
    ["leasing_contract_residual_value", { residualValue: "-1" }],
    ["leasing_contract_notice", { noticeMonths: 12 }],
    ["leasing_contract_notice", { noticeMonths: 0 }],
    ["leasing_contract_notice", { termMonths: 48, noticeMonths: 37 }],
    ["leasing_contract_end_pair", { endedOn: "2031-05-01" }],
    ["leasing_contract_end_pair", { endOutcome: "returned" }],
  ] as const)("refuses a row that breaks %s", async (constraint, over) => {
    const error = await db
      .insert(leasingContracts)
      .values(row(over) as typeof leasingContracts.$inferInsert)
      .then(
        () => null,
        (err: unknown) => err
      );
    expect(isCheckViolation(error, constraint)).toBe(true);
  });
});

describe("create, update, delete", () => {
  it("numbers the contracts LE-1, LE-2 and answers with the derived figures", async () => {
    const lessor = await supplier();
    const first = await service.create(
      input({ objectType: "machine", identifier: "KP-2291", supplierId: lessor.id, supplierContractNumber: "A-778", residualValue: 25000, noticeMonths: 3, firstPaymentAmount: 30000, note: "Serviceavtal ingår" }),
      userId
    );
    expect(first).toMatchObject({
      contractNumber: "LE-1",
      objectName: "Kantpress",
      objectType: "machine",
      identifier: "KP-2291",
      supplierId: lessor.id,
      supplierName: "Exempel Finans AB",
      supplierContractNumber: "A-778",
      startDate: "2031-01-01",
      termMonths: 36,
      paymentInterval: "month",
      paymentAmount: 4500,
      firstPaymentAmount: 30000,
      residualValue: 25000,
      noticeMonths: 3,
      endDate: "2033-12-31",
      noticeDate: "2033-09-30",
      recurringVerificationId: null,
      endedOn: null,
      endOutcome: null,
      note: "Serviceavtal ingår",
      status: "active",
      perMonth: 4500,
      // Jan–Jun are due on or before 2031-06-01: 30 payments of 4 500 left.
      remainingPayments: 30,
      remainingAmount: 135000,
      totalCost: 187500,
      paidAmount: 52500,
      files: [],
      recurring: null,
      warnings: [],
    });
    expect(first.payments).toHaveLength(36);
    expect(first.payments[0]).toEqual({ date: "2031-01-01", amount: 30000, due: false, cancelled: false });
    expect(first.payments[6]).toEqual({ date: "2031-07-01", amount: 4500, due: true, cancelled: false });
    expect((await service.create(input({ objectName: "Truck" }), userId)).contractNumber).toBe("LE-2");
    expect(auditEntries.map((e) => [e.entityType, e.entityId, e.action])).toEqual([
      ["leasing_contract", "LE-1", "created"],
      ["leasing_contract", "LE-2", "created"],
    ]);
  });

  it("refuses an unknown leasegivare and an unknown återkommande verifikat without burning a number", async () => {
    await expect(service.create(input({ supplierId: crypto.randomUUID() }), userId)).rejects.toBeInstanceOf(LeasingSupplierNotFoundError);
    await expect(service.create(input({ recurringVerificationId: crypto.randomUUID() }), userId)).rejects.toBeInstanceOf(LeasingRecurringNotFoundError);
    expect((await service.create(input(), userId)).contractNumber).toBe("LE-1");
  });

  it("tests the rules that span fields on the merged row of a PATCH", async () => {
    const contract = await service.create(input({ termMonths: 36, paymentInterval: "quarter", noticeMonths: 6 }), userId);
    const patch = (body: import("zod").z.input<typeof updateLeasingContractSchema>) => service.update(contract.id, parsed(updateLeasingContractSchema, body), userId);

    await expect(patch({ termMonths: 35 })).rejects.toMatchObject({ name: "InvalidLeasingContractError", field: "termMonths" });
    await expect(patch({ paymentInterval: "year", termMonths: 30 })).rejects.toBeInstanceOf(InvalidLeasingContractError);
    // 6 months' notice no longer fits a 6 month term.
    await expect(patch({ termMonths: 6 })).rejects.toMatchObject({ field: "noticeMonths" });
    expect((await service.get(contract.id)).termMonths).toBe(36);

    const changed = await patch({ termMonths: 6, noticeMonths: null, paymentInterval: "month", objectName: "Kantpress 3 m" });
    expect(changed).toMatchObject({ termMonths: 6, noticeMonths: null, noticeDate: null, paymentInterval: "month", objectName: "Kantpress 3 m", endDate: "2031-06-30" });
  });

  it("writes only what changed and logs before and after", async () => {
    const lessor = await supplier();
    const contract = await service.create(input({ firstPaymentAmount: 9000 }), userId);
    auditEntries.length = 0;
    // Nothing changes: no audit entry.
    await service.update(contract.id, parsed(updateLeasingContractSchema, { paymentAmount: 4500, objectName: "Kantpress" }), userId);
    expect(auditEntries).toEqual([]);
    const changed = await service.update(
      contract.id,
      parsed(updateLeasingContractSchema, { paymentAmount: "4750.50", firstPaymentAmount: null, supplierId: lessor.id, objectName: "Kantpress" }),
      userId
    );
    expect(changed).toMatchObject({ paymentAmount: 4750.5, firstPaymentAmount: null, supplierName: "Exempel Finans AB" });
    expect(auditEntries).toEqual([
      {
        entityType: "leasing_contract",
        entityId: "LE-1",
        action: "updated",
        userId,
        detail: {
          changes: {
            paymentAmount: { before: 4500, after: 4750.5 },
            firstPaymentAmount: { before: 9000, after: null },
            supplierId: { before: null, after: lessor.id },
          },
        },
      },
    ]);
    await expect(service.update(contract.id, parsed(updateLeasingContractSchema, { supplierId: crypto.randomUUID() }), userId)).rejects.toBeInstanceOf(
      LeasingSupplierNotFoundError
    );
    await expect(service.update(crypto.randomUUID(), parsed(updateLeasingContractSchema, { note: "x" }), userId)).rejects.toBeInstanceOf(LeasingContractNotFoundError);
  });

  it("keeps a supplier that is a leasegivare from being deleted", async () => {
    const lessor = await supplier();
    await service.create(input({ supplierId: lessor.id }), userId);
    await expect(db.delete(suppliers).where(eq(suppliers.id, lessor.id))).rejects.toThrow();
  });

  it("deletes the contract and logs it", async () => {
    const contract = await service.create(input(), userId);
    await service.delete(contract.id, userId);
    await expect(service.get(contract.id)).rejects.toBeInstanceOf(LeasingContractNotFoundError);
    await expect(service.delete(contract.id, userId)).rejects.toBeInstanceOf(LeasingContractNotFoundError);
    expect(auditEntries.at(-1)).toMatchObject({ entityId: "LE-1", action: "deleted", detail: { objectName: "Kantpress", files: [] } });
  });
});

describe("Avsluta avtal and Öppna igen", () => {
  it("ends the contract: nothing left to pay, the payments after the day cancelled, and opens it again", async () => {
    const contract = await service.create(input({ termMonths: 12 }), userId);
    await expect(service.end(contract.id, { endedOn: "2030-12-31", outcome: "returned" }, userId)).rejects.toBeInstanceOf(InvalidLeasingEndDateError);
    await expect(service.reopen(contract.id, userId)).rejects.toBeInstanceOf(LeasingContractNotEndedError);

    const ended = await service.end(contract.id, { endedOn: "2031-04-15", outcome: "bought_out" }, userId);
    expect(ended).toMatchObject({ status: "ended", endedOn: "2031-04-15", endOutcome: "bought_out", remainingAmount: 0, remainingPayments: 0, totalCost: 54000, paidAmount: 18000 });
    expect(ended.payments.filter((p) => p.cancelled)).toHaveLength(8);
    await expect(service.end(contract.id, { endedOn: "2031-05-01", outcome: "other" }, userId)).rejects.toBeInstanceOf(LeasingContractAlreadyEndedError);
    // The start date cannot be moved past the day it ended.
    await expect(service.update(contract.id, parsed(updateLeasingContractSchema, { startDate: "2031-05-01" }), userId)).rejects.toBeInstanceOf(
      InvalidLeasingEndDateError
    );

    const reopened = await service.reopen(contract.id, userId);
    expect(reopened).toMatchObject({ status: "active", endedOn: null, endOutcome: null, remainingPayments: 6, remainingAmount: 27000 });
    expect(auditEntries.map((e) => e.action)).toEqual(["created", "ended", "reopened"]);
    expect(auditEntries[1]!.detail).toEqual({ endedOn: "2031-04-15", outcome: "bought_out" });
    expect(auditEntries[2]!.detail).toEqual({ endedOn: "2031-04-15", outcome: "bought_out" });
  });
});

describe("the list: status, filters and summary", () => {
  // today 2031-06-01, window 30 days → horizon 2031-07-01.
  async function matrix() {
    const lessor = await supplier("Nordisk Exempelleasing AB");
    const make = (objectName: string, over: Partial<CreateBody>) => service.create(input({ objectName, ...over }), userId);
    // Ends 2031-12-31, no notice: active.
    const active = await make("Aktiv svets", { startDate: "2031-01-01", termMonths: 12, paymentAmount: 1000, residualValue: 5000, objectType: "machine", supplierId: lessor.id });
    // Ends 2031-06-30: expiring on the end date.
    const expiringEnd = await make("Skåpbil", { startDate: "2030-07-01", termMonths: 12, paymentAmount: 3000, objectType: "vehicle", identifier: "ABC123" });
    // Ends 2031-09-30 with 3 months' notice → notice day 2031-06-30: expiring on the notice day.
    const expiringNotice = await make("Skrivare", { startDate: "2030-10-01", termMonths: 12, noticeMonths: 3, paymentAmount: 900, paymentInterval: "quarter", objectType: "it_office" });
    // Ends 2031-10-31, notice day 2031-04-30 has passed: active.
    const noticePassed = await make("Truck", { startDate: "2030-11-01", termMonths: 12, noticeMonths: 6, paymentAmount: 2500, supplierContractNumber: "TR-9001" });
    // Ended 2031-05-31 — yesterday: expired.
    const expired = await make("Kompressor", { startDate: "2030-06-01", termMonths: 12, paymentAmount: 800, residualValue: 1200 });
    // Ended by the user, though its end date has passed.
    const ended = await make("Gammal bil", { startDate: "2029-01-01", termMonths: 24, paymentAmount: 4000, residualValue: 9000 });
    await service.end(ended.id, { endedOn: "2030-12-31", outcome: "returned" }, userId);
    return { lessor, active, expiringEnd, expiringNotice, noticePassed, expired, ended };
  }
  const list = (query: Record<string, unknown> = {}) => service.list(listLeasingContractsQuerySchema.parse(query));
  const names = (rows: { objectName: string }[]) => rows.map((r) => r.objectName).sort();

  it("names each row's status", async () => {
    await matrix();
    const { rows, total } = await list();
    expect(total).toBe(6);
    expect(Object.fromEntries(rows.map((r) => [r.objectName, r.status]))).toEqual({
      "Aktiv svets": "active",
      Skåpbil: "expiring",
      Skrivare: "expiring",
      Truck: "active",
      Kompressor: "expired",
      "Gammal bil": "ended",
    });
    // Created order = LE order.
    expect(rows.map((r) => r.contractNumber)).toEqual(["LE-1", "LE-2", "LE-3", "LE-4", "LE-5", "LE-6"]);
  });

  it("filters in SQL exactly as the pure status says, for every filter and several windows", async () => {
    await matrix();
    for (const days of [null, 0, 29, 30, 122, 365]) {
      if (days === null) await db.delete(systemSettings).where(eq(systemSettings.key, ALERT_LEASING_DAYS_KEY));
      else await db.insert(systemSettings).values({ key: ALERT_LEASING_DAYS_KEY, value: String(days) }).onConflictDoUpdate({ target: systemSettings.key, set: { value: String(days) } });
      const all = (await list()).rows;
      const expected = (statuses: LeasingStatus[]) => names(all.filter((r) => statuses.includes(r.status)));
      const members: Record<(typeof LEASING_STATUS_FILTERS)[number], LeasingStatus[]> = {
        active: ["active"],
        expiring: ["expiring"],
        expired: ["expired"],
        ended: ["ended"],
        attention: ["expiring", "expired"],
        open: ["active", "expiring", "expired"],
      };
      for (const filter of LEASING_STATUS_FILTERS) {
        const result = await list({ status: filter });
        expect(names(result.rows), `${filter} at ${days} days`).toEqual(expected(members[filter]));
        expect(result.total).toBe(result.rows.length);
      }
      // Every row has exactly one status.
      expect(all.every((r) => (LEASING_STATUSES as readonly string[]).includes(r.status))).toBe(true);
    }
    // The window moves the rows: with 0 days nothing is "soon", with 365 everything open is.
    await db.update(systemSettings).set({ value: "0" }).where(eq(systemSettings.key, ALERT_LEASING_DAYS_KEY));
    expect(names((await list({ status: "expiring" })).rows)).toEqual([]);
    await db.update(systemSettings).set({ value: "365" }).where(eq(systemSettings.key, ALERT_LEASING_DAYS_KEY));
    expect(names((await list({ status: "expiring" })).rows)).toEqual(["Aktiv svets", "Skrivare", "Skåpbil", "Truck"].sort());
  });

  it("gives the alert exactly the rows of status=attention, with the day each row is about", async () => {
    await matrix();
    const group = (await alerts.computeAlerts(["leasing_contract_due"])).groups[0]!;
    expect(group.error).toBeFalsy();
    const attention = await list({ status: "attention" });
    expect(group.items.map((i) => i.key).sort()).toEqual(attention.rows.map((r) => r.id).sort());
    expect(group.count).toBe(attention.total);
    // Sorted on the day the row is about.
    expect(group.items.map((i) => [i.primary, i.secondary, i.severity, i.date])).toEqual([
      ["LE-5 Kompressor", "Löpte ut 2031-05-31 — avsluta eller förläng avtalet", "red", "2031-05-31"],
      ["LE-2 Skåpbil", "Löper ut 2031-06-30", "yellow", "2031-06-30"],
      ["LE-3 Skrivare", "Sista dag att säga upp 2031-06-30", "yellow", "2031-06-30"],
    ]);
    expect(group.items[0]!.href).toBe(`/ekonomi/leasingavtal/${attention.rows.find((r) => r.objectName === "Kompressor")!.id}`);

    // A wider window: the alert and the list move together, and the row names the lessor.
    await db.insert(systemSettings).values({ key: ALERT_LEASING_DAYS_KEY, value: "365" });
    const wide = (await alerts.computeAlerts(["leasing_contract_due"])).groups[0]!;
    expect(wide.items.map((i) => i.key).sort()).toEqual((await list({ status: "attention" })).rows.map((r) => r.id).sort());
    expect(wide.items.find((i) => i.primary.startsWith("LE-1"))!.primary).toBe("LE-1 Aktiv svets · Nordisk Exempelleasing AB");
    // The truck's notice day has passed: its row is the end date.
    expect(wide.items.find((i) => i.primary.startsWith("LE-4"))!.secondary).toBe("Löper ut 2031-10-31");
  });

  it("makes the alert go away when the contract is ended or prolonged", async () => {
    const { expired, expiringEnd } = await matrix();
    await service.end(expired.id, { endedOn: "2031-05-31", outcome: "returned" }, userId);
    await service.update(expiringEnd.id, parsed(updateLeasingContractSchema, { termMonths: 24 }), userId);
    const group = (await alerts.computeAlerts(["leasing_contract_due"])).groups[0]!;
    expect(group.items.map((i) => i.primary)).toEqual(["LE-3 Skrivare"]);
  });

  it("summarises every contract that is not ended, whatever the filter and page", async () => {
    await matrix();
    // Per month: 1000 + 3000 + 300 + 2500 + 800. Residual: 5000 + 1200.
    // Left to pay after 2031-06-01: svets Jul–Dec 6 000; skåpbil 0; skrivaren's
    // quarters fall due 1 Oct, 1 Jan, 1 Apr and 1 Jul → 900; truck Jul–Oct 10 000; kompressor 0.
    const expected = { count: 5, perMonth: 7600, remainingAmount: 16900, residualValue: 6200 };
    expect((await list()).summary).toEqual(expected);
    expect((await list({ status: "ended", limit: 1 })).summary).toEqual(expected);
    expect((await list({ search: "finns inte" })).summary).toEqual(expected);
  });

  it("searches on number, object, reg. number, the lessor's name and contract number, and filters on type", async () => {
    await matrix();
    expect(names((await list({ search: "LE-3" })).rows)).toEqual(["Skrivare"]);
    expect(names((await list({ search: "skåp" })).rows)).toEqual(["Skåpbil"]);
    expect(names((await list({ search: "abc12" })).rows)).toEqual(["Skåpbil"]);
    expect(names((await list({ search: "exempelleasing" })).rows)).toEqual(["Aktiv svets"]);
    expect(names((await list({ search: "TR-90" })).rows)).toEqual(["Truck"]);
    expect(names((await list({ objectType: "vehicle" })).rows)).toEqual(["Skåpbil"]);
    expect(names((await list({ objectType: "other", status: "open" })).rows)).toEqual(["Kompressor", "Truck"]);
  });

  it("pages and sorts in SQL", async () => {
    await matrix();
    const page = await list({ limit: 2, offset: 2 });
    expect(page.total).toBe(6);
    expect(page.rows.map((r) => r.contractNumber)).toEqual(["LE-3", "LE-4"]);
    expect((await list({ sort: "-endDate" })).rows.map((r) => r.objectName)).toEqual(["Aktiv svets", "Truck", "Skrivare", "Skåpbil", "Kompressor", "Gammal bil"]);
    expect((await list({ sort: "perMonth" })).rows.map((r) => r.perMonth)).toEqual([300, 800, 1000, 2500, 3000, 4000]);
    // Without a lessor last, both ways.
    expect((await list({ sort: "supplierName" })).rows[0]!.objectName).toBe("Aktiv svets");
    expect((await list({ sort: "-supplierName" })).rows[0]!.objectName).toBe("Aktiv svets");
  });
});

describe("the link to an återkommande verifikat", () => {
  it("shows the post, its runs with amounts and what is booked so far", async () => {
    // The job's clock: January to June are due on the 1st.
    const post = await recurringPost({ endMonth: `${YEAR}-12` });
    const contract = await service.create(input({ termMonths: 12, recurringVerificationId: post.id }), userId);
    expect(contract.recurringVerificationId).toBe(post.id);
    expect(contract.recurring).toMatchObject({
      id: post.id,
      templateName: "Leasing kantpress",
      dayOfMonth: 1,
      mode: "draft",
      startMonth: `${YEAR}-01`,
      endMonth: `${YEAR}-12`,
      active: true,
      bookedCount: 6,
      bookedAmount: 27000,
    });
    expect(contract.recurring!.runs.map((r) => r.month)).toEqual(["2031-06", "2031-05", "2031-04", "2031-03", "2031-02", "2031-01"]);
    expect(contract.recurring!.runs[0]).toMatchObject({ status: "created", error: null, verificationStatus: "draft", verificationNumber: null, amount: 4500 });
    expect(contract.recurring!.runs[0]!.verificationId).toEqual(expect.any(String));
    expect(contract.warnings).toEqual([]);
  });

  it("names a booked verification by series, year and number", async () => {
    const post = await recurringPost({ endMonth: `${YEAR}-12` });
    await recurring.update(post.id, { mode: "book" }, userId);
    today = `${YEAR}-07-01`;
    await recurring.runDue();
    const contract = await service.create(input({ termMonths: 12, recurringVerificationId: post.id }), userId);
    const july = contract.recurring!.runs[0]!;
    expect(july).toMatchObject({ month: "2031-07", verificationStatus: "booked", amount: 4500 });
    expect(july.verificationNumber).toMatch(/^A-2031-\d+$/);
    expect(contract.recurring).toMatchObject({ bookedCount: 7, bookedAmount: 31500 });
  });

  it("warns where the post and the contract disagree", async () => {
    const post = await recurringPost({ startMonth: `${YEAR}-03` });
    const contract = await service.create(input({ termMonths: 12, recurringVerificationId: post.id }), userId);
    expect(contract.warnings).toEqual([
      { code: "recurring-continues-after-end", message: "Det återkommande verifikatet fortsätter efter avtalets slut (2031-12). Sätt en slutmånad på det." },
      { code: "recurring-starts-after-start", message: "Det återkommande verifikatet börjar först 2031-03, avtalet 2031-01." },
    ]);
    const ended = await service.end(contract.id, { endedOn: "2031-05-20", outcome: "returned" }, userId);
    expect(ended.warnings.map((w) => w.code)).toEqual(["recurring-active-after-ended", "recurring-starts-after-start"]);
    await recurring.update(post.id, { active: false }, userId);
    expect((await service.get(contract.id)).warnings.map((w) => w.code)).toEqual(["recurring-starts-after-start"]);
  });

  it("lets one post belong to at most one contract — the service and the index", async () => {
    const post = await recurringPost();
    const first = await service.create(input({ recurringVerificationId: post.id }), userId);
    await expect(service.create(input({ objectName: "Truck", recurringVerificationId: post.id }), userId)).rejects.toMatchObject({
      name: "LeasingRecurringAlreadyLinkedError",
      contractNumber: "LE-1",
    });
    // The refused create burned no number.
    const second = await service.create(input({ objectName: "Truck" }), userId);
    expect(second.contractNumber).toBe("LE-2");
    await expect(service.update(second.id, parsed(updateLeasingContractSchema, { recurringVerificationId: post.id }), userId)).rejects.toBeInstanceOf(
      LeasingRecurringAlreadyLinkedError
    );
    // Saving the holder with its own post again is not a conflict.
    await service.update(first.id, parsed(updateLeasingContractSchema, { recurringVerificationId: post.id, note: "Bokförs den 1:a" }), userId);

    // The index itself, past the service's check.
    const direct = await db
      .update(leasingContracts)
      .set({ recurringVerificationId: post.id })
      .where(eq(leasingContracts.id, second.id))
      .then(
        () => null,
        (err: unknown) => err
      );
    expect(isUniqueViolation(direct, "leasing_contracts_recurring_unique")).toBe(true);

    // Unlinked from the first, the post is free for the second.
    await service.update(first.id, parsed(updateLeasingContractSchema, { recurringVerificationId: null }), userId);
    const moved = await service.update(second.id, parsed(updateLeasingContractSchema, { recurringVerificationId: post.id }), userId);
    expect(moved.recurring!.id).toBe(post.id);
    // Several contracts without a post are fine (NULLs never collide).
    await service.create(input({ objectName: "Skrivare" }), userId);
  });

  it("lists every post for the picker with the contract it belongs to", async () => {
    const linked = await recurringPost({ name: "Leasing kantpress" });
    const free = await recurringPost({ name: "Leasing truck" });
    const contract = await service.create(input({ recurringVerificationId: linked.id }), userId);
    expect(await service.recurringOptions()).toEqual([
      expect.objectContaining({ id: linked.id, templateName: "Leasing kantpress", contractId: contract.id, contractNumber: "LE-1", startMonth: "2031-01", active: true }),
      expect.objectContaining({ id: free.id, templateName: "Leasing truck", contractId: null, contractNumber: null }),
    ]);
  });

  it("clears the link when the post is deleted (ON DELETE SET NULL)", async () => {
    const post = await recurringPost();
    const contract = await service.create(input({ recurringVerificationId: post.id }), userId);
    await recurring.delete(post.id, userId);
    const after = await service.get(contract.id);
    expect(after.recurringVerificationId).toBeNull();
    expect(after.recurring).toBeNull();
    expect(after.warnings).toEqual([]);
  });
});

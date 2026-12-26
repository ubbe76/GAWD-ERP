import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, employees, instrumentAssignments, instrumentCalibrations, instrumentFiles, measuringInstruments, numberSeries, systemSettings, users } from "@navet/db";
import {
  createInstrumentCalibrationSchema,
  createMeasuringInstrumentSchema,
  listMeasuringInstrumentsQuerySchema,
  MEASURING_INSTRUMENT_ATTENTION_STATUSES,
  MEASURING_INSTRUMENT_STATUS_FILTERS,
  MEASURING_INSTRUMENT_STATUSES,
  type InstrumentCalibrationResult,
  type MeasuringInstrumentStatus,
} from "@navet/shared";
import { createAlertsRepository } from "../src/modules/alerts/repository/alerts.repository.js";
import { createAlertsService } from "../src/modules/alerts/service/alerts.service.js";
import { instrumentStatus, nextDueOf } from "../src/modules/quality/service/instrument-status.js";
import {
  createMeasuringInstrumentService,
  DuplicateMeasuringInstrumentNumberError,
  InstrumentAlreadyAssignedError,
  InstrumentCalibrationNotFoundError,
  InstrumentEmployeeInactiveError,
  InstrumentHolderChangedError,
  InstrumentNotAssignedError,
  InvalidInstrumentDateError,
  MeasuringInstrumentAlreadyBlockedError,
  MeasuringInstrumentInUseError,
  MeasuringInstrumentNotBlockedError,
  MeasuringInstrumentNotFoundError,
  MeasuringInstrumentNotRetiredError,
  MeasuringInstrumentRetiredError,
} from "../src/modules/quality/service/measuring-instrument.service.js";
import type { AuditEntry } from "../src/modules/system/repository/audit.repository.js";
import { ALERT_CALIBRATION_DAYS_KEY, decodeAlertCalibrationDays } from "../src/modules/system/service/alert-settings.js";
import { isCheckViolation, isUniqueViolation } from "../src/modules/system/service/db-errors.js";
import { addDays } from "../src/modules/system/service/delivery-days.js";
import { EmployeeNotFoundError } from "../src/modules/timereport/service/timereport.service.js";
import { parsed } from "./helpers/parsed.js";

// Mätinstrument against Postgres with a pinned "today": the MI series beside
// numbers typed by hand, the status filter against the pure status, the
// alert's rows = the list filtered on `attention`, which calibration is the
// latest, the holder's dates and simultaneous assigns, the merged-row rules
// of a PATCH, and the constraints. All data made up.

const YEAR = 2031;
let today = `${YEAR}-06-15`;
const auditEntries: AuditEntry[] = [];
const service = createMeasuringInstrumentService({ db, audit: { log: async (entry) => void auditEntries.push(entry) }, today: () => today });

// The alert reads its window as the app wires it: the stored setting.
async function calibrationDays(): Promise<number> {
  const [row] = await db.select().from(systemSettings).where(eq(systemSettings.key, ALERT_CALIBRATION_DAYS_KEY));
  return decodeAlertCalibrationDays(row?.value);
}
const alerts = createAlertsService({
  repo: createAlertsRepository(db),
  planning: { requirementProposals: async () => [], orderPlanSummaries: async () => new Map(), deliveryRiskOrders: async () => [] },
  settings: { supplierInvoiceDays: async () => 7, quoteFollowupDays: async () => 7, batchExpiryDays: async () => 30, leasingDays: async () => 30, calibrationDays },
  today: () => today,
  log: () => {},
});

const TRUNCATE = sql`TRUNCATE measuring_instruments, employees, audit_log, users CASCADE`;
const RESET = async () => {
  await db.execute(TRUNCATE);
  await db.update(numberSeries).set({ prefix: "MI-", nextNumber: 1, digits: 0 }).where(eq(numberSeries.key, "measuring_instrument"));
  await db.delete(systemSettings).where(eq(systemSettings.key, ALERT_CALIBRATION_DAYS_KEY));
};

let userId: string;
beforeEach(async () => {
  today = `${YEAR}-06-15`;
  auditEntries.length = 0;
  await RESET();
  const [user] = await db.insert(users).values({ email: `kvalitet-${crypto.randomUUID()}@example.com`, passwordHash: "x", name: "Kvalitet", role: "admin" }).returning();
  userId = user!.id;
});
afterAll(RESET);

type CreateBody = import("zod").z.input<typeof createMeasuringInstrumentSchema>;
const create = (over: Partial<CreateBody> = {}) =>
  service.create(parsed(createMeasuringInstrumentSchema, { name: "Skjutmått 150 mm", calibrationIntervalMonths: 12, ...over }), userId);
const calibrate = (id: string, calibratedOn: string, over: Partial<import("zod").z.input<typeof createInstrumentCalibrationSchema>> = {}) =>
  service.addCalibration(id, parsed(createInstrumentCalibrationSchema, { calibratedOn, result: "approved", ...over }), userId);
const list = (query: Record<string, unknown> = {}) => service.list(parsed(listMeasuringInstrumentsQuerySchema, { limit: 1000, ...query }));
const numbers = async (query: Record<string, unknown> = {}) => (await list(query)).rows.map((r) => r.number);
const actions = () => auditEntries.map((e) => e.action);

let employeeCount = 0;
async function employee(name = "Anna Andersson", over: Partial<typeof employees.$inferInsert> = {}) {
  const [row] = await db.insert(employees).values({ employeeNumber: `1${String(++employeeCount).padStart(3, "0")}`, name, ...over }).returning();
  return row!;
}
const assignmentsOf = (instrumentId: string) =>
  db
    .select({ employeeId: instrumentAssignments.employeeId, assignedOn: instrumentAssignments.assignedOn, returnedOn: instrumentAssignments.returnedOn })
    .from(instrumentAssignments)
    .where(eq(instrumentAssignments.instrumentId, instrumentId))
    .orderBy(instrumentAssignments.createdAt);

describe("the number", () => {
  it("comes from the MI series, steps over the ones typed by hand and leaves them alone", async () => {
    expect((await create()).number).toBe("MI-1");
    expect((await create({ number: " SK-0417 " })).number).toBe("SK-0417");
    expect((await create({ number: "MI-2" })).number).toBe("MI-2");
    expect((await create({ number: "MI-3" })).number).toBe("MI-3");
    expect((await create({ number: "" })).number).toBe("MI-4");
    expect((await create()).number).toBe("MI-5");
  });

  it("follows the series' prefix, digits and next number", async () => {
    await db.update(numberSeries).set({ prefix: "M", nextNumber: 7, digits: 4 }).where(eq(numberSeries.key, "measuring_instrument"));
    expect((await create()).number).toBe("M0007");
  });

  it("refuses a number that is taken, on a new instrument and in a PATCH", async () => {
    const first = await create({ number: "SK-1" });
    const second = await create({ number: "SK-2" });
    await expect(create({ number: "SK-1" })).rejects.toBeInstanceOf(DuplicateMeasuringInstrumentNumberError);
    await expect(service.update(second.id, { number: "SK-1" }, userId)).rejects.toBeInstanceOf(DuplicateMeasuringInstrumentNumberError);
    expect((await service.update(first.id, { number: "SK-1" }, userId)).number).toBe("SK-1");
  });

  it("gives two simultaneous creates different numbers", async () => {
    const created = await Promise.all(Array.from({ length: 6 }, () => create()));
    expect(created.map((c) => c.number).sort()).toEqual(["MI-1", "MI-2", "MI-3", "MI-4", "MI-5", "MI-6"]);
  });

  it("draws again when a number typed at the same moment took the next one", async () => {
    let created: Promise<{ number: string }> | undefined;
    await db.transaction(async (tx) => {
      await tx.insert(measuringInstruments).values({ number: "MI-1", name: "Ej sparad än" });
      created = create();
      // The create has drawn MI-1 (it cannot see this row) and waits for it.
      for (let i = 0; i < 100; i++) {
        const [row] = (await db.execute(sql`select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`)) as unknown as { n: number }[];
        if (row!.n > 0) break;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    });
    expect((await created!).number).toBe("MI-2");
    expect(await numbers()).toEqual(["MI-1", "MI-2"]);
  });

  it("gives the number back when the create fails", async () => {
    const gone = await employee("Bo Borg", { active: false });
    await expect(create({ employeeId: gone.id })).rejects.toBeInstanceOf(InstrumentEmployeeInactiveError);
    expect(await numbers()).toEqual([]);
    expect((await create()).number).toBe("MI-1");
  });
});

describe("create", () => {
  it("makes the last calibration and the holder in the same transaction", async () => {
    const anna = await employee();
    const created = await create({ type: "Skjutmått", lastCalibratedOn: `${YEAR}-01-31`, employeeId: anna.id, calibrationIntervalMonths: 1 });
    expect(created).toMatchObject({
      status: "overdue",
      lastCalibratedOn: `${YEAR}-01-31`,
      lastResult: "approved",
      nextDueOn: `${YEAR}-02-28`,
      holder: { employeeId: anna.id, employeeNumber: anna.employeeNumber, name: "Anna Andersson", active: true, assignedOn: today },
      createdBy: userId,
      rejection: null,
    });
    expect(created.calibrations).toHaveLength(1);
    expect(created.calibrations[0]).toMatchObject({ result: "approved", performedBy: null, nextDueOn: null, files: [], createdBy: userId });
    expect(auditEntries).toEqual([
      {
        entityType: "measuring_instrument",
        entityId: created.id,
        action: "created",
        detail: { number: "MI-1", name: "Skjutmått 150 mm", lastCalibratedOn: `${YEAR}-01-31`, employeeId: anna.id, employeeNumber: anna.employeeNumber },
        userId,
      },
    ]);
    expect(JSON.stringify(auditEntries)).not.toContain("Anna");
  });

  it("saves nothing when the day is in the future or the employee is missing", async () => {
    await expect(create({ lastCalibratedOn: `${YEAR}-06-16` })).rejects.toMatchObject({ field: "lastCalibratedOn", reason: "future", limit: today });
    await expect(create({ lastCalibratedOn: `${YEAR}-06-01`, employeeId: crypto.randomUUID() })).rejects.toBeInstanceOf(EmployeeNotFoundError);
    expect(await db.select().from(measuringInstruments)).toEqual([]);
    expect(await db.select().from(instrumentCalibrations)).toEqual([]);
    expect(auditEntries).toEqual([]);
  });
});

describe("the status filter and the alert", () => {
  // Every combination the rule tells apart, in one register.
  async function seed() {
    const intervals = [null, 1, 12];
    const calibrations: ({ result: InstrumentCalibrationResult; calibratedOn: string; nextDueOn: string | null } | null)[] = [
      null,
      { result: "approved", calibratedOn: `${YEAR - 1}-06-14`, nextDueOn: null },
      { result: "approved", calibratedOn: `${YEAR - 1}-06-15`, nextDueOn: null },
      { result: "adjusted", calibratedOn: `${YEAR - 1}-07-15`, nextDueOn: null },
      { result: "approved", calibratedOn: `${YEAR - 1}-07-16`, nextDueOn: null },
      { result: "approved", calibratedOn: `${YEAR}-05-31`, nextDueOn: null },
      { result: "approved", calibratedOn: `${YEAR}-01-31`, nextDueOn: null },
      { result: "approved", calibratedOn: `${YEAR}-01-10`, nextDueOn: `${YEAR}-06-15` },
      { result: "approved", calibratedOn: `${YEAR}-01-10`, nextDueOn: `${YEAR}-09-01` },
      { result: "rejected", calibratedOn: `${YEAR}-06-01`, nextDueOn: null },
      { result: "rejected", calibratedOn: `${YEAR}-06-02`, nextDueOn: `${YEAR}-09-01` },
    ];
    const flags = [{}, { blockedOn: `${YEAR}-06-01`, blockReason: "Tappad" }, { retiredOn: `${YEAR}-06-01`, retireReason: "Sliten" }];
    let n = 0;
    for (const calibrationIntervalMonths of intervals) {
      for (const latest of calibrations) {
        for (const flag of flags) {
          const [row] = await db
            .insert(measuringInstruments)
            .values({ number: `T-${++n}`, name: "Mikrometer", calibrationIntervalMonths, ...flag })
            .returning();
          // An older, approved one that must not decide anything.
          if (latest) {
            await db.insert(instrumentCalibrations).values([
              { instrumentId: row!.id, calibratedOn: `${YEAR - 3}-01-01`, result: "approved", nextDueOn: `${YEAR + 5}-01-01` },
              { instrumentId: row!.id, ...latest },
            ]);
          }
        }
      }
    }
    return n;
  }

  // The pure rule on what the database holds, the latest picked in JS.
  async function expected(horizon: string) {
    const instruments = await db.select().from(measuringInstruments);
    const calibrations = await db.select().from(instrumentCalibrations);
    return instruments.map((i) => {
      const latest = calibrations.filter((c) => c.instrumentId === i.id).sort((a, b) => b.calibratedOn.localeCompare(a.calibratedOn))[0] ?? null;
      return { number: i.number, status: instrumentStatus({ ...i, latest }, today, horizon), nextDueOn: nextDueOf(latest, i.calibrationIntervalMonths) };
    });
  }

  it("is the pure status for every filter, in several windows and on several days", async () => {
    const total = await seed();
    const seen = new Set<MeasuringInstrumentStatus>();
    for (const days of [0, 30, 120, 365]) {
      await db
        .insert(systemSettings)
        .values({ key: ALERT_CALIBRATION_DAYS_KEY, value: String(days) })
        .onConflictDoUpdate({ target: systemSettings.key, set: { value: String(days) } });
      for (const day of [`${YEAR}-02-28`, `${YEAR}-06-15`, `${YEAR}-07-16`]) {
        today = day;
        const pure = await expected(addDays(day, days));
        pure.forEach((p) => seen.add(p.status));
        const all = await list();
        expect(all.total).toBe(total);
        expect(all.rows.map((r) => ({ number: r.number, status: r.status, nextDueOn: r.nextDueOn })).sort((a, b) => a.number.localeCompare(b.number))).toEqual(
          [...pure].sort((a, b) => a.number.localeCompare(b.number))
        );
        for (const status of MEASURING_INSTRUMENT_STATUS_FILTERS) {
          const wanted = pure.filter((p) =>
            status === "open" ? p.status !== "retired" : status === "attention" ? (MEASURING_INSTRUMENT_ATTENTION_STATUSES as readonly string[]).includes(p.status) : p.status === status
          );
          const filtered = await list({ status });
          expect({ day, days, status, numbers: filtered.rows.map((r) => r.number).sort(), total: filtered.total }).toEqual({
            day,
            days,
            status,
            numbers: wanted.map((p) => p.number).sort(),
            total: wanted.length,
          });
        }
        const group = (await alerts.computeAlerts(["instrument_calibration_due"])).groups[0]!;
        expect(group.count).toBe((await list({ status: "attention" })).total);
      }
    }
    expect([...seen].sort()).toEqual([...MEASURING_INSTRUMENT_STATUSES].sort());
  });

  it("gives the alert the date and the holder, red first and never blocked or retired", async () => {
    const anna = await employee();
    const soon = await create({ number: "B-1", lastCalibratedOn: `${YEAR - 1}-07-01`, employeeId: anna.id });
    const overdue = await create({ number: "B-2", lastCalibratedOn: `${YEAR - 1}-06-01` });
    const longOverdue = await create({ number: "B-3", lastCalibratedOn: `${YEAR - 2}-06-01` });
    const never = await create({ number: "B-4" });
    const rejected = await create({ number: "B-5", lastCalibratedOn: `${YEAR}-01-01`, employeeId: anna.id });
    await calibrate(rejected.id, `${YEAR}-06-10`, { result: "rejected" });
    await create({ number: "B-6", lastCalibratedOn: `${YEAR}-06-01` });
    await create({ number: "B-7", calibrationIntervalMonths: null });
    const blocked = await create({ number: "B-8" });
    await service.block(blocked.id, { reason: "Tappad i golvet" }, userId);
    const retired = await create({ number: "B-9" });
    await service.retire(retired.id, { reason: "Sliten" }, userId);

    const group = (await alerts.computeAlerts(["instrument_calibration_due"])).groups[0]!;
    expect(group.label).toBe("Mätinstrument att kalibrera");
    const holder = `${anna.employeeNumber} Anna Andersson`;
    expect(group.items.map((i) => ({ key: i.key, severity: i.severity, primary: i.primary, secondary: i.secondary }))).toEqual([
      { key: never.id, severity: "red", primary: "B-4 Skjutmått 150 mm", secondary: "Ej kalibrerad" },
      { key: longOverdue.id, severity: "red", primary: "B-3 Skjutmått 150 mm", secondary: `Skulle ha kalibrerats ${YEAR - 1}-06-01` },
      { key: overdue.id, severity: "red", primary: "B-2 Skjutmått 150 mm", secondary: `Skulle ha kalibrerats ${YEAR}-06-01` },
      { key: rejected.id, severity: "red", primary: "B-5 Skjutmått 150 mm", secondary: `Underkänd ${YEAR}-06-10 · ${holder}` },
      { key: soon.id, severity: "yellow", primary: "B-1 Skjutmått 150 mm", secondary: `Kalibreras senast ${YEAR}-07-01 · ${holder}` },
    ]);
    expect(group.items[0]!.href).toBe(`/kvalitet/matinstrument/${never.id}`);
    expect((await numbers({ status: "attention" })).sort()).toEqual(["B-1", "B-2", "B-3", "B-4", "B-5"]);
  });
});

describe("the latest calibration", () => {
  it("is the largest day, not the one entered last", async () => {
    const { id } = await create();
    await calibrate(id, `${YEAR}-06-01`);
    const card = await calibrate(id, `${YEAR}-03-01`, { result: "rejected" });
    expect(card).toMatchObject({ status: "ok", lastCalibratedOn: `${YEAR}-06-01`, nextDueOn: `${YEAR + 1}-06-01` });
    expect(card.calibrations.map((c) => c.calibratedOn)).toEqual([`${YEAR}-06-01`, `${YEAR}-03-01`]);
  });

  it("is the one entered last when two share a day — in the card, the list and the alert", async () => {
    const { id } = await create();
    await calibrate(id, today, { result: "rejected" });
    const card = await calibrate(id, today, { result: "adjusted" });
    expect(card).toMatchObject({ status: "ok", lastResult: "adjusted" });
    expect(card.calibrations.map((c) => c.result)).toEqual(["adjusted", "rejected"]);
    expect(await numbers({ status: "ok" })).toEqual(["MI-1"]);
    expect((await alerts.computeAlerts(["instrument_calibration_due"])).groups[0]!.count).toBe(0);
  });

  it("goes by the day, then when it was entered, then the id", async () => {
    const at = (time: string) => new Date(`${YEAR}-06-02T${time}Z`);
    const [low, high] = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
    for (const [lowAt, highAt, wanted] of [
      ["08:00:01", "08:00:00", "approved"],
      ["08:00:00", "08:00:01", "rejected"],
      ["08:00:00", "08:00:00", "rejected"],
    ] as const) {
      const { id } = await create();
      await db.insert(instrumentCalibrations).values([
        { id: low, instrumentId: id, calibratedOn: `${YEAR}-06-01`, result: "approved", createdAt: at(lowAt) },
        { id: high, instrumentId: id, calibratedOn: `${YEAR}-06-01`, result: "rejected", createdAt: at(highAt) },
      ]);
      const card = await service.get(id);
      expect({ lowAt, highAt, latest: card.lastResult, first: card.calibrations[0]!.result }).toEqual({ lowAt, highAt, latest: wanted, first: wanted });
      expect((await list({ status: wanted === "approved" ? "ok" : "rejected" })).rows.map((r) => r.id)).toContain(id);
      await db.delete(instrumentCalibrations);
    }
  });

  it("follows when the latest one is changed or removed", async () => {
    const { id } = await create();
    await calibrate(id, `${YEAR - 1}-06-20`);
    const added = await calibrate(id, `${YEAR}-06-10`, { result: "rejected", certificateNumber: "INT-88" });
    expect(added.status).toBe("rejected");

    const approved = await service.updateCalibration(id, added.calibrationId, { result: "adjusted", nextDueOn: `${YEAR}-06-20` }, userId);
    expect(approved).toMatchObject({ status: "due_soon", nextDueOn: `${YEAR}-06-20`, lastResult: "adjusted" });
    expect(auditEntries.at(-1)).toMatchObject({
      action: "calibration_updated",
      detail: {
        number: "MI-1",
        calibrationId: added.calibrationId,
        calibratedOn: `${YEAR}-06-10`,
        changes: { result: { before: "rejected", after: "adjusted" }, nextDueOn: { before: null, after: `${YEAR}-06-20` } },
      },
    });

    // Moved behind the other one: that one decides again.
    const moved = await service.updateCalibration(id, added.calibrationId, { calibratedOn: `${YEAR - 1}-01-10`, nextDueOn: null }, userId);
    expect(moved).toMatchObject({ lastCalibratedOn: `${YEAR - 1}-06-20`, nextDueOn: `${YEAR}-06-20`, status: "due_soon" });

    await service.deleteCalibration(id, moved.calibrations[0]!.id, userId);
    const left = await service.get(id);
    expect(left).toMatchObject({ lastCalibratedOn: `${YEAR - 1}-01-10`, status: "overdue" });
    const last = await service.deleteCalibration(id, added.calibrationId, userId);
    expect(last).toMatchObject({ status: "uncalibrated", lastCalibratedOn: null, lastResult: null, nextDueOn: null, calibrations: [] });
    expect(auditEntries.at(-1)).toMatchObject({ action: "calibration_deleted", detail: { calibratedOn: `${YEAR - 1}-01-10`, result: "adjusted", certificateNumber: "INT-88", files: [] } });
  });

  it("clips the next one to the month's last day as the pure rule does", async () => {
    const days = ["2027-01-29", "2027-01-31", "2028-01-31", "2028-02-29", "2027-03-31", "2027-08-31", "2027-12-31", "2027-06-15"];
    const months = [1, 2, 3, 6, 11, 12, 13, 24, 48, 120];
    await db.insert(measuringInstruments).values(
      days.flatMap((day) => months.map((m) => ({ number: `${day}+${m}`, name: "Tolk", calibrationIntervalMonths: m })))
    );
    const rows = await db.select().from(measuringInstruments);
    await db.insert(instrumentCalibrations).values(rows.map((r) => ({ instrumentId: r.id, calibratedOn: r.number.split("+")[0]!, result: "approved" as const })));
    // Sorted by the SQL date: ascending in the pure one too.
    const listed = (await list({ sort: "nextDueOn" })).rows;
    expect(listed).toHaveLength(80);
    expect(listed.map((r) => r.nextDueOn)).toEqual([...listed.map((r) => r.nextDueOn!)].sort());
    // The filter compares the SQL date with the day the pure rule gives: due
    // that very day is soon, the day after overdue.
    await db.insert(systemSettings).values({ key: ALERT_CALIBRATION_DAYS_KEY, value: "0" });
    for (const row of listed) {
      today = row.nextDueOn!;
      expect(await numbers({ status: "due_soon" })).toContain(row.number);
      today = addDays(row.nextDueOn!, 1);
      expect(await numbers({ status: "overdue" })).toContain(row.number);
    }
  });

  it("takes no calibration in the future, on a retired instrument, or with the next one before it", async () => {
    const { id } = await create();
    await expect(calibrate(id, `${YEAR}-06-16`)).rejects.toMatchObject({ field: "calibratedOn", reason: "future", limit: today });
    for (const nextDueOn of [`${YEAR}-06-01`, `${YEAR - 1}-06-01`]) {
      await expect(calibrate(id, `${YEAR}-06-01`, { nextDueOn })).rejects.toMatchObject({ field: "nextDueOn", reason: "too_early", limit: `${YEAR}-06-02` });
    }
    const added = await calibrate(id, `${YEAR}-06-01`, { nextDueOn: `${YEAR}-12-01` });
    // Tested on the merged row: each field is fine on its own.
    await expect(service.updateCalibration(id, added.calibrationId, { nextDueOn: `${YEAR}-06-01` }, userId)).rejects.toMatchObject({ field: "nextDueOn", reason: "too_early", limit: `${YEAR}-06-02` });
    await expect(service.updateCalibration(id, added.calibrationId, { calibratedOn: `${YEAR}-06-16` }, userId)).rejects.toBeInstanceOf(InvalidInstrumentDateError);
    const other = await create();
    await expect(service.updateCalibration(other.id, added.calibrationId, { note: "x" }, userId)).rejects.toBeInstanceOf(InstrumentCalibrationNotFoundError);
    await expect(service.deleteCalibration(other.id, added.calibrationId, userId)).rejects.toBeInstanceOf(InstrumentCalibrationNotFoundError);
    await service.retire(id, { reason: "Sliten" }, userId);
    await expect(calibrate(id, today)).rejects.toBeInstanceOf(MeasuringInstrumentRetiredError);
  });

  it("logs nothing for a change that changes nothing", async () => {
    const { id } = await create();
    const added = await calibrate(id, `${YEAR}-06-01`, { performedBy: "Exempel Mätteknik AB" });
    auditEntries.length = 0;
    await service.updateCalibration(id, added.calibrationId, { performedBy: "Exempel Mätteknik AB", calibratedOn: `${YEAR}-06-01` }, userId);
    await service.update(id, { name: "Skjutmått 150 mm", type: null }, userId);
    expect(auditEntries).toEqual([]);
  });
});

describe("a rejected calibration", () => {
  it("keeps the holder and shows who has had it since the last approved one", async () => {
    const [anna, bo, cia] = [await employee("Anna Andersson"), await employee("Bo Borg"), await employee("Cia Carlsson")];
    const { id } = await create({ lastCalibratedOn: `${YEAR}-02-01` });
    await db.insert(instrumentAssignments).values([
      { instrumentId: id, employeeId: anna.id, assignedOn: `${YEAR}-01-01`, returnedOn: `${YEAR}-01-20` },
      { instrumentId: id, employeeId: bo.id, assignedOn: `${YEAR}-01-20`, returnedOn: `${YEAR}-03-01` },
    ]);
    await service.assign(id, { employeeId: cia.id, assignedOn: `${YEAR}-03-01` }, userId);
    const card = await calibrate(id, today, { result: "rejected" });
    expect(card).toMatchObject({ status: "rejected", holder: { employeeId: cia.id } });
    expect(card.rejection).toMatchObject({ approvedOn: `${YEAR}-02-01`, assignments: [{ employeeName: "Cia Carlsson", returnedOn: null }, { employeeName: "Bo Borg", returnedOn: `${YEAR}-03-01` }] });
    expect(card.assignments).toHaveLength(3);
  });

  it("gives no next calibration: not on the card, in the list or its order, or on the employee's card", async () => {
    const anna = await employee();
    // Sorted by the day it would have had it comes first, by the rule last.
    const rejected = await create({ number: "R-1", employeeId: anna.id });
    await create({ number: "A-1", lastCalibratedOn: `${YEAR}-06-01` });
    await create({ number: "A-2", lastCalibratedOn: `${YEAR}-03-01` });
    const card = await calibrate(rejected.id, `${YEAR}-01-10`, { result: "rejected", nextDueOn: `${YEAR}-07-01` });
    expect(card).toMatchObject({ status: "rejected", lastCalibratedOn: `${YEAR}-01-10`, nextDueOn: null });
    expect((await list({ sort: "nextDueOn" })).rows.map((r) => [r.number, r.nextDueOn])).toEqual([
      ["A-2", `${YEAR + 1}-03-01`],
      ["A-1", `${YEAR + 1}-06-01`],
      ["R-1", null],
    ]);
    expect(await numbers({ sort: "-nextDueOn" })).toEqual(["A-1", "A-2", "R-1"]);
    expect((await service.listForEmployee(anna.id)).current).toMatchObject([{ number: "R-1", status: "rejected", nextDueOn: null }]);
    // Spärrad does not bring the day back.
    expect(await service.block(rejected.id, { reason: "Väntar på delar" }, userId)).toMatchObject({ status: "blocked", nextDueOn: null });
  });
});

describe("the holder", () => {
  it("is moved, returned and kept as history", async () => {
    const [anna, bo] = [await employee("Anna Andersson"), await employee("Bo Borg")];
    const { id } = await create();
    await service.assign(id, { employeeId: anna.id, assignedOn: `${YEAR}-05-01` }, userId);
    const moved = await service.assign(id, { employeeId: bo.id }, userId);
    expect(moved.holder).toMatchObject({ employeeId: bo.id, assignedOn: today });
    expect(moved.assignments.map((a) => [a.employeeName, a.assignedOn, a.returnedOn])).toEqual([
      ["Bo Borg", today, null],
      ["Anna Andersson", `${YEAR}-05-01`, today],
    ]);
    const returned = await service.return(id, {}, userId);
    expect(returned.holder).toBeNull();
    expect(actions()).toEqual(["created", "assigned", "assigned", "returned"]);
    expect(auditEntries[2]!.detail).toEqual({ number: "MI-1", employeeId: bo.id, employeeNumber: bo.employeeNumber, assignedOn: today, fromEmployeeNumber: anna.employeeNumber });
    expect(auditEntries[3]!.detail).toEqual({ number: "MI-1", employeeId: bo.id, employeeNumber: bo.employeeNumber, returnedOn: today });

    expect(await service.listForEmployee(bo.id)).toMatchObject({ current: [], previous: [{ instrumentId: id, number: "MI-1", status: "uncalibrated", returnedOn: today }] });
    await service.assign(id, { employeeId: bo.id }, userId);
    expect(await service.listForEmployee(bo.id)).toMatchObject({ current: [{ number: "MI-1", returnedOn: null }], previous: [{ number: "MI-1" }] });
    expect(await numbers({ employeeId: bo.id })).toEqual(["MI-1"]);
    expect(await numbers({ employeeId: anna.id })).toEqual([]);
    await expect(service.listForEmployee(crypto.randomUUID())).rejects.toBeInstanceOf(EmployeeNotFoundError);
  });

  // Återlämna from a page opened before the instrument changed hands.
  it("ends only the holding the user saw", async () => {
    const [anna, bo] = [await employee("Anna Andersson"), await employee("Bo Borg")];
    const { id } = await create();
    const seen = (await service.assign(id, { employeeId: anna.id, assignedOn: `${YEAR}-05-01` }, userId)).assignments[0]!.id;
    const now = (await service.assign(id, { employeeId: bo.id }, userId)).assignments[0]!.id;
    auditEntries.length = 0;
    await expect(service.return(id, { assignmentId: seen }, userId)).rejects.toBeInstanceOf(InstrumentHolderChangedError);
    expect((await service.get(id)).holder).toMatchObject({ employeeId: bo.id });
    expect(auditEntries).toEqual([]);
    expect((await service.return(id, { assignmentId: now }, userId)).holder).toBeNull();
    await expect(service.return(id, { assignmentId: now }, userId)).rejects.toBeInstanceOf(InstrumentNotAssignedError);
  });

  it("refuses the same holder, nobody to return from, and an employee who has left", async () => {
    const [anna, left] = [await employee("Anna Andersson"), await employee("Dan Dahl", { active: false })];
    const { id } = await create();
    await expect(service.return(id, {}, userId)).rejects.toBeInstanceOf(InstrumentNotAssignedError);
    await expect(service.assign(id, { employeeId: left.id }, userId)).rejects.toBeInstanceOf(InstrumentEmployeeInactiveError);
    await expect(service.assign(id, { employeeId: crypto.randomUUID() }, userId)).rejects.toBeInstanceOf(EmployeeNotFoundError);
    await service.assign(id, { employeeId: anna.id }, userId);
    await expect(service.assign(id, { employeeId: anna.id }, userId)).rejects.toBeInstanceOf(InstrumentAlreadyAssignedError);
    expect(await assignmentsOf(id)).toEqual([{ employeeId: anna.id, assignedOn: today, returnedOn: null }]);

    // Made inactive while having it: still the holder, shown as such.
    await db.update(employees).set({ active: false }).where(eq(employees.id, anna.id));
    expect((await service.get(id)).holder).toMatchObject({ employeeId: anna.id, active: false });
  });

  it("keeps the days in order: not in the future, not before the holder's, not before the last return", async () => {
    const [anna, bo] = [await employee("Anna Andersson"), await employee("Bo Borg")];
    const { id } = await create();
    await expect(service.assign(id, { employeeId: anna.id, assignedOn: `${YEAR}-06-16` }, userId)).rejects.toMatchObject({ field: "assignedOn", reason: "future", limit: today });
    await service.assign(id, { employeeId: anna.id, assignedOn: `${YEAR}-06-05` }, userId);
    await expect(service.assign(id, { employeeId: bo.id, assignedOn: `${YEAR}-06-04` }, userId)).rejects.toMatchObject({ field: "assignedOn", reason: "too_early", limit: `${YEAR}-06-05` });
    await expect(service.return(id, { returnedOn: `${YEAR}-06-04` }, userId)).rejects.toMatchObject({ field: "returnedOn", reason: "too_early", limit: `${YEAR}-06-05` });
    await expect(service.return(id, { returnedOn: `${YEAR}-06-16` }, userId)).rejects.toMatchObject({ field: "returnedOn", reason: "future" });
    await service.return(id, { returnedOn: `${YEAR}-06-10` }, userId);
    await expect(service.assign(id, { employeeId: bo.id, assignedOn: `${YEAR}-06-09` }, userId)).rejects.toMatchObject({ field: "assignedOn", reason: "too_early", limit: `${YEAR}-06-10` });
    // The same day is fine in both.
    await service.assign(id, { employeeId: bo.id, assignedOn: `${YEAR}-06-10` }, userId);
    await service.assign(id, { employeeId: anna.id, assignedOn: `${YEAR}-06-10` }, userId);
    expect(await assignmentsOf(id)).toEqual([
      { employeeId: anna.id, assignedOn: `${YEAR}-06-05`, returnedOn: `${YEAR}-06-10` },
      { employeeId: bo.id, assignedOn: `${YEAR}-06-10`, returnedOn: `${YEAR}-06-10` },
      { employeeId: anna.id, assignedOn: `${YEAR}-06-10`, returnedOn: null },
    ]);
  });

  it("is one also after simultaneous assigns", async () => {
    const people = await Promise.all(["Anna", "Bo", "Cia", "Dan"].map((n) => employee(n)));
    const { id } = await create();
    await Promise.all(people.map((p) => service.assign(id, { employeeId: p.id }, userId)));
    const rows = await assignmentsOf(id);
    expect(rows).toHaveLength(4);
    expect(rows.filter((r) => r.returnedOn === null)).toHaveLength(1);

    // To the same person at once: one gets it, the other is told so.
    const other = await create();
    const results = await Promise.allSettled([service.assign(other.id, { employeeId: people[0]!.id }, userId), service.assign(other.id, { employeeId: people[0]!.id }, userId)]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason).toBeInstanceOf(InstrumentAlreadyAssignedError);
    expect(await assignmentsOf(other.id)).toHaveLength(1);
  });

  it("waits for an employee being made inactive", async () => {
    const anna = await employee();
    const { id } = await create();
    let assigning: Promise<unknown> | undefined;
    await db.transaction(async (tx) => {
      await tx.update(employees).set({ active: false }).where(eq(employees.id, anna.id));
      assigning = service.assign(id, { employeeId: anna.id }, userId).catch((err: unknown) => err);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(await assigning).toBeInstanceOf(InstrumentEmployeeInactiveError);
    expect(await assignmentsOf(id)).toEqual([]);
  });

  it("keeps the number and loses the name when the employee is deleted or anonymized", async () => {
    const [gone, hidden] = [await employee("Anna Andersson"), await employee("Bo Borg")];
    const { id } = await create();
    await service.assign(id, { employeeId: gone.id }, userId);
    await service.assign(id, { employeeId: hidden.id }, userId);
    await service.return(id, {}, userId);
    await db.delete(employees).where(eq(employees.id, gone.id));
    await db.update(employees).set({ name: "Anonymiserad anställd", active: false, anonymizedAt: new Date() }).where(eq(employees.id, hidden.id));
    expect((await service.get(id)).assignments.map((a) => [a.employeeId, a.employeeName])).toEqual([
      [hidden.id, "Anonymiserad anställd"],
      [null, null],
    ]);
    await expect(service.assign(id, { employeeId: hidden.id }, userId)).rejects.toBeInstanceOf(InstrumentEmployeeInactiveError);
    // Also past the service: the guard of migration 0170.
    await expect(db.insert(instrumentAssignments).values({ instrumentId: id, employeeId: hidden.id, assignedOn: today })).rejects.toMatchObject({ cause: { code: "NV002" } });
  });
});

describe("Spärra and Kassera", () => {
  it("blocks and unblocks, with the reason, and leaves the holder", async () => {
    const anna = await employee();
    const { id } = await create({ employeeId: anna.id, lastCalibratedOn: `${YEAR}-06-01` });
    await expect(service.unblock(id, userId)).rejects.toBeInstanceOf(MeasuringInstrumentNotBlockedError);
    await expect(service.block(id, { reason: "Tappad", blockedOn: `${YEAR}-06-16` }, userId)).rejects.toMatchObject({ field: "blockedOn", reason: "future" });
    const blocked = await service.block(id, { reason: "Tappad i golvet", blockedOn: `${YEAR}-06-10` }, userId);
    expect(blocked).toMatchObject({ status: "blocked", blockedOn: `${YEAR}-06-10`, blockReason: "Tappad i golvet", holder: { employeeId: anna.id } });
    await expect(service.block(id, { reason: "Igen" }, userId)).rejects.toBeInstanceOf(MeasuringInstrumentAlreadyBlockedError);
    expect(await service.unblock(id, userId)).toMatchObject({ status: "ok", blockedOn: null, blockReason: null });
    expect(auditEntries.slice(1)).toMatchObject([
      { action: "blocked", detail: { number: "MI-1", blockedOn: `${YEAR}-06-10`, reason: "Tappad i golvet" } },
      { action: "unblocked", detail: { number: "MI-1", blockedOn: `${YEAR}-06-10`, reason: "Tappad i golvet" } },
    ]);
  });

  it("retires and takes back from the holder on the same day; restoring gives no holder", async () => {
    const anna = await employee();
    const { id } = await create({ lastCalibratedOn: `${YEAR}-06-01` });
    await service.assign(id, { employeeId: anna.id, assignedOn: `${YEAR}-06-05` }, userId);
    await expect(service.retire(id, { reason: "Sliten", retiredOn: `${YEAR}-06-04` }, userId)).rejects.toMatchObject({ field: "retiredOn", reason: "too_early", limit: `${YEAR}-06-05` });
    expect((await service.get(id)).retiredOn).toBeNull();
    await expect(service.restore(id, userId)).rejects.toBeInstanceOf(MeasuringInstrumentNotRetiredError);

    const retired = await service.retire(id, { reason: "Sliten", retiredOn: `${YEAR}-06-12` }, userId);
    expect(retired).toMatchObject({ status: "retired", retiredOn: `${YEAR}-06-12`, retireReason: "Sliten", holder: null });
    expect(await assignmentsOf(id)).toEqual([{ employeeId: anna.id, assignedOn: `${YEAR}-06-05`, returnedOn: `${YEAR}-06-12` }]);
    expect(auditEntries.at(-1)).toMatchObject({ action: "retired", detail: { employeeNumber: anna.employeeNumber, reason: "Sliten" } });

    for (const act of [
      () => service.retire(id, { reason: "Igen" }, userId),
      () => service.block(id, { reason: "Igen" }, userId),
      () => service.unblock(id, userId),
      () => service.assign(id, { employeeId: anna.id }, userId),
    ]) {
      await expect(act()).rejects.toBeInstanceOf(MeasuringInstrumentRetiredError);
    }
    expect(await numbers({ status: "open" })).toEqual([]);
    expect(await numbers({ status: "retired" })).toEqual(["MI-1"]);

    expect(await service.restore(id, userId)).toMatchObject({ status: "ok", retiredOn: null, retireReason: null, holder: null });
    expect(actions().at(-1)).toBe("taken_into_use");
  });
});

describe("PATCH and Ta bort", () => {
  it("writes and logs only the changed fields", async () => {
    const { id } = await create({ type: "Skjutmått", serialNumber: "123" });
    const changed = await service.update(id, { type: "Mikrometer", serialNumber: "123", calibrationIntervalMonths: null, number: "SK-9" }, userId);
    expect(changed).toMatchObject({ number: "SK-9", type: "Mikrometer", serialNumber: "123", status: "not_required" });
    expect(auditEntries.at(-1)).toEqual({
      entityType: "measuring_instrument",
      entityId: id,
      action: "updated",
      detail: {
        number: "SK-9",
        changes: { number: { before: "MI-1", after: "SK-9" }, type: { before: "Skjutmått", after: "Mikrometer" }, calibrationIntervalMonths: { before: 12, after: null } },
      },
      userId,
    });
    await expect(service.update(crypto.randomUUID(), { name: "x" }, userId)).rejects.toBeInstanceOf(MeasuringInstrumentNotFoundError);
  });

  it("compares with the locked row: two simultaneous changes both log what they replaced", async () => {
    const { id } = await create({ location: "Mätrummet" });
    await Promise.all([service.update(id, { location: "Skåp 4" }, userId), service.update(id, { location: "Skåp 5" }, userId)]);
    const changes = auditEntries.filter((e) => e.action === "updated").map((e) => (e.detail as { changes: { location: { before: string; after: string } } }).changes.location);
    expect(changes).toHaveLength(2);
    const first = changes.find((c) => c.before === "Mätrummet")!;
    const second = changes.find((c) => c !== first)!;
    expect(second.before).toBe(first.after);
    expect((await service.get(id)).location).toBe(second.after);
  });

  it("deletes one without a history, with its own files — otherwise not", async () => {
    const anna = await employee();
    const fresh = await create();
    const pdf = Buffer.from("%PDF-1.7\nmanual");
    await service.addFile(fresh.id, null, { filename: "manual.pdf", contentType: "application/pdf", data: pdf }, userId);
    await service.delete(fresh.id, userId);
    expect(auditEntries.at(-1)).toMatchObject({ action: "deleted", detail: { number: "MI-1", name: "Skjutmått 150 mm", files: ["manual.pdf"] } });
    expect(await db.select().from(instrumentFiles)).toEqual([]);

    const calibrated = await create({ lastCalibratedOn: `${YEAR}-06-01` });
    const returned = await create({ employeeId: anna.id });
    await service.return(returned.id, {}, userId);
    for (const { id } of [calibrated, returned]) await expect(service.delete(id, userId)).rejects.toBeInstanceOf(MeasuringInstrumentInUseError);
    await expect(service.delete(fresh.id, userId)).rejects.toBeInstanceOf(MeasuringInstrumentNotFoundError);
  });
});

describe("the list", () => {
  it("searches the fields and the holder, filters on Typ and sorts", async () => {
    const [anna, bo] = [await employee("Anna Andersson"), await employee("Bo Borg")];
    await create({ number: "MI-10", name: "Djupmått", type: "Skjutmått", serialNumber: "XZ-551", location: "Mätrummet", lastCalibratedOn: `${YEAR}-03-01` });
    await create({ number: "MI-2", name: "Bygelmikrometer", type: "Mikrometer", manufacturer: "Exempelverken", employeeId: bo.id, lastCalibratedOn: `${YEAR - 2}-03-01` });
    await create({ number: "A-1", name: "Cirkeltolk", type: "Mikrometer", model: "K 45", employeeId: anna.id });

    expect(await numbers()).toEqual(["A-1", "MI-2", "MI-10"]);
    expect(await numbers({ sort: "-number" })).toEqual(["MI-10", "MI-2", "A-1"]);
    expect(await numbers({ sort: "name" })).toEqual(["MI-2", "A-1", "MI-10"]);
    expect(await numbers({ sort: "holderName" })).toEqual(["A-1", "MI-2", "MI-10"]);
    expect(await numbers({ sort: "status" })).toEqual(["A-1", "MI-2", "MI-10"]);
    for (const [search, found] of [
      ["xz-551", ["MI-10"]],
      ["mätrum", ["MI-10"]],
      ["exempelverk", ["MI-2"]],
      ["k 45", ["A-1"]],
      ["andersson", ["A-1"]],
      [bo.employeeNumber, ["MI-2"]],
      ["mikrometer", ["A-1", "MI-2"]],
      ["100%", []],
    ] as const) {
      expect({ search, found: await numbers({ search }) }).toEqual({ search, found });
    }
    expect(await numbers({ type: "Mikrometer" })).toEqual(["A-1", "MI-2"]);
    const page = await list({ limit: 1, offset: 1 });
    expect({ numbers: page.rows.map((r) => r.number), total: page.total }).toEqual({ numbers: ["MI-2"], total: 3 });

    await calibrate((await list({ search: "A-1" })).rows[0]!.id, today, { performedBy: "Exempel Mätteknik AB" });
    await calibrate((await list({ search: "MI-2" })).rows[0]!.id, today, { performedBy: "Exempel Mätteknik AB" });
    expect(await service.suggestions()).toEqual({ types: ["Mikrometer", "Skjutmått"], performedBy: ["Exempel Mätteknik AB"] });
  });
});

describe("the constraints", () => {
  it("hold past the service", async () => {
    const anna = await employee();
    const { id } = await create();
    const insert = (values: Partial<typeof measuringInstruments.$inferInsert>) => db.insert(measuringInstruments).values({ number: crypto.randomUUID().slice(0, 8), name: "x", ...values }).then(() => null, (err: unknown) => err);
    for (const values of [{ blockedOn: today }, { blockReason: "x" }, { retiredOn: today }, { retireReason: "x" }, { calibrationIntervalMonths: 0 }, { calibrationIntervalMonths: 121 }]) {
      expect(isCheckViolation(await insert(values))).toBe(true);
    }
    const calibration = await db.insert(instrumentCalibrations).values({ instrumentId: id, calibratedOn: today, result: "approved", nextDueOn: today }).then(() => null, (err: unknown) => err);
    expect(isCheckViolation(calibration)).toBe(true);
    await db.insert(instrumentAssignments).values({ instrumentId: id, employeeId: anna.id, assignedOn: today });
    const second = await db.insert(instrumentAssignments).values({ instrumentId: id, employeeId: anna.id, assignedOn: today }).then(() => null, (err: unknown) => err);
    expect(isUniqueViolation(second, "instrument_assignments_one_open")).toBe(true);
    const backwards = await db
      .update(instrumentAssignments)
      .set({ returnedOn: addDays(today, -1) })
      .where(and(eq(instrumentAssignments.instrumentId, id), isNull(instrumentAssignments.returnedOn)))
      .then(() => null, (err: unknown) => err);
    expect(isCheckViolation(backwards)).toBe(true);
  });
});

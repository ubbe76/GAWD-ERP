import type { InjectOptions } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { auditLog, db, employees, instrumentFiles, measuringInstruments, permissionGroups, systemSettings } from "@navet/db";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { addMonthsToDate } from "../src/modules/economy/service/year-end-calc.js";
import { MAX_INSTRUMENT_FILE_BYTES } from "../src/modules/quality/service/measuring-instrument.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { ALERT_CALIBRATION_DAYS_KEY } from "../src/modules/system/service/alert-settings.js";
import { addDays, stockholmToday } from "../src/modules/system/service/delivery-days.js";
import { expectXlsxMatchesCsv } from "./helpers/read-xlsx.js";

// Mätinstrument through the real app: the routes and their response shapes
// (the web is built against them), the error codes, the files and the
// certificates, the export, the permissions (the office reads, Kvalitet
// writes, Personal & lön sets the holder only, the workshop nothing), the
// audit log, and the alert against the list's status=attention with the
// setting from PATCH /settings. All data made up.

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const PASSWORD = "correcthorsebattery";
const TRUNCATE = sql`TRUNCATE measuring_instruments, employees, user_settings, audit_log, users CASCADE`;
const RESET = async () => {
  await db.execute(TRUNCATE);
  await db.execute(sql`DELETE FROM permission_groups WHERE code LIKE 'MIN%'`);
  await db.execute(sql`UPDATE number_series SET next_number = 1 WHERE key = 'measuring_instrument'`);
  await db.delete(systemSettings).where(eq(systemSettings.key, ALERT_CALIBRATION_DAYS_KEY));
};

let app: ReturnType<typeof buildApp>;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
});
beforeEach(RESET);
afterAll(async () => {
  await app.close();
  await RESET();
});

async function cookieWith(permissions: string[] | "admin", name: string, readOnly = false) {
  const email = `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`;
  if (permissions === "admin") {
    await authService.createUser({ email, password: PASSWORD, name, role: "admin" });
  } else {
    const [group] = await db
      .insert(permissionGroups)
      .values({ code: `MIN${crypto.randomUUID().slice(0, 6)}`, name, permissions })
      .returning();
    await authService.createUser({ email, password: PASSWORD, name, role: "user", permissionGroupId: group!.id, readOnly });
  }
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  return `session=${res.cookies.find((c) => c.name === "session")!.value}`;
}

function api(cookie: string) {
  return {
    get: (url: string) => app.inject({ method: "GET", url: `/api/v1${url}`, headers: { cookie } }),
    post: (url: string, payload?: InjectOptions["payload"]) => app.inject({ method: "POST", url: `/api/v1${url}`, headers: { cookie }, payload }),
    patch: (url: string, payload?: InjectOptions["payload"]) => app.inject({ method: "PATCH", url: `/api/v1${url}`, headers: { cookie }, payload }),
    delete: (url: string) => app.inject({ method: "DELETE", url: `/api/v1${url}`, headers: { cookie } }),
    upload: (url: string, filename: string, contentType: string, content: Buffer) => {
      const boundary = `----min${crypto.randomUUID()}`;
      const payload = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`),
        content,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      return app.inject({ method: "POST", url: `/api/v1${url}`, headers: { cookie, "content-type": `multipart/form-data; boundary=${boundary}` }, payload });
    },
  };
}
type Client = ReturnType<typeof api>;
type Answer = Awaited<ReturnType<Client["get"]>>;

const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(200, 0x20), Buffer.from("\n%%EOF\n")]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);

const today = stockholmToday();
const URL = "/measuring-instruments";
const body = (over: Record<string, unknown> = {}) => ({ name: "Skjutmått 150 mm", calibrationIntervalMonths: 12, ...over });

function expectError(res: Answer, status: number, code: string) {
  expect({ status: res.statusCode, code: res.json().code }).toEqual({ status, code });
}

async function employee(employeeNumber: string, name: string, active = true) {
  const [row] = await db.insert(employees).values({ employeeNumber, name, active }).returning();
  return row!;
}
const kvalitet = async () => api(await cookieWith(["kvalitet"], "Kvalitet"));

describe("the register's routes", () => {
  it("creates, reads, lists, changes and deletes an instrument", async () => {
    const client = await kvalitet();
    const anna = await employee("101", "Anna Andersson");
    const res = await client.post(
      URL,
      body({ type: "Skjutmått", serialNumber: " 00417 ", measuringRange: "0–150 mm", resolution: "0,01 mm", location: "Mätrummet", calibrationIntervalMonths: "12", lastCalibratedOn: addDays(today, -10), employeeId: anna.id })
    );
    expect(res.statusCode).toBe(201);
    const card = res.json();
    expect(card).toEqual({
      id: card.id,
      number: "MI-1",
      name: "Skjutmått 150 mm",
      type: "Skjutmått",
      manufacturer: null,
      model: null,
      serialNumber: "00417",
      measuringRange: "0–150 mm",
      resolution: "0,01 mm",
      location: "Mätrummet",
      note: null,
      calibrationIntervalMonths: 12,
      permittedDeviation: null,
      deviationUnit: null,
      blockedOn: null,
      blockReason: null,
      retiredOn: null,
      retireReason: null,
      createdBy: expect.any(String),
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
      status: "ok",
      lastCalibratedOn: addDays(today, -10),
      lastResult: "approved",
      lastDeviation: null,
      nextDueOn: addMonthsToDate(addDays(today, -10), 12),
      holder: { employeeId: anna.id, employeeNumber: "101", name: "Anna Andersson", active: true, assignedOn: today },
      calibrations: [
        {
          id: expect.any(String),
          instrumentId: card.id,
          calibratedOn: addDays(today, -10),
          result: "approved",
          deviation: null,
          performedBy: null,
          certificateNumber: null,
          nextDueOn: null,
          note: null,
          createdBy: card.createdBy,
          createdAt: expect.any(String),
          files: [],
        },
      ],
      assignments: [{ id: expect.any(String), employeeId: anna.id, employeeNumber: "101", employeeName: "Anna Andersson", employeeActive: true, assignedOn: today, returnedOn: null }],
      files: [],
      rejection: null,
    });
    expect((await client.get(`${URL}/${card.id}`)).json()).toEqual(card);

    const own = (await client.post(URL, body({ number: "SK-9", name: "Tolk", calibrationIntervalMonths: null }))).json();
    expect(own).toMatchObject({ number: "SK-9", status: "not_required", holder: null });
    const { calibrations: _c, assignments: _a, files: _f, rejection: _r, ...row } = card;
    expect((await client.get(`${URL}?search=0041`)).json()).toEqual({ rows: [row], total: 1 });
    expect((await client.get(`${URL}?status=not_required`)).json().rows.map((r: { number: string }) => r.number)).toEqual(["SK-9"]);
    expect((await client.get(`${URL}?employeeId=${anna.id}`)).json().total).toBe(1);
    expect((await client.get(`${URL}/suggestions`)).json()).toEqual({ types: ["Skjutmått"], performedBy: [] });

    const patched = await client.patch(`${URL}/${own.id}`, { location: "Skåp 3", calibrationIntervalMonths: 6 });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ location: "Skåp 3", status: "uncalibrated" });

    expectError(await client.delete(`${URL}/${card.id}`), 409, "measuring-instrument-in-use");
    expect((await client.delete(`${URL}/${own.id}`)).statusCode).toBe(204);
    expectError(await client.get(`${URL}/${own.id}`), 404, "measuring-instrument-not-found");
  });

  it("answers bad input with 400 and the taken number with 409", async () => {
    const client = await kvalitet();
    const { id } = (await client.post(URL, body())).json();
    const bad: Answer[] = [
      await client.post(URL, {}),
      await client.post(URL, body({ name: " " })),
      await client.post(URL, body({ calibrationIntervalMonths: 0 })),
      await client.post(URL, body({ calibrationIntervalMonths: 121 })),
      await client.post(URL, body({ calibrationIntervalMonths: "" })),
      await client.post(URL, body({ employeeId: "101" })),
      await client.patch(`${URL}/${id}`, {}),
      await client.patch(`${URL}/${id}`, { number: "" }),
      await client.post(`${URL}/${id}/assign`, {}),
      await client.post(`${URL}/${id}/block`, { reason: " " }),
      await client.post(`${URL}/${id}/retire`, {}),
      await client.post(`${URL}/${id}/calibrations`, { calibratedOn: today }),
      await client.post(`${URL}/${id}/return`, { assignmentId: "1" }),
      await client.get(`${URL}?status=lost`),
      await client.get(`${URL}/MI-1`),
      await client.get(`/employees/101/measuring-instruments`),
      await client.patch(`${URL}/${id}/calibrations/1`, { note: "x" }),
    ];
    for (const [i, res] of bad.entries()) expect({ i, status: res.statusCode, code: res.json().code }).toEqual({ i, status: 400, code: "validation-failed" });
    expectError(await client.post(URL, body({ number: "MI-1" })), 409, "duplicate-measuring-instrument-number");
    const future = await client.post(URL, body({ lastCalibratedOn: addDays(today, 1) }));
    expectError(future, 400, "invalid-instrument-date");
    expect(future.json()).toMatchObject({ field: "lastCalibratedOn", reason: "future", limit: today });
    // The same answer from Registrera as from Ändra: which day, and its limit.
    const { calibrationId } = (await client.post(`${URL}/${id}/calibrations`, { calibratedOn: today, result: "approved" })).json();
    for (const early of [
      await client.post(`${URL}/${id}/calibrations`, { calibratedOn: today, result: "approved", nextDueOn: today }),
      await client.patch(`${URL}/${id}/calibrations/${calibrationId}`, { nextDueOn: today }),
    ]) {
      expectError(early, 400, "invalid-instrument-date");
      expect(early.json()).toMatchObject({ field: "nextDueOn", reason: "too_early", limit: addDays(today, 1) });
    }
    const missing = crypto.randomUUID();
    for (const res of [
      await client.patch(`${URL}/${missing}`, { name: "x" }),
      await client.delete(`${URL}/${missing}`),
      await client.post(`${URL}/${missing}/return`),
      await client.post(`${URL}/${missing}/calibrations`, { calibratedOn: today, result: "approved" }),
    ]) {
      expectError(res, 404, "measuring-instrument-not-found");
    }
  });

  it("assigns, returns, blocks, retires and restores, with a code for each refusal", async () => {
    const client = await kvalitet();
    const [anna, bo, left] = [await employee("101", "Anna Andersson"), await employee("102", "Bo Borg"), await employee("103", "Dan Dahl", false)];
    const { id } = (await client.post(URL, body())).json();
    const act = (path: string, payload?: InjectOptions["payload"]) => client.post(`${URL}/${id}/${path}`, payload);

    expectError(await act("return"), 409, "instrument-not-assigned");
    expectError(await act("assign", { employeeId: left.id }), 400, "instrument-employee-inactive");
    expectError(await act("assign", { employeeId: crypto.randomUUID() }), 400, "employee-not-found");
    const assigned = await act("assign", { employeeId: anna.id, assignedOn: addDays(today, -5) });
    expect(assigned.statusCode).toBe(200);
    expect(assigned.json().holder).toMatchObject({ employeeNumber: "101", assignedOn: addDays(today, -5) });
    expectError(await act("assign", { employeeId: anna.id }), 409, "instrument-already-assigned");
    const early = await act("assign", { employeeId: bo.id, assignedOn: addDays(today, -6) });
    expectError(early, 400, "invalid-instrument-date");
    expect(early.json()).toMatchObject({ field: "assignedOn", reason: "too_early", limit: addDays(today, -5) });
    expect((await act("assign", { employeeId: bo.id })).json().holder.employeeNumber).toBe("102");
    // Anna's holding, from a page opened before Bo got it.
    expectError(await act("return", { assignmentId: assigned.json().assignments[0].id }), 409, "instrument-holder-changed");
    expect((await client.get(`/employees/${anna.id}/measuring-instruments`)).json()).toEqual({
      current: [],
      previous: [{ assignmentId: expect.any(String), instrumentId: id, number: "MI-1", name: "Skjutmått 150 mm", type: null, status: "uncalibrated", nextDueOn: null, assignedOn: addDays(today, -5), returnedOn: today }],
    });
    expectError(await client.get(`/employees/${crypto.randomUUID()}/measuring-instruments`), 404, "employee-not-found");
    expect((await act("return")).json().holder).toBeNull();

    expectError(await act("unblock"), 409, "measuring-instrument-not-blocked");
    expect((await act("block", { reason: "Tappad i golvet" })).json()).toMatchObject({ status: "blocked", blockedOn: today, blockReason: "Tappad i golvet" });
    expectError(await act("block", { reason: "Igen" }), 409, "measuring-instrument-already-blocked");
    // The web asks first; the API lets a blocked instrument be handed out.
    expect((await act("assign", { employeeId: bo.id })).statusCode).toBe(200);
    expect((await act("unblock")).json().status).toBe("uncalibrated");

    expectError(await act("restore"), 409, "measuring-instrument-not-retired");
    expect((await act("retire", { reason: "Sliten" })).json()).toMatchObject({ status: "retired", retiredOn: today, retireReason: "Sliten", holder: null });
    expectError(await act("retire", { reason: "Igen" }), 409, "measuring-instrument-retired");
    expectError(await act("assign", { employeeId: bo.id }), 409, "measuring-instrument-retired");
    expectError(await act("calibrations", { calibratedOn: today, result: "approved" }), 409, "measuring-instrument-retired");
    expect((await client.get(`${URL}?status=open`)).json().total).toBe(0);
    expect((await act("restore")).json()).toMatchObject({ status: "uncalibrated", retiredOn: null });

    const log = await db.select().from(auditLog).where(eq(auditLog.entityId, id)).orderBy(auditLog.createdAt);
    expect(log.map((e) => e.action)).toEqual(["created", "assigned", "assigned", "returned", "blocked", "assigned", "unblocked", "retired", "taken_into_use"]);
    expect(log.every((e) => e.entityType === "measuring_instrument" && e.userId !== null)).toBe(true);
    expect(JSON.stringify(log)).not.toContain("Anna");
  });

  it("registers, changes and removes calibrations; the card's status follows", async () => {
    const client = await kvalitet();
    const anna = await employee("101", "Anna Andersson");
    const { id } = (await client.post(URL, body({ lastCalibratedOn: addDays(today, -300), employeeId: anna.id }))).json();
    const added = await client.post(`${URL}/${id}/calibrations`, { calibratedOn: today, result: "rejected", performedBy: "Exempel Mätteknik AB", certificateNumber: "INT-88" });
    expect(added.statusCode).toBe(201);
    const { calibrationId, ...card } = added.json();
    expect(card).toMatchObject({ id, status: "rejected", lastResult: "rejected", holder: { employeeNumber: "101" }, rejection: { approvedOn: addDays(today, -300), assignments: [{ employeeNumber: "101" }] } });
    expect(card.calibrations[0]).toMatchObject({ id: calibrationId, performedBy: "Exempel Mätteknik AB", certificateNumber: "INT-88" });
    expect((await client.get(`${URL}/suggestions`)).json().performedBy).toEqual(["Exempel Mätteknik AB"]);

    const changed = await client.patch(`${URL}/${id}/calibrations/${calibrationId}`, { result: "adjusted", nextDueOn: addDays(today, 40) });
    expect(changed.json()).toMatchObject({ status: "ok", nextDueOn: addDays(today, 40), rejection: null });
    expectError(await client.patch(`${URL}/${id}/calibrations/${calibrationId}`, { calibratedOn: addDays(today, 1) }), 400, "invalid-instrument-date");
    expectError(await client.patch(`${URL}/${id}/calibrations/${crypto.randomUUID()}`, { note: "x" }), 404, "instrument-calibration-not-found");
    const removed = await client.delete(`${URL}/${id}/calibrations/${calibrationId}`);
    expect(removed.statusCode).toBe(200);
    expect(removed.json()).toMatchObject({ lastCalibratedOn: addDays(today, -300), calibrations: [{ result: "approved" }] });
  });

  it("keeps the deviation of each calibration and what the instrument may have; the result alone decides the status", async () => {
    const client = await kvalitet();
    const { id } = (await client.post(URL, body({ permittedDeviation: "0.03", deviationUnit: " mm " }))).json();
    const added = await client.post(`${URL}/${id}/calibrations`, { calibratedOn: today, result: "approved", deviation: -0.05 });
    expect(added.statusCode).toBe(201);
    const { calibrationId, ...card } = added.json();
    // More than allowed, but approved: the user's decision stands.
    expect(card).toMatchObject({ permittedDeviation: 0.03, deviationUnit: "mm", lastDeviation: -0.05, status: "ok", calibrations: [{ deviation: -0.05 }] });
    expect((await client.get(URL)).json().rows[0]).toMatchObject({ permittedDeviation: 0.03, deviationUnit: "mm", lastDeviation: -0.05 });

    const url = `${URL}/${id}/calibrations/${calibrationId}`;
    // A PATCH of something else leaves it, null takes it away, and 0 is a deviation.
    expect((await client.patch(url, { note: "x" })).json().lastDeviation).toBe(-0.05);
    expect((await client.patch(url, { deviation: 0 })).json().lastDeviation).toBe(0);
    expect((await client.patch(url, { deviation: null })).json().lastDeviation).toBeNull();
    expect((await client.patch(`${URL}/${id}`, { permittedDeviation: null, deviationUnit: "" })).json()).toMatchObject({ permittedDeviation: null, deviationUnit: null });

    for (const permittedDeviation of [0, -0.03, "", 1_000_000]) expectError(await client.patch(`${URL}/${id}`, { permittedDeviation }), 400, "validation-failed");
    for (const deviation of ["", 1_000_000, -1_000_000]) expectError(await client.patch(url, { deviation }), 400, "validation-failed");
    expectError(await client.patch(`${URL}/${id}`, { deviationUnit: "x".repeat(21) }), 400, "validation-failed");
    await expect(db.update(measuringInstruments).set({ permittedDeviation: 0 }).where(eq(measuringInstruments.id, id))).rejects.toThrow();
  });

  it("exports the list as CSV and Excel", async () => {
    const client = await kvalitet();
    const left = await employee("0102", "Bo Borg");
    await client.post(URL, body({ type: "Skjutmått", serialNumber: "00417", manufacturer: "Exempelverken", location: "Mätrummet", lastCalibratedOn: addDays(today, -10), employeeId: left.id }));
    await client.post(URL, body({ number: "SK-9", name: "=Tolk", calibrationIntervalMonths: null }));
    const caliper = (await client.get(`${URL}?search=00417`)).json().rows[0];
    await client.patch(`${URL}/${caliper.id}`, { permittedDeviation: 0.004, deviationUnit: "mm" });
    const { calibrations } = (await client.get(`${URL}/${caliper.id}`)).json();
    await client.patch(`${URL}/${caliper.id}/calibrations/${calibrations[0].id}`, { deviation: -0.0025 });
    await db.update(employees).set({ active: false }).where(eq(employees.id, left.id));
    const rejected = (await client.post(URL, body({ number: "SK-10", type: "Tolk" }))).json();
    await client.post(`${URL}/${rejected.id}/calibrations`, { calibratedOn: addDays(today, -3), result: "rejected" });
    // The day it was rejected, and no next one.
    expect((await client.get(`${URL}/csv?type=Tolk`)).body.trim().split(/\r?\n/)[1]).toBe(`SK-10;Skjutmått 150 mm;Tolk;;;;;;;;12;;;${addDays(today, -3)};Underkänd;;;Underkänd`);
    const csv = await client.get(`${URL}/csv?type=${encodeURIComponent("Skjutmått")}`);
    expect(csv.statusCode).toBe(200);
    expect(csv.headers["content-disposition"]).toContain(`matinstrument-${today}.csv`);
    const lines = csv.body.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
    expect(lines).toEqual([
      "Nummer;Benämning;Typ;Tillverkare;Modell;Serienummer;Mätområde;Upplösning;Innehavare;Förvaras;Kalibreringsintervall (månader);Tillåten avvikelse (±);Enhet för avvikelse;Senast kalibrerad;Resultat;Avvikelse;Nästa kalibrering;Status",
      `MI-1;Skjutmått 150 mm;Skjutmått;Exempelverken;;00417;;;0102 Bo Borg (har slutat);Mätrummet;12;0,004;mm;${addDays(today, -10)};Godkänd;-0,0025;${addMonthsToDate(addDays(today, -10), 12)};Kalibrerad`,
    ]);
    const all = await client.get(`${URL}/csv`);
    const xlsx = await client.get(`${URL}/xlsx`);
    expect(xlsx.statusCode).toBe(200);
    expect(await expectXlsxMatchesCsv(xlsx.rawPayload, all.body)).toHaveLength(4);
  });
});

describe("the files", () => {
  it("keeps the instrument's own files apart from a calibration's certificate", async () => {
    const client = await kvalitet();
    const { id } = (await client.post(URL, body())).json();
    const { calibrationId } = (await client.post(`${URL}/${id}/calibrations`, { calibratedOn: today, result: "approved" })).json();

    const manual = await client.upload(`${URL}/${id}/files`, "Bruksanvisning.pdf", "application/pdf", PDF);
    expect(manual.statusCode).toBe(201);
    expect(manual.json()).toEqual({
      id: expect.any(String),
      instrumentId: id,
      calibrationId: null,
      filename: "Bruksanvisning.pdf",
      contentType: "application/pdf",
      sizeBytes: PDF.length,
      sha256: expect.stringMatching(/^[0-9a-f]{64}$/),
      uploadedBy: expect.any(String),
      createdAt: expect.any(String),
    });
    const certificate = await client.upload(`${URL}/${id}/calibrations/${calibrationId}/files`, "Intyg.png", "image/png", PNG);
    expect(certificate.json()).toMatchObject({ calibrationId, filename: "Intyg.png" });
    const card = (await client.get(`${URL}/${id}`)).json();
    expect(card.files).toEqual([manual.json()]);
    expect(card.calibrations[0].files).toEqual([certificate.json()]);

    const download = await client.get(`${URL}/${id}/files/${certificate.json().id}`);
    expect(download.statusCode).toBe(200);
    expect(download.headers).toMatchObject({ "content-type": "image/png", "x-content-type-options": "nosniff" });
    expect(download.headers["content-disposition"]).toContain("inline");
    expect(download.rawPayload.equals(PNG)).toBe(true);

    // The certificate goes with its calibration, the manual stays.
    await client.delete(`${URL}/${id}/calibrations/${calibrationId}`);
    expect((await db.select({ filename: instrumentFiles.filename }).from(instrumentFiles)).map((f) => f.filename)).toEqual(["Bruksanvisning.pdf"]);
    expect((await client.delete(`${URL}/${id}/files/${manual.json().id}`)).statusCode).toBe(204);
    expectError(await client.get(`${URL}/${id}/files/${manual.json().id}`), 404, "instrument-file-not-found");
    const log = await db.select().from(auditLog).where(eq(auditLog.entityId, id)).orderBy(auditLog.createdAt);
    expect(log.map((e) => e.action)).toEqual(["created", "calibration_added", "file_added", "file_added", "calibration_deleted", "file_deleted"]);
    expect(log[4]!.detail).toMatchObject({ files: ["Intyg.png"] });
  });

  it("refuses other types, other bytes, too large files and another instrument's path", async () => {
    const client = await kvalitet();
    const { id } = (await client.post(URL, body())).json();
    const other = (await client.post(URL, body())).json();
    const { calibrationId } = (await client.post(`${URL}/${id}/calibrations`, { calibratedOn: today, result: "approved" })).json();
    expectError(await client.upload(`${URL}/${id}/files`, "a.txt", "text/plain", Buffer.from("hej")), 400, "invalid-instrument-file-type");
    expectError(await client.upload(`${URL}/${id}/files`, "a.pdf", "application/pdf", PNG), 400, "invalid-instrument-file-type");
    expectError(await client.upload(`${URL}/${id}/files`, "a.pdf", "application/pdf", Buffer.concat([PDF, Buffer.alloc(MAX_INSTRUMENT_FILE_BYTES)])), 400, "instrument-file-too-large");
    expectError(await client.upload(`${URL}/${other.id}/calibrations/${calibrationId}/files`, "a.pdf", "application/pdf", PDF), 404, "instrument-calibration-not-found");
    const file = (await client.upload(`${URL}/${id}/files`, "a.pdf", "application/pdf", PDF)).json();
    expectError(await client.get(`${URL}/${other.id}/files/${file.id}`), 404, "instrument-file-not-found");
    expectError(await client.delete(`${URL}/${other.id}/files/${file.id}`), 404, "instrument-file-not-found");
    expect(await db.select({ id: instrumentFiles.id }).from(instrumentFiles)).toEqual([{ id: file.id }]);
  });

  it("counts them under Lagringsutrymme and exports them", async () => {
    const admin = api(await cookieWith("admin", "Admin"));
    const { id } = (await admin.post(URL, body({ number: "SK/9" }))).json();
    await admin.upload(`${URL}/${id}/files`, "manual.pdf", "application/pdf", PDF);
    const storage = (await admin.get("/storage")).json();
    expect(storage.kinds.find((k: { key: string }) => k.key === "instrumentFiles")).toEqual({ key: "instrumentFiles", label: "Mätinstrument", count: 1, bytes: PDF.length });
    const zip = await admin.get("/storage/export");
    expect(zip.statusCode).toBe(200);
    // A number typed by hand can hold a slash: it is one folder, not two.
    expect(zip.rawPayload.includes(Buffer.from("Mätinstrument/SK/9"))).toBe(false);
    expect(zip.rawPayload.toString("utf8")).toMatch(/Mätinstrument\/SK.9\/manual\.pdf/);
  });
});

describe("permissions", () => {
  it("lets the office read, Kvalitet write, Personal & lön set the holder, and the workshop nothing", async () => {
    const quality = await kvalitet();
    const anna = await employee("101", "Anna Andersson");
    const { id } = (await quality.post(URL, body())).json();
    const { calibrationId } = (await quality.post(`${URL}/${id}/calibrations`, { calibratedOn: today, result: "approved" })).json();
    const file = (await quality.upload(`${URL}/${id}/files`, "manual.pdf", "application/pdf", PDF)).json();

    const reads = [URL, `${URL}/csv`, `${URL}/xlsx`, `${URL}/suggestions`, `${URL}/${id}`, `${URL}/${id}/files/${file.id}`];
    const edits = (c: Client) => [
      () => c.post(URL, body()),
      () => c.patch(`${URL}/${id}`, { note: "x" }),
      () => c.post(`${URL}/${id}/block`, { reason: "x" }),
      () => c.post(`${URL}/${id}/unblock`),
      () => c.post(`${URL}/${id}/retire`, { reason: "x" }),
      () => c.post(`${URL}/${id}/restore`),
      () => c.post(`${URL}/${id}/calibrations`, { calibratedOn: today, result: "approved" }),
      () => c.patch(`${URL}/${id}/calibrations/${calibrationId}`, { note: "x" }),
      () => c.delete(`${URL}/${id}/calibrations/${calibrationId}`),
      () => c.upload(`${URL}/${id}/files`, "a.pdf", "application/pdf", PDF),
      () => c.upload(`${URL}/${id}/calibrations/${calibrationId}/files`, "a.pdf", "application/pdf", PDF),
      () => c.delete(`${URL}/${id}/files/${file.id}`),
      () => c.delete(`${URL}/${id}`),
    ];
    const holder = (c: Client) => [
      () => c.post(`${URL}/${id}/assign`, { employeeId: anna.id }),
      () => c.get(`/employees/${anna.id}/measuring-instruments`),
      () => c.post(`${URL}/${id}/return`),
    ];
    const statuses = async (calls: (() => Promise<Answer>)[]) => {
      const result: number[] = [];
      for (const call of calls) result.push((await call()).statusCode);
      return result;
    };
    const all = (calls: unknown[], status: number) => calls.map(() => status);

    const personal = api(await cookieWith(["personal"], "Lon"));
    expect(await statuses(reads.map((url) => () => personal.get(url)))).toEqual(all(reads, 200));
    expect(await statuses(edits(personal))).toEqual(all(edits(personal), 403));
    expect(await statuses(holder(personal))).toEqual([200, 200, 200]);

    const office = api(await cookieWith(["inkop"], "Inkopare"));
    expect(await statuses(reads.map((url) => () => office.get(url)))).toEqual(all(reads, 200));
    expect(await statuses(edits(office))).toEqual(all(edits(office), 403));
    expect(await statuses(holder(office))).toEqual([403, 403, 403]);

    // The workshop: the terminal and the read-only TO card.
    const workshop = api(await cookieWith(["terminal", "tillverkningsorder_las"], "Verkstad"));
    expect(await statuses([...reads.map((url) => () => workshop.get(url)), ...edits(workshop), ...holder(workshop)])).toEqual(all([...reads, ...edits(workshop), ...holder(workshop)], 403));
    expect((await app.inject({ method: "GET", url: `/api/v1${URL}` })).statusCode).toBe(401);

    const reader = api(await cookieWith(["kvalitet", "personal"], "Revisor", true));
    expect(await statuses(reads.map((url) => () => reader.get(url)))).toEqual(all(reads, 200));
    expect((await reader.get(`/employees/${anna.id}/measuring-instruments`)).statusCode).toBe(200);
    for (const call of [...edits(reader), () => reader.post(`${URL}/${id}/assign`, { employeeId: anna.id }), () => reader.post(`${URL}/${id}/return`)]) {
      expectError(await call(), 403, "read-only-account");
    }
    expect((await quality.get(`${URL}/${id}`)).json()).toMatchObject({ note: null, holder: null, blockedOn: null, retiredOn: null });
  });
});

describe("the alert and its setting", () => {
  it("shows the instruments of status=attention under Kvalitet, with the window from the settings", async () => {
    const admin = api(await cookieWith("admin", "Admin"));
    const client = await kvalitet();
    const make = async (name: string, days: number) => {
      const { id } = (await client.post(URL, body({ name }))).json();
      await client.post(`${URL}/${id}/calibrations`, { calibratedOn: addDays(today, -200), result: "approved", nextDueOn: addDays(today, days) });
      return id as string;
    };
    const overdue = await make("Mikrometer", -1);
    const soon = await make("Djupmått", 30);
    const later = await make("Momentnyckel", 31);

    expect((await admin.get("/settings")).json().alertCalibrationDays).toBe(30);
    const group = async (c: Client) =>
      (await c.get("/alerts?kinds=instrument_calibration_due")).json().groups.find((g: { kind: string }) => g.kind === "instrument_calibration_due");
    const attention = async () => ((await client.get(`${URL}?status=attention`)).json().rows as { id: string }[]).map((r) => r.id).sort();
    const first = await group(client);
    expect(first).toMatchObject({ label: "Mätinstrument att kalibrera", area: "kvalitet", listHref: "/kvalitet/matinstrument?status=attention", severity: "red", count: 2, error: false });
    expect(first.items).toEqual([
      { key: overdue, severity: "red", href: `/kvalitet/matinstrument/${overdue}`, primary: "MI-1 Mikrometer", secondary: `Skulle ha kalibrerats ${addDays(today, -1)}`, date: addDays(today, -1) },
      { key: soon, severity: "yellow", href: `/kvalitet/matinstrument/${soon}`, primary: "MI-2 Djupmått", secondary: `Kalibreras senast ${addDays(today, 30)}`, date: addDays(today, 30) },
    ]);
    expect(await attention()).toEqual([overdue, soon].sort());

    // A wider window brings in the third — in the alert, the list and the card alike.
    expect((await admin.patch("/settings", { alertCalibrationDays: 31 })).json().alertCalibrationDays).toBe(31);
    expect((await group(client)).items.map((i: { key: string }) => i.key)).toEqual([overdue, soon, later]);
    expect(await attention()).toEqual([overdue, soon, later].sort());
    expect((await client.get(`${URL}/${later}`)).json().status).toBe("due_soon");

    await admin.patch("/settings", { alertCalibrationDays: 0 });
    expect((await group(client)).items.map((i: { key: string }) => i.key)).toEqual([overdue]);
    expect(await attention()).toEqual([overdue]);
    expect((await admin.patch("/settings", { alertCalibrationDays: 366 })).statusCode).toBe(400);
    expect((await admin.patch("/settings", { alertCalibrationDays: -1 })).statusCode).toBe(400);

    // Only Kvalitet (and admin) sees the kind.
    expect(await group(api(await cookieWith(["forsaljning", "personal"], "Saljare")))).toBeUndefined();
    expect((await group(admin)).count).toBe(1);
  });
});

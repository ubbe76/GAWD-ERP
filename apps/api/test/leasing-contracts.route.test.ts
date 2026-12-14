import type { InjectOptions } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { auditLog, db, leasingContractFiles, permissionGroups, systemSettings } from "@navet/db";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { addMonthsToDate } from "../src/modules/economy/service/year-end-calc.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { ALERT_LEASING_DAYS_KEY } from "../src/modules/system/service/alert-settings.js";
import { addDays, stockholmToday } from "../src/modules/system/service/delivery-days.js";
import { expectXlsxMatchesCsv } from "./helpers/read-xlsx.js";

// Leasingavtal through the real app: the routes and their response shapes
// (the web is built against them), the validation errors, the files, the
// export, the permissions (Ekonomi reads and writes; Endast läsning reads),
// the audit log, and the alert against the list's status=attention with the
// setting from PATCH /settings. All data made up.

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const PASSWORD = "correcthorsebattery";
const TRUNCATE = sql`TRUNCATE leasing_contracts, suppliers, user_settings, audit_log, users CASCADE`;
const RESET = async () => {
  await db.execute(TRUNCATE);
  await db.execute(sql`DELETE FROM permission_groups WHERE code LIKE 'LEA%'`);
  await db.execute(sql`UPDATE number_series SET next_number = 1 WHERE key = 'leasing_contract'`);
  await db.delete(systemSettings).where(eq(systemSettings.key, ALERT_LEASING_DAYS_KEY));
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

async function login(email: string) {
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  return `session=${res.cookies.find((c) => c.name === "session")!.value}`;
}

async function cookieWith(permissions: string[] | "admin", name: string, readOnly = false) {
  const email = `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`;
  if (permissions === "admin") {
    await authService.createUser({ email, password: PASSWORD, name, role: "admin" });
  } else {
    const [group] = await db
      .insert(permissionGroups)
      .values({ code: `LEA${crypto.randomUUID().slice(0, 6)}`, name, permissions })
      .returning();
    await authService.createUser({ email, password: PASSWORD, name, role: "user", permissionGroupId: group!.id, readOnly });
  }
  return login(email);
}

function api(cookie: string) {
  return {
    get: (url: string) => app.inject({ method: "GET", url: `/api/v1${url}`, headers: { cookie } }),
    post: (url: string, payload?: InjectOptions["payload"]) => app.inject({ method: "POST", url: `/api/v1${url}`, headers: { cookie }, payload }),
    patch: (url: string, payload?: InjectOptions["payload"]) => app.inject({ method: "PATCH", url: `/api/v1${url}`, headers: { cookie }, payload }),
    delete: (url: string) => app.inject({ method: "DELETE", url: `/api/v1${url}`, headers: { cookie } }),
    upload: (url: string, filename: string, contentType: string, content: Buffer) => {
      const boundary = `----lea${crypto.randomUUID()}`;
      const payload = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`),
        content,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
      return app.inject({ method: "POST", url: `/api/v1${url}`, headers: { cookie, "content-type": `multipart/form-data; boundary=${boundary}` }, payload });
    },
  };
}

const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(200, 0x20), Buffer.from("\n%%EOF\n")]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);

const today = stockholmToday();
// First day of this month — a start date whose payments fall on the 1st.
const monthStart = `${today.slice(0, 7)}-01`;
const body = (over: Record<string, unknown> = {}) => ({
  objectName: "Kantpress",
  objectType: "machine",
  startDate: addMonthsToDate(monthStart, -6),
  termMonths: 36,
  paymentAmount: 4500,
  ...over,
});

describe("the register's routes", () => {
  it("creates, reads, changes and deletes a contract", async () => {
    const ekonomi = api(await cookieWith(["ekonomi", "inkop"], "Ekonom"));
    const lessor = (await ekonomi.post("/suppliers", { name: "Exempel Finans AB" })).json();

    const created = await ekonomi.post("/leasing-contracts", body({ supplierId: lessor.id, residualValue: "25000", noticeMonths: 3, identifier: " KP-2291 " }));
    expect(created.statusCode).toBe(201);
    const contract = created.json();
    expect(contract).toMatchObject({
      contractNumber: "LE-1",
      objectName: "Kantpress",
      objectType: "machine",
      identifier: "KP-2291",
      supplierId: lessor.id,
      supplierName: "Exempel Finans AB",
      termMonths: 36,
      paymentInterval: "month",
      paymentAmount: 4500,
      firstPaymentAmount: null,
      residualValue: 25000,
      noticeMonths: 3,
      endDate: addDays(addMonthsToDate(body().startDate, 36), -1),
      noticeDate: addDays(addMonthsToDate(body().startDate, 33), -1),
      status: "active",
      perMonth: 4500,
      // Seven payments are due on or before today (six months back + this month's).
      remainingPayments: 29,
      remainingAmount: 130500,
      totalCost: 162000,
      paidAmount: 31500,
      files: [],
      recurring: null,
      warnings: [],
    });
    expect(contract.payments).toHaveLength(36);
    expect(typeof contract.createdAt).toBe("string");

    const read = await ekonomi.get(`/leasing-contracts/${contract.id}`);
    expect(read.statusCode).toBe(200);
    expect(read.json()).toEqual(contract);

    const patched = await ekonomi.patch(`/leasing-contracts/${contract.id}`, { paymentAmount: "5000", firstPaymentAmount: 20000, note: "Förhöjd första avgift" });
    expect(patched.statusCode).toBe(200);
    expect(patched.json()).toMatchObject({ paymentAmount: 5000, firstPaymentAmount: 20000, note: "Förhöjd första avgift", totalCost: 195000, remainingAmount: 145000 });

    const list = await ekonomi.get("/leasing-contracts");
    expect(list.statusCode).toBe(200);
    expect(list.json()).toMatchObject({
      total: 1,
      rows: [{ id: contract.id, contractNumber: "LE-1", supplierName: "Exempel Finans AB", status: "active", perMonth: 5000, remainingAmount: 145000, remainingPayments: 29, fileCount: 0 }],
      summary: { count: 1, perMonth: 5000, remainingAmount: 145000, residualValue: 25000 },
    });
    expect(list.json().rows[0].payments).toBeUndefined();

    expect((await ekonomi.delete(`/leasing-contracts/${contract.id}`)).statusCode).toBe(204);
    expect((await ekonomi.get(`/leasing-contracts/${contract.id}`)).statusCode).toBe(404);
    expect((await ekonomi.get("/leasing-contracts")).json()).toMatchObject({ total: 0, rows: [], summary: { count: 0, perMonth: 0, remainingAmount: 0, residualValue: 0 } });
  });

  it("answers the validation and reference errors with their codes", async () => {
    const ekonomi = api(await cookieWith(["ekonomi"], "Ekonom"));
    const invalid = async (payload: Record<string, unknown>, path: string) => {
      const res = await ekonomi.post("/leasing-contracts", payload);
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
      expect(res.json().code).toBe("validation-failed");
      expect(res.json().issues[0].path.join(".")).toBe(path);
    };
    await invalid(body({ objectName: "" }), "objectName");
    await invalid(body({ paymentAmount: "" }), "paymentAmount");
    await invalid(body({ paymentAmount: -1 }), "paymentAmount");
    await invalid(body({ termMonths: 361 }), "termMonths");
    await invalid(body({ termMonths: 35, paymentInterval: "quarter" }), "termMonths");
    await invalid(body({ termMonths: 12, noticeMonths: 12 }), "noticeMonths");
    await invalid(body({ startDate: "i morgon" }), "startDate");
    await invalid(body({ residualValue: 1e13 }), "residualValue");

    const unknownSupplier = await ekonomi.post("/leasing-contracts", body({ supplierId: crypto.randomUUID() }));
    expect(unknownSupplier.statusCode).toBe(404);
    expect(unknownSupplier.json().code).toBe("leasing-supplier-not-found");
    const unknownPost = await ekonomi.post("/leasing-contracts", body({ recurringVerificationId: crypto.randomUUID() }));
    expect(unknownPost.statusCode).toBe(404);
    expect(unknownPost.json().code).toBe("leasing-recurring-not-found");

    const contract = (await ekonomi.post("/leasing-contracts", body({ paymentInterval: "quarter" }))).json();
    expect(contract.contractNumber).toBe("LE-1");
    const merged = await ekonomi.patch(`/leasing-contracts/${contract.id}`, { termMonths: 35 });
    expect(merged.statusCode).toBe(400);
    expect(merged.json()).toMatchObject({ code: "invalid-leasing-contract", field: "termMonths" });
    expect((await ekonomi.patch(`/leasing-contracts/${contract.id}`, {})).statusCode).toBe(400);

    const missing = await ekonomi.get(`/leasing-contracts/${crypto.randomUUID()}`);
    expect(missing.statusCode).toBe(404);
    expect(missing.json().code).toBe("leasing-contract-not-found");
    // The id guard: not a uuid.
    const malformed = await ekonomi.get("/leasing-contracts/LE-1");
    expect(malformed.statusCode).toBe(400);
    expect(malformed.json().code).toBe("validation-failed");
    expect((await ekonomi.get("/leasing-contracts?status=sen")).statusCode).toBe(400);
  });

  it("ends and reopens a contract", async () => {
    const ekonomi = api(await cookieWith(["ekonomi"], "Ekonom"));
    const contract = (await ekonomi.post("/leasing-contracts", body())).json();

    expect((await ekonomi.post(`/leasing-contracts/${contract.id}/end`, { endedOn: today })).statusCode).toBe(400);
    const early = await ekonomi.post(`/leasing-contracts/${contract.id}/end`, { endedOn: addDays(contract.startDate, -1), outcome: "returned" });
    expect(early.statusCode).toBe(400);
    expect(early.json().code).toBe("invalid-leasing-end-date");
    const notEnded = await ekonomi.post(`/leasing-contracts/${contract.id}/reopen`);
    expect(notEnded.statusCode).toBe(409);
    expect(notEnded.json().code).toBe("leasing-contract-not-ended");

    const ended = await ekonomi.post(`/leasing-contracts/${contract.id}/end`, { endedOn: today, outcome: "bought_out" });
    expect(ended.statusCode).toBe(200);
    expect(ended.json()).toMatchObject({ status: "ended", endedOn: today, endOutcome: "bought_out", remainingAmount: 0, remainingPayments: 0 });
    const again = await ekonomi.post(`/leasing-contracts/${contract.id}/end`, { endedOn: today, outcome: "other" });
    expect(again.statusCode).toBe(409);
    expect(again.json().code).toBe("leasing-contract-already-ended");

    // Ended contracts are out of the default "open" filter and the summary.
    expect((await ekonomi.get("/leasing-contracts?status=open")).json()).toMatchObject({ total: 0, summary: { count: 0 } });
    expect((await ekonomi.get("/leasing-contracts?status=ended")).json().total).toBe(1);

    const reopened = await ekonomi.post(`/leasing-contracts/${contract.id}/reopen`);
    expect(reopened.statusCode).toBe(200);
    expect(reopened.json()).toMatchObject({ status: "active", endedOn: null, endOutcome: null, remainingPayments: 29 });
  });

  it("exports the list as CSV and Excel", async () => {
    const ekonomi = api(await cookieWith(["ekonomi", "inkop"], "Ekonom"));
    const lessor = (await ekonomi.post("/suppliers", { name: "Exempel Finans AB" })).json();
    await ekonomi.post("/leasing-contracts", body({ supplierId: lessor.id, residualValue: 25000, identifier: "00123" }));
    await ekonomi.post("/leasing-contracts", body({ objectName: "Skåpbil", objectType: "vehicle", paymentInterval: "quarter", paymentAmount: 9000 }));

    const csv = await ekonomi.get("/leasing-contracts/csv?objectType=machine");
    expect(csv.statusCode).toBe(200);
    expect(csv.headers["content-disposition"]).toContain(`leasingavtal-${today}.csv`);
    const lines = csv.body.replace(/^﻿/, "").trim().split(/\r?\n/);
    expect(lines[0]).toBe(
      "Nummer;Objekt;Typ;Reg.-/serienummer;Leasegivare;Leasegivarens avtalsnummer;Startdatum;Avtalstid (månader);Slutdatum;Sista dag att säga upp;Per månad;Kvar att betala;Restvärde;Status"
    );
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("LE-1;Kantpress;Maskin;");
    expect(lines[1]).toContain(";Exempel Finans AB;");
    expect(lines[1]).toContain(";4500,00;130500,00;25000,00;Aktivt");
    const all = await ekonomi.get("/leasing-contracts/csv");
    const xlsx = await ekonomi.get("/leasing-contracts/xlsx");
    expect(xlsx.statusCode).toBe(200);
    expect(xlsx.headers["content-disposition"]).toContain(`leasingavtal-${today}.xlsx`);
    const cells = await expectXlsxMatchesCsv(xlsx.rawPayload, all.body);
    expect(cells).toHaveLength(3);
  });
});

describe("the contract as a file", () => {
  it("uploads, lists, downloads and removes files, and logs it", async () => {
    const ekonomi = api(await cookieWith(["ekonomi"], "Ekonom"));
    const contract = (await ekonomi.post("/leasing-contracts", body())).json();
    const base = `/leasing-contracts/${contract.id}/files`;

    const uploaded = await ekonomi.upload(base, "Leasingavtal kantpress.pdf", "application/pdf", PDF);
    expect(uploaded.statusCode).toBe(201);
    const file = uploaded.json();
    expect(file).toMatchObject({ contractId: contract.id, filename: "Leasingavtal kantpress.pdf", contentType: "application/pdf", sizeBytes: PDF.length });
    expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(file.data).toBeUndefined();
    expect((await ekonomi.upload(base, "bilaga.png", "image/png", PNG)).statusCode).toBe(201);

    const listed = await ekonomi.get(base);
    expect(listed.statusCode).toBe(200);
    expect(listed.json().map((f: { filename: string }) => f.filename)).toEqual(["Leasingavtal kantpress.pdf", "bilaga.png"]);
    expect(listed.json()[0].data).toBeUndefined();
    const detail = (await ekonomi.get(`/leasing-contracts/${contract.id}`)).json();
    expect(detail.files).toEqual(listed.json());
    expect((await ekonomi.get("/leasing-contracts")).json().rows[0].fileCount).toBe(2);

    const download = await ekonomi.get(`${base}/${file.id}`);
    expect(download.statusCode).toBe(200);
    expect(download.headers["content-type"]).toBe("application/pdf");
    expect(download.headers["content-disposition"]).toContain("inline");
    expect(download.headers["x-content-type-options"]).toBe("nosniff");
    expect(download.rawPayload.equals(PDF)).toBe(true);

    // A type that is not allowed, and a file whose bytes are not what it says.
    const text = await ekonomi.upload(base, "avtal.txt", "text/plain", Buffer.from("hej"));
    expect(text.statusCode).toBe(400);
    expect(text.json().code).toBe("invalid-leasing-contract-file-type");
    const fake = await ekonomi.upload(base, "avtal.pdf", "application/pdf", PNG);
    expect(fake.statusCode).toBe(400);
    expect(fake.json().code).toBe("invalid-leasing-contract-file-type");
    const noFile = await app.inject({ method: "POST", url: `/api/v1${base}`, headers: { cookie: await cookieWith(["ekonomi"], "Tom"), "content-type": "multipart/form-data; boundary=x" }, payload: "--x--\r\n" });
    expect(noFile.statusCode).toBe(400);

    // Another contract's path does not reach the file.
    const other = (await ekonomi.post("/leasing-contracts", body({ objectName: "Truck" }))).json();
    expect((await ekonomi.get(`/leasing-contracts/${other.id}/files/${file.id}`)).statusCode).toBe(404);
    const wrongOwner = await ekonomi.delete(`/leasing-contracts/${other.id}/files/${file.id}`);
    expect(wrongOwner.statusCode).toBe(404);
    expect(wrongOwner.json().code).toBe("leasing-contract-file-not-found");
    expect((await ekonomi.get(`/leasing-contracts/${crypto.randomUUID()}/files`)).statusCode).toBe(404);

    expect((await ekonomi.delete(`${base}/${file.id}`)).statusCode).toBe(204);
    expect((await ekonomi.get(`${base}/${file.id}`)).statusCode).toBe(404);
    expect((await ekonomi.get(base)).json().map((f: { filename: string }) => f.filename)).toEqual(["bilaga.png"]);

    const log = await db.select().from(auditLog).where(eq(auditLog.entityId, "LE-1")).orderBy(auditLog.createdAt);
    expect(log.map((e) => [e.entityType, e.action])).toEqual([
      ["leasing_contract", "created"],
      ["leasing_contract", "file_added"],
      ["leasing_contract", "file_added"],
      ["leasing_contract", "file_deleted"],
    ]);
    expect(log[3]!.detail).toMatchObject({ fileId: file.id, filename: "Leasingavtal kantpress.pdf", sha256: file.sha256 });
    expect(log.every((e) => e.userId !== null)).toBe(true);

    // The files go with the contract.
    expect((await ekonomi.delete(`/leasing-contracts/${contract.id}`)).statusCode).toBe(204);
    expect(await db.select({ id: leasingContractFiles.id }).from(leasingContractFiles)).toEqual([]);
    const deleted = await db.select().from(auditLog).where(eq(auditLog.action, "deleted"));
    expect(deleted[0]!.detail).toMatchObject({ objectName: "Kantpress", files: ["bilaga.png"] });
  });

  it("counts the files under Lagringsutrymme and exports them", async () => {
    const admin = api(await cookieWith("admin", "Admin"));
    const contract = (await admin.post("/leasing-contracts", body())).json();
    await admin.upload(`/leasing-contracts/${contract.id}/files`, "avtal.pdf", "application/pdf", PDF);
    const storage = (await admin.get("/storage")).json();
    expect(storage.kinds.find((k: { key: string }) => k.key === "leasingContractFiles")).toEqual({
      key: "leasingContractFiles",
      label: "Leasingavtal",
      count: 1,
      bytes: PDF.length,
    });
    const zip = await admin.get("/storage/export");
    expect(zip.statusCode).toBe(200);
    expect(zip.rawPayload.includes(Buffer.from("Leasingavtal/LE-1/avtal.pdf"))).toBe(true);
  });
});

describe("permissions", () => {
  it("lets Ekonomi read and write, refuses the other menus, and lets Endast läsning read only", async () => {
    const ekonomi = api(await cookieWith(["ekonomi"], "Ekonom"));
    const contract = (await ekonomi.post("/leasing-contracts", body())).json();
    const file = (await ekonomi.upload(`/leasing-contracts/${contract.id}/files`, "avtal.pdf", "application/pdf", PDF)).json();

    const others = api(await cookieWith(["inkop", "forsaljning", "tillverkning", "lager", "kvalitet", "personal", "artiklar", "rapporter"], "Kontor"));
    for (const url of ["/leasing-contracts", "/leasing-contracts/csv", "/leasing-contracts/xlsx", "/leasing-contracts/recurring-options", `/leasing-contracts/${contract.id}`, `/leasing-contracts/${contract.id}/files`, `/leasing-contracts/${contract.id}/files/${file.id}`]) {
      expect((await others.get(url)).statusCode, url).toBe(403);
    }
    expect((await others.post("/leasing-contracts", body())).statusCode).toBe(403);
    expect((await others.patch(`/leasing-contracts/${contract.id}`, { note: "x" })).statusCode).toBe(403);
    expect((await others.post(`/leasing-contracts/${contract.id}/end`, { endedOn: today, outcome: "other" })).statusCode).toBe(403);
    expect((await others.delete(`/leasing-contracts/${contract.id}/files/${file.id}`)).statusCode).toBe(403);
    expect((await others.delete(`/leasing-contracts/${contract.id}`)).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/api/v1/leasing-contracts" })).statusCode).toBe(401);

    const reader = api(await cookieWith(["ekonomi"], "Revisor", true));
    expect((await reader.get("/leasing-contracts")).statusCode).toBe(200);
    expect((await reader.get(`/leasing-contracts/${contract.id}`)).statusCode).toBe(200);
    expect((await reader.get(`/leasing-contracts/${contract.id}/files/${file.id}`)).statusCode).toBe(200);
    expect((await reader.get("/leasing-contracts/recurring-options")).json()).toEqual([]);
    for (const res of [
      await reader.post("/leasing-contracts", body()),
      await reader.patch(`/leasing-contracts/${contract.id}`, { note: "x" }),
      await reader.post(`/leasing-contracts/${contract.id}/end`, { endedOn: today, outcome: "other" }),
      await reader.post(`/leasing-contracts/${contract.id}/reopen`),
      await reader.upload(`/leasing-contracts/${contract.id}/files`, "avtal.pdf", "application/pdf", PDF),
      await reader.delete(`/leasing-contracts/${contract.id}/files/${file.id}`),
      await reader.delete(`/leasing-contracts/${contract.id}`),
    ]) {
      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe("read-only-account");
    }
  });
});

describe("the alert and its setting", () => {
  it("shows the contracts of status=attention under Ekonomi, with the window from the settings", async () => {
    const admin = api(await cookieWith("admin", "Admin"));
    const ekonomi = api(await cookieWith(["ekonomi"], "Ekonom"));
    // Ends in 20 days; ended yesterday; ends in 200 days with a notice day in ~110 days; far away.
    const endingIn = (days: number, termMonths: number) => addMonthsToDate(addDays(today, days + 1), -termMonths);
    const soon = (await ekonomi.post("/leasing-contracts", body({ objectName: "Skåpbil", startDate: endingIn(20, 12), termMonths: 12 }))).json();
    const past = (await ekonomi.post("/leasing-contracts", body({ objectName: "Kompressor", startDate: endingIn(-1, 12), termMonths: 12 }))).json();
    const notice = (await ekonomi.post("/leasing-contracts", body({ objectName: "Truck", startDate: endingIn(200, 12), termMonths: 12, noticeMonths: 3 }))).json();
    await ekonomi.post("/leasing-contracts", body({ objectName: "Kantpress", startDate: today, termMonths: 60 }));
    const ended = (await ekonomi.post("/leasing-contracts", body({ objectName: "Gammal bil", startDate: endingIn(-30, 12), termMonths: 12 }))).json();
    await ekonomi.post(`/leasing-contracts/${ended.id}/end`, { endedOn: ended.endDate, outcome: "returned" });
    // The clamping can move a generated end date a day or two; the test reads the status the API gives.
    expect(soon.status).toBe("expiring");
    expect(past.status).toBe("expired");
    expect(notice.status).toBe("active");

    expect((await admin.get("/settings")).json().alertLeasingDays).toBe(30);
    const group = async (client: ReturnType<typeof api>) =>
      (await client.get("/alerts?kinds=leasing_contract_due")).json().groups.find((g: { kind: string }) => g.kind === "leasing_contract_due");
    const attentionIds = async () => ((await ekonomi.get("/leasing-contracts?status=attention")).json().rows as { id: string }[]).map((r) => r.id).sort();

    const first = await group(ekonomi);
    expect(first).toMatchObject({ label: "Leasingavtal att säga upp eller avsluta", area: "ekonomi", listHref: "/ekonomi/leasingavtal?status=attention", severity: "red", count: 2, error: false });
    expect(first.items.map((i: { key: string }) => i.key).sort()).toEqual(await attentionIds());
    expect(first.items).toEqual([
      { key: past.id, severity: "red", href: `/ekonomi/leasingavtal/${past.id}`, primary: "LE-2 Kompressor", secondary: `Löpte ut ${past.endDate} — avsluta eller förläng avtalet`, date: past.endDate },
      { key: soon.id, severity: "yellow", href: `/ekonomi/leasingavtal/${soon.id}`, primary: "LE-1 Skåpbil", secondary: `Löper ut ${soon.endDate}`, date: soon.endDate },
    ]);

    // A wider window brings in the truck's notice day — in the alert and in the list alike.
    const saved = await admin.patch("/settings", { alertLeasingDays: 150 });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().alertLeasingDays).toBe(150);
    const wide = await group(ekonomi);
    expect(wide.items.map((i: { key: string }) => i.key).sort()).toEqual(await attentionIds());
    expect(wide.items.find((i: { key: string }) => i.key === notice.id)).toMatchObject({ severity: "yellow", secondary: `Sista dag att säga upp ${notice.noticeDate}`, date: notice.noticeDate });
    expect((await ekonomi.get(`/leasing-contracts/${notice.id}`)).json().status).toBe("expiring");

    // 0 days: only what has passed (or happens today).
    await admin.patch("/settings", { alertLeasingDays: 0 });
    expect((await group(ekonomi)).items.map((i: { key: string }) => i.key)).toEqual([past.id]);
    expect((await admin.patch("/settings", { alertLeasingDays: 366 })).statusCode).toBe(400);
    expect((await admin.patch("/settings", { alertLeasingDays: -1 })).statusCode).toBe(400);

    // Only Ekonomi (and admin) sees the kind.
    const sales = api(await cookieWith(["forsaljning", "inkop"], "Saljare"));
    expect(await group(sales)).toBeUndefined();
    expect((await group(admin)).count).toBe(1);
  });
});

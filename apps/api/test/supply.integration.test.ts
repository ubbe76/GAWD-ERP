import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
import {
  articleSuppliers,
  auditLog,
  db,
  manufacturingOrders,
  moOperations,
  permissionGroups,
  purchaseOrderRows,
  purchaseOrders,
  salesOrders,
  suppliers,
} from "@navet/db";
import { createArticleSchema, createWorkCenterSchema, type CreateSupplyInput } from "@navet/shared";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { createManufacturingRepository } from "../src/modules/manufacturing/repository/manufacturing.repository.js";
import { createManufacturingService } from "../src/modules/manufacturing/service/manufacturing.service.js";
import type { SupplyPreview } from "../src/modules/planning/service/supply.js";
import { mondayOf } from "../src/modules/planning/service/capacity-calc.js";
import type { CreateSupplyResult } from "../src/modules/planning/service/planning.service.js";
import { testArticleService, testDocumentPdfService } from "./helpers/services.js";
import { parsed } from "./helpers/parsed.js";
import { unwiredSalesOrderLinks } from "./helpers/unwired.js";

// Order på det som saknas (KO → TO → inköp, etapp 1) against the real app: the
// preview (GET /sales-orders/:id/supply) and the ONE transaction (POST) — the
// TOs of the reservation, the bought rows per supplier on a new draft or the
// supplier's oldest open draft, the lego row on the new TO's operation, the
// KO date, the refill of a lagerstyrd article through Skapa ordrar, the 409
// with the fresh preview, and who may do what.

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const mfgService = createManufacturingService(createManufacturingRepository(db), testDocumentPdfService, testArticleService, unwiredSalesOrderLinks);

const TRUNCATE = sql`TRUNCATE audit_log, purchase_receipts, purchase_order_rows, purchase_orders, article_suppliers, suppliers,
  mo_operation_plan_days, mo_material_consumptions, mo_operation_scrap, mo_operations, manufacturing_orders, routing_operations,
  work_centers, production_groups, sales_order_rows, sales_orders, customers, stock_transactions, stock_locations, warehouses,
  bom_components, articles, user_settings, users CASCADE`;
const DELETE_GROUPS = sql`DELETE FROM permission_groups WHERE code LIKE 'SU%'`;
const PASSWORD = "correcthorsebattery";

let app: ReturnType<typeof buildApp>;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
});
beforeEach(async () => {
  await db.execute(TRUNCATE);
  await db.execute(DELETE_GROUPS);
});
afterAll(async () => {
  await app.close();
  await db.execute(TRUNCATE);
  await db.execute(DELETE_GROUPS);
});

async function session(permissions: string[] | null, opts: { role?: "user" | "admin"; readOnly?: boolean } = {}) {
  let permissionGroupId: string | null = null;
  if (permissions) {
    const [g] = await db
      .insert(permissionGroups)
      .values({ code: `SU${crypto.randomUUID().slice(0, 6)}`, name: "T", permissions })
      .returning();
    permissionGroupId = g!.id;
  }
  const email = `su-${crypto.randomUUID()}@example.com`;
  const user = await authService.createUser({
    email,
    password: PASSWORD,
    name: "P",
    role: opts.role ?? "user",
    permissionGroupId,
    readOnly: opts.readOnly ?? false,
  });
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  return { user, cookie: `session=${res.cookies.find((c) => c.name === "session")!.value}` };
}

async function makeSupplier(name: string) {
  const [row] = await db.insert(suppliers).values({ supplierNumber: `L${crypto.randomUUID().slice(0, 8)}`, name }).returning();
  return row!;
}

async function makeArticle(articleNumber: string, type: "purchased" | "manufactured", extra: Record<string, unknown> = {}) {
  return testArticleService.createArticle(parsed(createArticleSchema, { articleNumber, name: `Artikel ${articleNumber}`, type, active: true, ...extra }));
}

// A product P (Op 10 on a machine with 8 h a day, Op 20 lego at Lackeriet)
// made of a semi-finished part H (made, needs plate), plate PL (bought) and
// a lagerstyrd screw LS; a handelsvara K bought as it is. A kundorder:
// 5 × P and 3 × K. Plåtgrossisten is PL's, LS's and K's primary supplier.
async function world() {
  const admin = await session(null, { role: "admin" });
  const plåt = await makeSupplier("Plåtgrossisten AB");
  const lack = await makeSupplier("Lackeriet AB");
  const machine = await mfgService.createWorkCenter(parsed(createWorkCenterSchema, { code: "100", name: "Kant", type: "machine", hoursPerDay: 8, active: true }));
  const lego = await mfgService.createWorkCenter(
    parsed(createWorkCenterSchema, { code: "900", name: "Lack", type: "subcontract", supplierId: lack.id, leadTimeDays: 2, active: true })
  );
  const pl = await makeArticle("PL-1", "purchased");
  const ls = await makeArticle("LS-1", "purchased", { stockControlled: true, safetyStock: 10 });
  const k = await makeArticle("K-1", "purchased");
  const h = await makeArticle("H-1", "manufactured");
  const p = await makeArticle("P-1", "manufactured");
  await db.insert(articleSuppliers).values([
    { articleId: pl.id, supplierId: plåt.id, price: "10", isPrimary: true, leadTimeDays: 3 },
    { articleId: ls.id, supplierId: plåt.id, price: "1", isPrimary: true, leadTimeDays: 3 },
    { articleId: k.id, supplierId: plåt.id, price: "50", isPrimary: true, leadTimeDays: 3 },
  ]);
  await testArticleService.addBomComponent(h.id, { componentArticleId: pl.id, quantity: 1 });
  await testArticleService.addBomComponent(p.id, { componentArticleId: h.id, quantity: 1 });
  await testArticleService.addBomComponent(p.id, { componentArticleId: pl.id, quantity: 2 });
  await testArticleService.addBomComponent(p.id, { componentArticleId: ls.id, quantity: 4 });
  await mfgService.createRoutingOperation(h.id, { sequenceNo: 10, workCenterId: machine.id, setupTime: 0, runTimePerUnit: 30 });
  await mfgService.createRoutingOperation(p.id, { sequenceNo: 10, workCenterId: machine.id, setupTime: 0, runTimePerUnit: 60 });
  await mfgService.createRoutingOperation(p.id, {
    sequenceNo: 20,
    workCenterId: lego.id,
    setupTime: 0,
    runTimePerUnit: 0,
    setupPrice: 500,
    unitPrice: 100,
  });
  const customer = await inject(admin.cookie, "POST", "/api/v1/customers", { name: "Kund AB", active: true });
  expect(customer.statusCode).toBe(201);
  const order = await inject(admin.cookie, "POST", "/api/v1/quotes", {
    customerId: customer.json().id,
    confirm: true,
    rows: [
      { articleId: p.id, quantity: 5, unitPrice: 1000 },
      { articleId: k.id, quantity: 3, unitPrice: 100 },
    ],
  });
  expect(order.statusCode).toBe(201);
  const body = order.json() as { order: { id: string; orderNumber: string; customerId: string }; rows: { id: string; articleId: string }[] };
  const ko = { id: body.order.id, orderNumber: body.order.orderNumber, customerId: body.order.customerId, rows: body.rows };
  return { admin, plåt, lack, machine, lego, pl, ls, k, h, p, ko };
}

function inject(cookie: string, method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) {
  return app.inject({ method, url, headers: { cookie }, ...(payload !== undefined ? { payload: payload as object } : {}) });
}

async function preview(cookie: string, koId: string, query = ""): Promise<SupplyPreview> {
  // The refills are read from the behovsberäkning's minute cache (the app's
  // own, shared by the tests): computed anew, like Uppdatera in the list.
  if (query.includes("withRefills")) await inject(cookie, "GET", "/api/v1/planning/requirements?refresh=true&limit=1");
  const res = await inject(cookie, "GET", `/api/v1/sales-orders/${koId}/supply${query}`);
  expect(res.statusCode).toBe(200);
  return res.json();
}

function create(cookie: string, koId: string, shown: SupplyPreview, extra: Partial<CreateSupplyInput> = {}) {
  return inject(cookie, "POST", `/api/v1/sales-orders/${koId}/supply`, { expected: shown.expected, ...extra });
}

describe("Order på det som saknas — the preview", () => {
  it("groups what the order lacks: the TO tree, the bought lines per supplier, the lego operation, the lagerstyrd screw", async () => {
    const w = await world();
    const shown = await preview(w.admin.cookie, w.ko.id);
    expect(shown.orderNumber).toBe(w.ko.orderNumber);
    expect(shown.manufacture.map((m) => [m.articleNumber, m.level, m.quantity])).toEqual([
      ["H-1", 2, 5],
      ["P-1", 1, 5],
    ]);
    expect(shown.rows.map((r) => [r.articleNumber, r.supply])).toEqual([
      ["P-1", "make"],
      ["K-1", "buy"],
    ]);
    // One new draft at Plåtgrossisten (H's plate, P's plate, the
    // handelsvara), one at Lackeriet for P's Op 20.
    const [purchase, lego] = shown.groups;
    expect([purchase!.kind, purchase!.supplierName, purchase!.target]).toEqual(["purchase", "Plåtgrossisten AB", null]);
    expect(purchase!.lines.map((l) => [l.articleNumber, l.quantity]).sort()).toEqual([
      ["K-1", 3],
      ["PL-1", 10],
      ["PL-1", 5],
    ]);
    expect([lego!.kind, lego!.supplierName, lego!.lines.map((l) => [l.articleNumber, l.sequenceNo, l.quantity])]).toEqual([
      "subcontract",
      "Lackeriet AB",
      [["P-1", 20, 5]],
    ]);
    // Every bought line has its need and an IO date.
    for (const line of purchase!.lines) {
      expect(line.needDate).not.toBeNull();
      expect(line.deliveryDate).not.toBeNull();
    }
    // The lagerstyrd screw is the behovsberäkning's: shown, never bought here.
    expect(shown.stock.map((s) => [s.articleNumber, s.type, s.shortQuantity, s.refills])).toEqual([["LS-1", "purchased", 20, null]]);
    expect(shown.counts).toEqual({ manufacturingOrders: 2, purchaseOrders: 2, lines: 4 });
    expect(shown.expected.targets.map((t) => [t.kind, t.purchaseOrderId])).toEqual([
      ["purchase", null],
      ["subcontract", null],
    ]);
    // With refills: the behovsberäkning's own proposal for the screw.
    const withRefills = await preview(w.admin.cookie, w.ko.id, "?withRefills=true");
    const refills = withRefills.stock[0]!.refills!;
    expect(refills.length).toBeGreaterThan(0);
    expect(refills.every((r) => r.kind === "purchase" && r.key.startsWith(`purchase:${w.ls.id}:`))).toBe(true);
  });
});

describe("Order på det som saknas — the one transaction", () => {
  it("makes the TOs on the check's days, buys on new drafts (prices, lego row on the new operation), sets the date and logs it", async () => {
    const w = await world();
    const shown = await preview(w.admin.cookie, w.ko.id);
    const res = await create(w.admin.cookie, w.ko.id, shown, { setDeliveryDate: true });
    expect(res.statusCode).toBe(201);
    const result = res.json() as CreateSupplyResult;
    expect(result.manufacturingOrders.map((m) => [m.articleNumber, m.level, m.quantity, m.salesOrderRowId])).toEqual([
      ["H-1", 2, 5, null],
      ["P-1", 1, 5, w.ko.rows[0]!.id],
    ]);
    expect(result.deliveryDate).toBe(shown.deliveryDate);
    expect(result.refill).toBeNull();

    // The TOs: released, locked on their days, the KO in production with the date.
    const mos = await db.select().from(manufacturingOrders);
    expect(mos.every((mo) => mo.status === "released")).toBe(true);
    const ops = await db.select().from(moOperations).where(inArray(moOperations.manufacturingOrderId, mos.map((m) => m.id)));
    expect(ops.filter((o) => o.plannedStartDate !== null).every((o) => o.planLocked)).toBe(true);
    const [ko] = await db.select().from(salesOrders).where(eq(salesOrders.id, w.ko.id));
    expect([ko!.status, ko!.expectedDeliveryDate]).toEqual(["in_production", shown.deliveryDate]);

    // The IOs: two new drafts, catalog prices, the lego row on P's Op 20.
    expect(result.purchaseOrders.map((o) => [o.supplierName, o.kind, o.created, o.rowCount])).toEqual([
      ["Plåtgrossisten AB", "purchase", true, 3],
      ["Lackeriet AB", "subcontract", true, 1],
    ]);
    const ios = await db.select().from(purchaseOrders);
    expect(ios.every((o) => o.status === "draft")).toBe(true);
    const rows = await db.select().from(purchaseOrderRows);
    const pMo = mos.find((m) => m.articleId === w.p.id)!;
    const op20 = ops.find((o) => o.manufacturingOrderId === pMo.id && o.sequenceNo === 20)!;
    const legoRow = rows.find((r) => r.moOperationId !== null)!;
    expect([legoRow.moOperationId, Number(legoRow.quantityOrdered), Number(legoRow.unitPrice), Number(legoRow.setupPrice)]).toEqual([op20.id, 5, 100, 500]);
    const bought = rows.filter((r) => r.moOperationId === null).map((r) => [r.articleId, Number(r.quantityOrdered), Number(r.unitPrice)]);
    expect(bought.sort()).toEqual(
      [
        [w.k.id, 3, 50],
        [w.pl.id, 10, 10],
        [w.pl.id, 5, 10],
      ].sort()
    );

    // The händelselogg: the KO's entry names what was made and bought.
    const [entry] = await db.select().from(auditLog).where(eq(auditLog.action, "supply_created"));
    expect(entry!.entityId).toBe(w.ko.orderNumber);
    const detail = entry!.detail as { manufacturingOrders: string; purchaseOrders: string };
    expect(detail.manufacturingOrders.split(", ")).toEqual(result.manufacturingOrders.map((m) => m.orderNumber));

    // Done: nothing left to make or buy for the order (the screw is lagerstyrt).
    const after = await preview(w.admin.cookie, w.ko.id);
    expect([after.manufacture.length, after.groups.length]).toEqual([0, 0]);
    const again = await create(w.admin.cookie, w.ko.id, after);
    expect([again.statusCode, again.json().code]).toEqual([409, "nothing-to-supply"]);
  });

  it("puts the rows on the supplier's oldest open draft (purchase and lego apart) and leaves the plan unlocked on request", async () => {
    const w = await world();
    // An older purchase draft, a newer one, and a lego draft — none of them
    // Lackeriet's purchase.
    const older = await inject(w.admin.cookie, "POST", "/api/v1/purchase-orders", { supplierId: w.plåt.id });
    const newer = await inject(w.admin.cookie, "POST", "/api/v1/purchase-orders", { supplierId: w.plåt.id });
    expect([older.statusCode, newer.statusCode]).toEqual([201, 201]);
    const shown = await preview(w.admin.cookie, w.ko.id);
    const purchase = shown.groups.find((g) => g.kind === "purchase")!;
    expect(purchase.target?.orderNumber).toBe(older.json().orderNumber);
    const res = await create(w.admin.cookie, w.ko.id, shown, { lockPlans: false });
    expect(res.statusCode).toBe(201);
    const result = res.json() as CreateSupplyResult;
    expect(result.purchaseOrders.find((o) => o.kind === "purchase")).toMatchObject({ id: older.json().id, created: false, rowCount: 3 });
    const [olderRow] = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, older.json().id));
    expect(olderRow!.revision).toBe(older.json().revision + 1);
    expect((await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.purchaseOrderId, newer.json().id))).length).toBe(0);
    // lockPlans: false — Planera may move the new TOs.
    const ops = await db.select().from(moOperations);
    expect(ops.some((o) => o.planLocked)).toBe(false);
  });

  it("keeps the order's date (Sätt orderns leveransdatum off): the verdict in the preview, the TOs dated against the date", async () => {
    const w = await world();
    const earliest = (await preview(w.admin.cookie, w.ko.id)).deliveryDate!;
    // Four weeks after the earliest: the same weekday, a working day.
    const promised = new Date(Date.parse(`${earliest}T00:00:00Z`) + 28 * 86_400_000).toISOString().slice(0, 10);
    await db.update(salesOrders).set({ expectedDeliveryDate: promised }).where(eq(salesOrders.id, w.ko.id));
    const shown = await preview(w.admin.cookie, w.ko.id);
    expect(shown.promise).toMatchObject({ date: promised, holds: true });
    const res = await create(w.admin.cookie, w.ko.id, shown, { lockPlans: false });
    expect(res.statusCode).toBe(201);
    const mos = await db.select().from(manufacturingOrders);
    const pMo = mos.find((m) => m.articleId === w.p.id)!;
    const hMo = mos.find((m) => m.articleId === w.h.id)!;
    // P finishes on the row's ship date (no transit: the date itself), H
    // before P starts — both well after the check's ready days.
    expect(pMo.dueDate).toBe(promised);
    const hReady = shown.manufacture.find((m) => m.articleId === w.h.id)!.readyDate;
    expect(hMo.dueDate! > hReady && hMo.dueDate! < promised).toBe(true);
    const [ko] = await db.select().from(salesOrders).where(eq(salesOrders.id, w.ko.id));
    expect(ko!.expectedDeliveryDate).toBe(promised);
  });

  it("409 supply-changed with the fresh preview when the outcome moved — nothing written", async () => {
    const w = await world();
    const shown = await preview(w.admin.cookie, w.ko.id);
    // A draft appears at Plåtgrossisten: the rows would go on it instead.
    const draft = await inject(w.admin.cookie, "POST", "/api/v1/purchase-orders", { supplierId: w.plåt.id });
    const res = await create(w.admin.cookie, w.ko.id, shown);
    expect([res.statusCode, res.json().code]).toEqual([409, "supply-changed"]);
    const fresh = res.json().result as SupplyPreview;
    expect(fresh.groups.find((g) => g.kind === "purchase")!.target?.purchaseOrderId).toBe(draft.json().id);
    expect(await db.select().from(manufacturingOrders)).toEqual([]);
    expect(await db.select().from(purchaseOrderRows)).toEqual([]);
    // The fresh preview goes through.
    expect((await create(w.admin.cookie, w.ko.id, fresh)).statusCode).toBe(201);
  });

  it("makes the lagerstyrd refill through Skapa ordrar after the commit", async () => {
    const w = await world();
    const shown = await preview(w.admin.cookie, w.ko.id, "?withRefills=true");
    // The safety stock (10, now) and the order's own need (4 × 5).
    const shownTotal = shown.stock[0]!.refills!.reduce((sum, r) => sum + r.quantity, 0);
    expect(shownTotal).toBe(30);
    const res = await create(w.admin.cookie, w.ko.id, shown, { refills: [{ articleId: w.ls.id, kind: "purchase" }] });
    expect(res.statusCode).toBe(201);
    const result = res.json() as CreateSupplyResult;
    expect(result.refill!.errors).toEqual([]);
    expect(result.refill!.notNeeded).toEqual([]);
    expect(result.refill!.purchaseOrders).toHaveLength(1);
    // The article is what was ticked: all of its proposals, as they are once
    // the TOs exist.
    const lsRows = await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, w.ls.id));
    expect(lsRows.reduce((sum, r) => sum + Number(r.quantityOrdered), 0)).toBe(30);
  });
});

// Påfyllnaden följer den nya tillverkningsordern (2026-12-13). A product R
// made of a lagerstyrd bought part C (no safety stock: only the order's own
// need), promised eight weeks after the earliest day. Before the TO exists
// C's need is the cascade of R's proposal, dated backwards from the promise;
// after, it is the TO's material on the TO's locked start — weeks earlier,
// so the proposal the dialog showed has another key.
async function refillWorld() {
  const w = await world();
  const c = await makeArticle("C-1", "purchased", { stockControlled: true });
  const r = await makeArticle("R-1", "manufactured");
  await db.insert(articleSuppliers).values({ articleId: c.id, supplierId: w.plåt.id, price: "2", isPrimary: true, leadTimeDays: 1 });
  await testArticleService.addBomComponent(r.id, { componentArticleId: c.id, quantity: 3 });
  await mfgService.createRoutingOperation(r.id, { sequenceNo: 10, workCenterId: w.machine.id, setupTime: 0, runTimePerUnit: 30 });
  const order = await inject(w.admin.cookie, "POST", "/api/v1/quotes", {
    customerId: w.ko.customerId,
    confirm: true,
    rows: [{ articleId: r.id, quantity: 2, unitPrice: 500 }],
  });
  expect(order.statusCode).toBe(201);
  const koId = order.json().order.id as string;
  const earliest = (await preview(w.admin.cookie, koId)).deliveryDate!;
  const promised = new Date(Date.parse(`${earliest}T00:00:00Z`) + 56 * 86_400_000).toISOString().slice(0, 10);
  await db.update(salesOrders).set({ expectedDeliveryDate: promised }).where(eq(salesOrders.id, koId));
  return { ...w, c, r, koId, earliest, promised };
}

describe("Order på det som saknas — the refill follows the new TO", () => {
  it("the ticked article's refill is created from the fresh proposals: dated by the TO's start, not by the proposal the dialog showed", async () => {
    const w = await refillWorld();
    const shown = await preview(w.admin.cookie, w.koId, "?withRefills=true");
    expect(shown.stock.map((s) => s.articleNumber)).toEqual(["C-1"]);
    const old = shown.stock[0]!.refills!;
    expect(old.map((r) => [r.kind, r.quantity, r.reason])).toEqual([["purchase", 6, "demand"]]);
    // The shown proposal is dated weeks after the earliest day.
    expect(old[0]!.needDate! > w.earliest).toBe(true);

    const res = await create(w.admin.cookie, w.koId, shown, { refills: [{ articleId: w.c.id, kind: "purchase" }] });
    expect(res.statusCode).toBe(201);
    const result = res.json() as CreateSupplyResult;
    expect(result.manufacturingOrders.map((mo) => mo.articleNumber)).toEqual(["R-1"]);
    expect(result.refill!.errors).toEqual([]);
    expect(result.refill!.notNeeded).toEqual([]);
    expect(result.refill!.purchaseOrders).toHaveLength(1);
    const rows = await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, w.c.id));
    expect(rows.map((r) => Number(r.quantityOrdered))).toEqual([6]);
    // The IO follows the TO's start (the check's first day), weeks before
    // the proposal the dialog showed.
    const [io] = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, rows[0]!.purchaseOrderId));
    const arrival = rows[0]!.expectedDeliveryDate ?? io!.expectedDeliveryDate!;
    expect(arrival < old[0]!.needDate!).toBe(true);
    expect(arrival <= w.earliest).toBe(true);
    // The week moved — the very thing that made the shown proposal stale:
    // the need is now the TO's planned start, in another ISO week than the
    // proposal the dialog showed, so its key (kind:article:week) is another.
    const [rMo] = await db.select().from(manufacturingOrders).where(eq(manufacturingOrders.articleId, w.r.id));
    const starts = (await db.select().from(moOperations).where(eq(moOperations.manufacturingOrderId, rMo!.id))).flatMap((o) => (o.plannedStartDate ? [o.plannedStartDate] : []));
    const start = starts.sort()[0]!;
    expect(mondayOf(start)).not.toBe(mondayOf(old[0]!.needDate!));
    expect(old[0]!.key).toBe(`purchase:${w.c.id}:${mondayOf(old[0]!.needDate!)}`);
    expect(`purchase:${w.c.id}:${mondayOf(start)}`).not.toBe(old[0]!.key);
    // Nothing left to propose for C.
    const after = await inject(w.admin.cookie, "GET", `/api/v1/planning/requirements?refresh=true&search=C-1`);
    expect((after.json().rows as { articleNumber: string }[]).filter((r) => r.articleNumber === "C-1")).toEqual([]);
  });

  it("the dialog's older payload (the shown proposal with its key) gives the same: the key is not what is matched", async () => {
    const w = await refillWorld();
    const shown = await preview(w.admin.cookie, w.koId, "?withRefills=true");
    const old = shown.stock[0]!.refills![0]!;
    const res = await inject(w.admin.cookie, "POST", `/api/v1/sales-orders/${w.koId}/supply`, {
      expected: shown.expected,
      refills: [{ articleId: w.c.id, kind: "purchase", quantity: old.quantity, key: old.key, reason: old.reason, needDate: old.needDate }],
    });
    expect(res.statusCode).toBe(201);
    const result = res.json() as CreateSupplyResult;
    expect([result.refill!.errors, result.refill!.notNeeded, result.refill!.purchaseOrders.length]).toEqual([[], [], 1]);
  });

  it("an article that needs no refill any more is said so neutrally: nothing created for it, no error", async () => {
    const w = await refillWorld();
    // Z: lagerstyrd, nothing needs it — as an article whose need the new
    // orders (or someone else's) covered before the refill was made.
    const z = await makeArticle("Z-1", "purchased", { stockControlled: true });
    const shown = await preview(w.admin.cookie, w.koId, "?withRefills=true");
    const res = await create(w.admin.cookie, w.koId, shown, {
      refills: [
        { articleId: z.id, kind: "purchase" },
        { articleId: w.c.id, kind: "purchase" },
      ],
    });
    expect([res.statusCode, res.json().code]).toEqual([201, undefined]);
    const result = res.json() as CreateSupplyResult;
    expect(result.manufacturingOrders).toHaveLength(1);
    expect(result.refill!.errors).toEqual([]);
    expect(result.refill!.notNeeded).toEqual([{ articleId: z.id, articleNumber: "Z-1" }]);
    expect(result.refill!.purchaseOrders).toHaveLength(1);
    expect(await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, z.id))).toEqual([]);
  });

  it("someone else made the refill meanwhile (Inköpsförslag): the article is said to need none, nothing is ordered twice", async () => {
    const w = await world();
    const order = await inject(w.admin.cookie, "POST", "/api/v1/quotes", {
      customerId: w.ko.customerId,
      confirm: true,
      rows: [{ articleId: w.ls.id, quantity: 15, unitPrice: 2 }],
    });
    const koId = order.json().order.id as string;
    const shown = await preview(w.admin.cookie, koId, "?withRefills=true");
    const proposals = shown.stock[0]!.refills!.map((r) => ({
      articleId: w.ls.id,
      kind: r.kind,
      quantity: r.quantity,
      key: r.key,
      reason: r.reason,
      ...(r.needDate ? { needDate: r.needDate } : {}),
    }));
    const elsewhere = await inject(w.admin.cookie, "POST", "/api/v1/planning/orders", { proposals });
    expect([elsewhere.statusCode, elsewhere.json().errors]).toEqual([201, []]);
    const before = await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, w.ls.id));
    const res = await create(w.admin.cookie, koId, shown, { refills: [{ articleId: w.ls.id, kind: "purchase" }] });
    expect([res.statusCode, res.json().code]).toEqual([201, undefined]);
    expect((res.json() as CreateSupplyResult).refill).toEqual({
      purchaseOrders: [],
      manufacturingOrders: [],
      errors: [],
      warnings: [],
      notNeeded: [{ articleId: w.ls.id, articleNumber: "LS-1" }],
    });
    expect((await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, w.ls.id))).length).toBe(before.length);
  });

  // "Fram till orderns behov" (the user's choice 2026-12-13).
  // The TO was made without the refill (as when the refill failed): the
  // kundorder's row is then covered and its dialog has nothing lagerstyrt to
  // offer — the refill is the TO card's, bounded by that TO's own need. Made
  // unlocked against the promise, the TO starts weeks ahead, so the current
  // week (the fallback) would not reach it.
  it("opened again after the TO exists: the kundorder has nothing to refill, the TO card refills up to the existing TO's need week", async () => {
    const w = await refillWorld();
    const first = await preview(w.admin.cookie, w.koId);
    expect((await create(w.admin.cookie, w.koId, first, { lockPlans: false })).statusCode).toBe(201);
    const [rMo] = await db.select().from(manufacturingOrders).where(eq(manufacturingOrders.articleId, w.r.id));
    expect(rMo!.dueDate).toBe(w.promised);

    const reopened = await preview(w.admin.cookie, w.koId, "?withRefills=true");
    expect([reopened.stock, reopened.rows.map((r) => r.supply)]).toEqual([[], ["covered"]]);

    await inject(w.admin.cookie, "GET", "/api/v1/planning/requirements?refresh=true&limit=1");
    const card = (await inject(w.admin.cookie, "GET", `/api/v1/manufacturing-orders/${rMo!.id}/supply?withRefills=true`)).json() as SupplyPreview;
    expect(card.stock.map((s) => [s.articleNumber, s.refills!.map((r) => r.quantity)])).toEqual([["C-1", [6]]]);
    // The need is weeks after the current week.
    const needWeek = mondayOf(card.stock[0]!.refills![0]!.needDate!);
    expect(needWeek > mondayOf(w.earliest)).toBe(true);
    const res = await inject(w.admin.cookie, "POST", `/api/v1/manufacturing-orders/${rMo!.id}/supply`, {
      expected: card.expected,
      refills: [{ articleId: w.c.id, kind: "purchase" }],
    });
    expect([res.statusCode, res.json().code]).toEqual([201, undefined]);
    const refill = (res.json() as CreateSupplyResult).refill!;
    expect([refill.errors, refill.notNeeded, refill.purchaseOrders.length]).toEqual([[], [], 1]);
    const rows = await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, w.c.id));
    expect(rows.map((r) => Number(r.quantityOrdered))).toEqual([6]);
  });

  it("only what is needed up to the new TO's need is made: another order's later week stays in Inköpsförslag", async () => {
    const w = await refillWorld();
    // Another kundorder needs 7 × C four weeks after R's promise.
    const other = await inject(w.admin.cookie, "POST", "/api/v1/quotes", {
      customerId: w.ko.customerId,
      confirm: true,
      rows: [{ articleId: w.c.id, quantity: 7, unitPrice: 5 }],
    });
    const later = new Date(Date.parse(`${w.promised}T00:00:00Z`) + 28 * 86_400_000).toISOString().slice(0, 10);
    await db.update(salesOrders).set({ expectedDeliveryDate: later }).where(eq(salesOrders.id, other.json().order.id));
    const shown = await preview(w.admin.cookie, w.koId, "?withRefills=true");
    // Two weekly proposals: R's need (6) and the other order's (7).
    expect(shown.stock[0]!.refills!.map((r) => r.quantity)).toEqual([6, 7]);
    const res = await create(w.admin.cookie, w.koId, shown, { refills: [{ articleId: w.c.id, kind: "purchase" }] });
    expect([res.statusCode, res.json().code]).toEqual([201, undefined]);
    const result = res.json() as CreateSupplyResult;
    expect([result.refill!.errors, result.refill!.notNeeded, result.refill!.purchaseOrders.length]).toEqual([[], [], 1]);
    const rows = await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, w.c.id));
    expect(rows.map((r) => Number(r.quantityOrdered))).toEqual([6]);
    // The later week is still proposed, untouched.
    const after = await inject(w.admin.cookie, "GET", `/api/v1/planning/requirements?refresh=true&search=C-1`);
    const cRow = (after.json().rows as { articleNumber: string; proposals: { quantity: number; needWeek: string }[] }[]).find((r) => r.articleNumber === "C-1")!;
    expect(cRow.proposals.map((p) => [p.quantity, p.needWeek])).toEqual([[7, mondayOf(cRow.proposals[0]!.needWeek)]]);
    expect(cRow.proposals[0]!.needWeek > mondayOf(w.earliest)).toBe(true);
  });

  it("the kind the dialog sent decides: a made lagerstyrd article sent as a purchase makes nothing (no TO without Tillverkning) and is said to need none", async () => {
    const w = await world();
    const m = await makeArticle("M-1", "manufactured", { stockControlled: true });
    await mfgService.createRoutingOperation(m.id, { sequenceNo: 10, workCenterId: w.machine.id, setupTime: 0, runTimePerUnit: 30 });
    const order = await inject(w.admin.cookie, "POST", "/api/v1/quotes", {
      customerId: w.ko.customerId,
      confirm: true,
      rows: [{ articleId: m.id, quantity: 4, unitPrice: 50 }],
    });
    const koId = order.json().order.id as string;
    // Försäljning and Inköp, not Tillverkning.
    const seller = await session(["forsaljning", "inkop"]);
    const shown = await preview(seller.cookie, koId, "?withRefills=true");
    expect(shown.stock.map((s) => [s.articleNumber, s.refills!.map((r) => r.kind)])).toEqual([["M-1", ["manufacture"]]]);
    const before = (await db.select().from(manufacturingOrders)).length;
    // The honest payload is refused…
    expect((await create(seller.cookie, koId, shown, { refills: [{ articleId: m.id, kind: "manufacture" }] })).statusCode).toBe(403);
    // …and the wrong kind gets past the route but makes nothing.
    const res = await create(seller.cookie, koId, shown, { refills: [{ articleId: m.id, kind: "purchase" }] });
    expect([res.statusCode, res.json().code]).toEqual([201, undefined]);
    expect((res.json() as CreateSupplyResult).refill).toEqual({
      purchaseOrders: [],
      manufacturingOrders: [],
      errors: [],
      warnings: [],
      notNeeded: [{ articleId: m.id, articleNumber: "M-1" }],
    });
    expect((await db.select().from(manufacturingOrders)).length).toBe(before);
    expect(await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, m.id))).toEqual([]);
  });

  it("two identical requests at once make the refill once (Skapa ordrar's queue): the other is told nothing is needed", async () => {
    const w = await world();
    const order = await inject(w.admin.cookie, "POST", "/api/v1/quotes", {
      customerId: w.ko.customerId,
      confirm: true,
      rows: [{ articleId: w.ls.id, quantity: 15, unitPrice: 2 }],
    });
    const koId = order.json().order.id as string;
    const shown = await preview(w.admin.cookie, koId, "?withRefills=true");
    const [a, b] = await Promise.all([
      create(w.admin.cookie, koId, shown, { refills: [{ articleId: w.ls.id, kind: "purchase" }] }),
      create(w.admin.cookie, koId, shown, { refills: [{ articleId: w.ls.id, kind: "purchase" }] }),
    ]);
    expect([a.statusCode, b.statusCode]).toEqual([201, 201]);
    const refills = [a, b].map((r) => (r.json() as CreateSupplyResult).refill!);
    expect(refills.map((r) => r.errors)).toEqual([[], []]);
    expect(refills.map((r) => r.purchaseOrders.length).sort()).toEqual([0, 1]);
    expect(refills.find((r) => r.purchaseOrders.length === 0)!.notNeeded).toEqual([{ articleId: w.ls.id, articleNumber: "LS-1" }]);
    // One inköpsorder for the screw, and nothing more to refill for the order.
    const lsRows = await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, w.ls.id));
    expect(new Set(lsRows.map((r) => r.purchaseOrderId)).size).toBe(1);
    const third = await create(w.admin.cookie, koId, shown, { refills: [{ articleId: w.ls.id, kind: "purchase" }] });
    expect((third.json() as CreateSupplyResult).refill!.notNeeded).toEqual([{ articleId: w.ls.id, articleNumber: "LS-1" }]);
    expect((await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, w.ls.id))).length).toBe(lsRows.length);
  });

  it("the refill's own warnings come back: a refill that cannot arrive before the need says so", async () => {
    const w = await world();
    const order = await inject(w.admin.cookie, "POST", "/api/v1/quotes", {
      customerId: w.ko.customerId,
      confirm: true,
      rows: [{ articleId: w.ls.id, quantity: 15, unitPrice: 2 }],
    });
    const koId = order.json().order.id as string;
    // Promised long ago: the supplier's three days cannot make it.
    await db.update(salesOrders).set({ expectedDeliveryDate: "2024-01-08" }).where(eq(salesOrders.id, koId));
    const shown = await preview(w.admin.cookie, koId, "?withRefills=true");
    const res = await create(w.admin.cookie, koId, shown, { refills: [{ articleId: w.ls.id, kind: "purchase" }] });
    expect([res.statusCode, res.json().code]).toEqual([201, undefined]);
    const refill = (res.json() as CreateSupplyResult).refill!;
    expect(refill.purchaseOrders).toHaveLength(1);
    expect(refill.warnings.length).toBeGreaterThan(0);
    expect(refill.warnings[0]).toMatchObject({ orderNumber: refill.purchaseOrders[0]!.orderNumber, articleNumber: "LS-1", demandDate: "2024-01-08" });
    expect(typeof refill.warnings[0]!.message).toBe("string");
  });
});

describe("Order på det som saknas — only the refill", () => {
  it("an order short only of a lagerstyrd article: nothing to make or buy here, the refill alone goes through Skapa ordrar", async () => {
    const w = await world();
    const order = await inject(w.admin.cookie, "POST", "/api/v1/quotes", {
      customerId: w.ko.customerId,
      confirm: true,
      rows: [{ articleId: w.ls.id, quantity: 15, unitPrice: 2 }],
    });
    const koId = order.json().order.id as string;
    const shown = await preview(w.admin.cookie, koId, "?withRefills=true");
    expect([shown.manufacture.length, shown.groups.length, shown.rows.map((r) => r.supply)]).toEqual([0, 0, ["stock"]]);
    // Without a refill there is nothing to do.
    const nothing = await create(w.admin.cookie, koId, shown);
    expect([nothing.statusCode, nothing.json().code]).toEqual([409, "nothing-to-supply"]);
    expect(shown.stock[0]!.refills!.length).toBeGreaterThan(0);
    const res = await create(w.admin.cookie, koId, shown, { refills: [{ articleId: w.ls.id, kind: "purchase" }] });
    expect(res.statusCode).toBe(201);
    const result = res.json() as CreateSupplyResult;
    expect([result.manufacturingOrders, result.purchaseOrders, result.refill!.purchaseOrders.length]).toEqual([[], [], 1]);
  });
});

describe("Order på det som saknas — who may", () => {
  it("a seller may read but not buy, a purchaser may read but not make a TO, a read-only account writes nothing", async () => {
    const w = await world();
    const seller = await session(["forsaljning"]);
    const buyer = await session(["inkop"]);
    const readOnly = await session(["forsaljning", "tillverkning", "inkop"], { readOnly: true });
    const shown = await preview(seller.cookie, w.ko.id);
    await preview(buyer.cookie, w.ko.id);
    for (const cookie of [seller.cookie, buyer.cookie, readOnly.cookie]) {
      const res = await create(cookie, w.ko.id, shown);
      expect(res.statusCode).toBe(403);
    }
    const other = await session(["ekonomi"]);
    expect((await inject(other.cookie, "GET", `/api/v1/sales-orders/${w.ko.id}/supply`)).statusCode).toBe(403);
    expect(await db.select().from(manufacturingOrders)).toEqual([]);
    // Tillverkning may do both.
    const planner = await session(["tillverkning"]);
    expect((await create(planner.cookie, w.ko.id, shown)).statusCode).toBe(201);
  });

  it("a quote cannot be supplied: 409 sales-order-not-open", async () => {
    const w = await world();
    const quote = await inject(w.admin.cookie, "POST", "/api/v1/quotes", {
      customerId: w.ko.customerId,
      rows: [{ articleId: w.k.id, quantity: 1, unitPrice: 100 }],
    });
    const res = await inject(w.admin.cookie, "GET", `/api/v1/sales-orders/${quote.json().order.id}/supply`);
    expect([res.statusCode, res.json().code]).toEqual([409, "sales-order-not-open"]);
  });
});

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { articleSuppliers, auditLog, db, manufacturingOrders, suppliers } from "@navet/db";
import { createArticleSchema, createWorkCenterSchema } from "@navet/shared";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { createManufacturingRepository } from "../src/modules/manufacturing/repository/manufacturing.repository.js";
import { createManufacturingService } from "../src/modules/manufacturing/service/manufacturing.service.js";
import { createStockRepository } from "../src/modules/stock/repository/stock.repository.js";
import { createStockService } from "../src/modules/stock/service/stock.service.js";
import type { CreateStructureOrdersResult, ManufacturingOrderCoverage, StructureOrdersAnswer } from "../src/modules/planning/service/planning.service.js";
import type { ManufacturingSupplyPreview, SupplyPreview } from "../src/modules/planning/service/supply.js";
import { testArticleService, testDocumentPdfService } from "./helpers/services.js";
import { parsed } from "./helpers/parsed.js";
import { unwiredSalesOrderLinks } from "./helpers/unwired.js";

// Strukturorder against the real app: the list, the create in one
// transaction, which TO each new one belongs to (Hör till, 0264) and what
// that does to the coverage — and the same link on the TOs Order på det som
// saknas makes, on the TO card and on the kundorder.

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const mfgService = createManufacturingService(createManufacturingRepository(db), testDocumentPdfService, testArticleService, unwiredSalesOrderLinks);
const stockService = createStockService(createStockRepository(db));

const TRUNCATE = sql`TRUNCATE audit_log, purchase_receipts, purchase_order_rows, purchase_orders, article_suppliers, suppliers,
  mo_operation_plan_days, mo_reports, mo_report_materials, mo_material_consumptions, mo_operation_scrap, mo_operations, manufacturing_orders,
  routing_operations, work_centers, production_groups, sales_order_rows, sales_orders, customers, stock_transactions, stock_locations,
  warehouses, bom_components, articles, user_settings, users CASCADE`;
const PASSWORD = "correcthorsebattery";
const DUE = "2030-03-29";

let app: ReturnType<typeof buildApp>;
let cookie: string;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
});
beforeEach(async () => {
  await db.execute(TRUNCATE);
  const email = `so-${crypto.randomUUID()}@example.com`;
  await authService.createUser({ email, password: PASSWORD, name: "P", role: "admin", permissionGroupId: null, readOnly: false });
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  cookie = `session=${res.cookies.find((c) => c.name === "session")!.value}`;
});
afterAll(async () => {
  await app.close();
  await db.execute(TRUNCATE);
});

const inject = (method: "GET" | "POST", url: string, payload?: unknown) =>
  app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, ...(payload !== undefined ? { payload: payload as object } : {}) });

const makeArticle = (articleNumber: string, type: "purchased" | "manufactured", extra: Record<string, unknown> = {}) =>
  testArticleService.createArticle(parsed(createArticleSchema, { articleNumber, name: `Artikel ${articleNumber}`, type, active: true, ...extra }));

// P is made of 1 H and 2 S; H of 3 S; S (lagerstyrd, 100 in stock) of plate
// PL, which is bought.
async function world() {
  const [plåt] = await db.insert(suppliers).values({ supplierNumber: `L${crypto.randomUUID().slice(0, 8)}`, name: "Plåtgrossisten AB" }).returning();
  const machine = await mfgService.createWorkCenter(parsed(createWorkCenterSchema, { code: "100", name: "Kant", type: "machine", hoursPerDay: 8, active: true }));
  const pl = await makeArticle("PL-1", "purchased");
  const s = await makeArticle("S-1", "manufactured", { stockControlled: true, safetyStock: 10, orderQuantity: 500 });
  const h = await makeArticle("H-1", "manufactured");
  const p = await makeArticle("P-1", "manufactured");
  await db.insert(articleSuppliers).values({ articleId: pl.id, supplierId: plåt!.id, price: "10", isPrimary: true, leadTimeDays: 3 });
  await testArticleService.addBomComponent(s.id, { componentArticleId: pl.id, quantity: 1 });
  await testArticleService.addBomComponent(h.id, { componentArticleId: s.id, quantity: 3 });
  await testArticleService.addBomComponent(p.id, { componentArticleId: h.id, quantity: 1 });
  await testArticleService.addBomComponent(p.id, { componentArticleId: s.id, quantity: 2 });
  for (const article of [s, h, p]) {
    await mfgService.createRoutingOperation(article.id, { sequenceNo: 10, workCenterId: machine.id, setupTime: 0, runTimePerUnit: 6 });
  }
  await stockService.recordTransaction({ articleId: s.id, quantityDelta: 100, transactionType: "inventory_adjustment" });
  return { pl, s, h, p };
}
async function order(articleId: string, quantity: number, dueDate = DUE) {
  const res = await inject("POST", "/manufacturing-orders", { articleId, quantity, dueDate });
  expect(res.statusCode).toBe(201);
  return res.json() as { id: string; orderNumber: string };
}
async function preview(id: string, choices: unknown[] = []): Promise<StructureOrdersAnswer> {
  const res = await inject("POST", `/manufacturing-orders/${id}/structure-orders/preview`, { choices });
  expect(res.statusCode).toBe(200);
  return res.json();
}
const included = (answer: StructureOrdersAnswer) =>
  answer.rows.filter((r) => !r.existing && !r.skipped && !r.underSkipped).map((r) => ({ key: r.key, quantity: r.quantity }));
const create = (id: string, answer: StructureOrdersAnswer, choices: unknown[] = []) =>
  inject("POST", `/manufacturing-orders/${id}/structure-orders`, { choices, expected: included(answer) });
const coverage = async (id: string) => (await inject("GET", `/manufacturing-orders/${id}/coverage`)).json() as ManufacturingOrderCoverage;
const links = async () => {
  const rows = await db.select().from(manufacturingOrders);
  const numberOf = new Map(rows.map((r) => [r.id, r.orderNumber]));
  return new Map(rows.map((r) => [r.orderNumber, r.parentOrderId ? numberOf.get(r.parentOrderId)! : null]));
};

describe("Strukturorder", () => {
  it("a TO on every manufactured article, also the lagerstyrd one in stock — each covering the TO it belongs to", async () => {
    const w = await world();
    const to = await order(w.p.id, 5);
    const shown = await preview(to.id);
    expect(shown.rows.map((r) => [r.key, r.level, r.quantity, r.onHand, r.late])).toEqual([
      [w.h.id, 1, 5, 0, false],
      [`${w.h.id}/${w.s.id}`, 2, 15, 100, false],
      [w.s.id, 1, 10, 100, false],
    ]);
    expect(shown).toMatchObject({ orderNumber: to.orderNumber, manufacturingOrderId: to.id, count: 3, notes: [] });
    // Each due before the order above it starts.
    const [h, sOfH, sOfP] = shown.rows;
    expect(h!.dueDate! < h!.needDate!).toBe(true);
    expect(sOfH!.dueDate! < h!.dueDate!).toBe(true);
    expect(sOfP!.needDate).toBe(h!.needDate);

    const res = await create(to.id, shown);
    expect(res.statusCode).toBe(201);
    const made = res.json() as CreateStructureOrdersResult;
    expect(made.manufacturingOrders.map((m) => [m.articleNumber, m.quantity, m.level])).toEqual([["S-1", 15, 2], ["H-1", 5, 1], ["S-1", 10, 1]]);
    expect(made.warnings).toEqual([]);
    const [toSofH, toH, toSofP] = made.manufacturingOrders;
    expect(await links()).toEqual(
      new Map([[to.orderNumber, null], [toSofH!.orderNumber, toH!.orderNumber], [toH!.orderNumber, to.orderNumber], [toSofP!.orderNumber, to.orderNumber]])
    );
    const [row] = await db.select().from(manufacturingOrders).where(eq(manufacturingOrders.id, toSofH!.id));
    expect(row).toMatchObject({ status: "released", dueDate: sOfH!.dueDate, note: `Skapad för ${to.orderNumber} (strukturorder)` });

    // Covered by its own orders and not by the shelf, and nothing goes to stock.
    const covered = await coverage(to.id);
    expect(covered.materials.map((m) => [m.articleNumber, m.uncovered, m.allocations.map((a) => [a.documentNumber, a.quantity])])).toEqual([
      ["H-1", 0, [[toH!.orderNumber, 5]]],
      ["S-1", 0, [[toSofP!.orderNumber, 10]]],
    ]);
    const child = await coverage(toSofH!.id);
    expect(child.goesTo.map((g) => [g.documentNumber, g.quantity])).toEqual([[toH!.orderNumber, 15]]);
    expect(child.surplus).toBe(0);
    // The card and the list say which TO it belongs to.
    expect((await inject("GET", `/manufacturing-orders/${toH!.id}`)).json().parentOrder).toEqual({ id: to.id, orderNumber: to.orderNumber, status: "released" });
    expect((await inject("GET", `/manufacturing-orders/${to.id}`)).json().parentOrder).toBeNull();
    const listed = (await inject("GET", "/manufacturing-orders?limit=50")).json().rows as { orderNumber: string; parentOrder: { orderNumber: string } | null }[];
    expect(new Map(listed.map((r) => [r.orderNumber, r.parentOrder?.orderNumber ?? null]))).toEqual(await links());
    // So does the list's export, in its last column.
    const [header, ...lines] = (await inject("GET", "/manufacturing-orders/csv")).body.replace(/^\uFEFF/, "").trim().split(/\r?\n/).map((l) => l.split(";"));
    expect(header!.at(-1)).toBe("Hör till");
    expect(new Map(lines.map((l) => [l[0], l.at(-1) || null]))).toEqual(await links());

    // The log: created and released per TO, and one event on the TO itself.
    const events = await db.select().from(auditLog).where(eq(auditLog.action, "structure_orders_created"));
    expect(events.map((e) => [e.entityId, e.detail])).toEqual([
      [to.orderNumber, { orderNumbers: made.manufacturingOrders.map((m) => m.orderNumber).join(", ") }],
    ]);
    for (const mo of made.manufacturingOrders) {
      const actions = (await db.select().from(auditLog).where(eq(auditLog.entityId, mo.orderNumber))).map((e) => e.action);
      expect(actions.sort()).toEqual(["created", "released"]);
    }

    // Opened again: all there, nothing more to make.
    const again = await preview(to.id);
    expect(again.count).toBe(0);
    expect(again.rows.map((r) => [r.existing?.orderNumber, r.level, r.quantity])).toEqual([[toH!.orderNumber, 1, 5], [toSofH!.orderNumber, 2, 15], [toSofP!.orderNumber, 1, 10]]);
    // Order på det som saknas has only the plate left to order.
    const missing = (await inject("GET", `/manufacturing-orders/${toH!.id}/supply`)).json() as ManufacturingSupplyPreview;
    expect(missing.manufacture).toEqual([]);
  });

  it("left out, another quantity, and only the rest the next time", async () => {
    const w = await world();
    const to = await order(w.p.id, 5);
    const choices = [{ key: w.h.id, quantity: 2 }, { key: w.s.id, skip: true }];
    const shown = await preview(to.id, choices);
    expect(shown.rows.map((r) => [r.key, r.quantity, r.skipped])).toEqual([[w.h.id, 2, false], [`${w.h.id}/${w.s.id}`, 6, false], [w.s.id, 10, true]]);
    expect(shown.count).toBe(2);
    expect((await create(to.id, shown, choices)).statusCode).toBe(201);

    const next = await preview(to.id);
    expect(next.rows.map((r) => [r.articleNumber, r.level, r.quantity, r.existing !== null])).toEqual([
      ["H-1", 1, 2, true],
      ["S-1", 2, 6, true],
      ["H-1", 1, 3, false],
      ["S-1", 2, 9, false],
      ["S-1", 1, 10, false],
    ]);
  });

  it("a finished TO is still made; a cancelled one is not", async () => {
    const w = await world();
    const to = await order(w.p.id, 5);
    const choices = [{ key: w.h.id, skip: true }];
    const made = (await create(to.id, await preview(to.id, choices), choices)).json() as CreateStructureOrdersResult;
    const s = made.manufacturingOrders[0]!;
    expect((await inject("POST", `/manufacturing-orders/${s.id}/complete`, { allowMaterialShortage: true })).statusCode).toBe(200);
    const done = (await preview(to.id)).rows.find((r) => r.articleId === w.s.id && r.level === 1)!;
    expect(done.existing).toMatchObject({ orderNumber: s.orderNumber, status: "done" });
    expect((await preview(to.id)).rows.filter((r) => r.articleId === w.s.id && r.level === 1)).toHaveLength(1);

    const other = await order(w.p.id, 5);
    const second = (await create(other.id, await preview(other.id, choices), choices)).json() as CreateStructureOrdersResult;
    expect((await inject("POST", `/manufacturing-orders/${second.manufacturingOrders[0]!.id}/cancel`)).statusCode).toBe(200);
    expect((await preview(other.id)).rows.every((r) => r.existing === null)).toBe(true);
  });

  it("refuses a list that is not the one shown, with the new one, and writes nothing", async () => {
    const w = await world();
    const to = await order(w.p.id, 5);
    const shown = await preview(to.id);
    const x = await makeArticle("X-1", "manufactured");
    await testArticleService.addBomComponent(x.id, { componentArticleId: w.pl.id, quantity: 1 });
    await testArticleService.addBomComponent(w.h.id, { componentArticleId: x.id, quantity: 1 });
    const res = await create(to.id, shown);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ code: "structure-orders-changed", result: { count: 4 } });
    expect(await links()).toEqual(new Map([[to.orderNumber, null]]));
    // The new list goes through.
    expect((await create(to.id, res.json().result)).statusCode).toBe(201);
    // Pressed twice: nothing more to make.
    expect((await create(to.id, res.json().result)).json()).toMatchObject({ code: "structure-orders-changed", result: { count: 0 } });
  });

  it("two at the same time make the orders once", async () => {
    const w = await world();
    const to = await order(w.p.id, 5);
    const shown = await preview(to.id);
    const answers = await Promise.all([create(to.id, shown), create(to.id, shown)]);
    expect(answers.map((a) => a.statusCode).sort()).toEqual([201, 409]);
    expect((await links()).size).toBe(4);
  });

  it("an unknown TO, a closed one, and an empty or doubled list", async () => {
    const w = await world();
    const unknown = `/manufacturing-orders/${crypto.randomUUID()}/structure-orders`;
    expect((await inject("POST", `${unknown}/preview`, {})).statusCode).toBe(404);
    expect((await inject("POST", unknown, { expected: [{ key: "a", quantity: 1 }] })).statusCode).toBe(404);
    const to = await order(w.p.id, 5);
    const shown = await preview(to.id);
    expect((await inject("POST", `/manufacturing-orders/${to.id}/structure-orders`, { expected: [] })).statusCode).toBe(400);
    expect((await inject("POST", `/manufacturing-orders/${to.id}/structure-orders/preview`, { choices: [{ key: "a" }, { key: "a" }] })).statusCode).toBe(400);
    expect((await inject("POST", `/manufacturing-orders/${to.id}/structure-orders/preview`, { choices: [{ key: "a", quantity: "" }] })).statusCode).toBe(400);
    expect((await inject("POST", `/manufacturing-orders/${to.id}/cancel`)).statusCode).toBe(200);
    expect((await inject("POST", `/manufacturing-orders/${to.id}/structure-orders/preview`, {})).json()).toMatchObject({ code: "invalid-status-transition" });
    expect((await create(to.id, shown)).statusCode).toBe(409);
  });
});

describe("Hör till on the TOs Order på det som saknas makes", () => {
  // Nothing of S in stock and S orderstyrd: everything is short.
  async function shortWorld() {
    const w = await world();
    await stockService.recordTransaction({ articleId: w.s.id, quantityDelta: -100, transactionType: "inventory_adjustment" });
    await db.execute(sql`UPDATE articles SET stock_controlled = false, order_quantity = null WHERE id = ${w.s.id}`);
    return w;
  }

  it("on the TO card", async () => {
    const w = await shortWorld();
    const to = await order(w.p.id, 5);
    const shown = (await inject("GET", `/manufacturing-orders/${to.id}/supply`)).json() as ManufacturingSupplyPreview;
    const res = await inject("POST", `/manufacturing-orders/${to.id}/supply`, { expected: shown.expected });
    expect(res.statusCode).toBe(201);
    const rows = await db.select().from(manufacturingOrders);
    const h = rows.find((r) => r.articleId === w.h.id)!;
    const s = rows.filter((r) => r.articleId === w.s.id);
    expect(h.parentOrderId).toBe(to.id);
    expect(s.map((r) => [Number(r.quantity), r.parentOrderId === to.id ? "P" : r.parentOrderId === h.id ? "H" : null]).sort()).toEqual([[10, "P"], [15, "H"]]);
    // Strukturorder finds them all.
    expect((await preview(to.id)).count).toBe(0);
  });

  it("Skapa saknade halvfabrikat (the API's older way) too", async () => {
    const w = await shortWorld();
    const to = await order(w.p.id, 5);
    const shown = (await inject("GET", `/manufacturing-orders/${to.id}/missing-components`)).json() as { orders: { articleId: string; quantity: number; level: number }[] };
    const res = await inject("POST", `/manufacturing-orders/${to.id}/missing-components`, {
      expected: shown.orders.map(({ articleId, quantity, level }) => ({ articleId, quantity, level })),
    });
    expect(res.statusCode).toBe(200);
    expect([...(await links()).values()].filter((v) => v === null)).toHaveLength(1);
    expect((await preview(to.id)).count).toBe(0);
  });

  it("on the kundorder: the row's TO belongs to nobody, the ones under it to the TO above", async () => {
    const w = await shortWorld();
    const customer = await inject("POST", "/customers", { name: "Kund AB", active: true });
    const ko = await inject("POST", "/quotes", { customerId: customer.json().id, confirm: true, rows: [{ articleId: w.p.id, quantity: 5, unitPrice: 1000 }] });
    const id = ko.json().order.id as string;
    const shown = (await inject("GET", `/sales-orders/${id}/supply`)).json() as SupplyPreview;
    expect((await inject("POST", `/sales-orders/${id}/supply`, { expected: shown.expected })).statusCode).toBe(201);
    const rows = await db.select().from(manufacturingOrders);
    const articleOf = new Map(rows.map((r) => [r.id, r.articleId]));
    const name = new Map([[w.p.id, "P"], [w.h.id, "H"], [w.s.id, "S"]]);
    expect(rows.map((r) => [name.get(r.articleId), r.parentOrderId ? name.get(articleOf.get(r.parentOrderId)!) : null]).sort()).toEqual([
      ["H", "P"],
      ["P", null],
      ["S", "H"],
      ["S", "P"],
    ]);
  });
});

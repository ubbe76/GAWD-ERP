import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { articleSuppliers, db, manufacturingOrders, purchaseOrderRows, suppliers } from "@navet/db";
import { createArticleSchema, createWorkCenterSchema } from "@navet/shared";

// Order på det som saknas: the refill is made AFTER the supply is committed. A
// failure there (the fresh behovsberäkning, a lookup) must not turn the
// answer into a 500 — the TO exists, the card would not refresh and the next
// try would be a 409. The answer is 201 with an error row per ticked article.
// The fresh run is made to throw by wrapping the pure calc.
const state = vi.hoisted(() => ({ fail: false, failSuppliers: false }));
// Skapa ordrar looks the purchase proposals' suppliers up AFTER the TOs are
// made and outside its per-proposal catch (the one call without a `dbc`
// argument): made to throw, the call fails with a refill TO already there.
vi.mock("../src/modules/planning/repository/planning.repository.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/modules/planning/repository/planning.repository.js")>();
  return {
    ...actual,
    createPlanningRepository: (...args: Parameters<typeof actual.createPlanningRepository>) => {
      const repo = actual.createPlanningRepository(...args);
      const primarySuppliersForArticles: typeof repo.primarySuppliersForArticles = (...call) => {
        if (state.failSuppliers && call.length === 1) throw new Error("the suppliers could not be read");
        return repo.primarySuppliersForArticles(...call);
      };
      return { ...repo, primarySuppliersForArticles };
    },
  };
});
vi.mock("../src/modules/planning/service/requirements-calc.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/modules/planning/service/requirements-calc.js")>();
  return {
    ...actual,
    computeRequirementsDetailed: (...args: Parameters<typeof actual.computeRequirementsDetailed>) => {
      if (state.fail) throw new Error("the behovsberäkning failed");
      return actual.computeRequirementsDetailed(...args);
    },
  };
});

import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { createManufacturingRepository } from "../src/modules/manufacturing/repository/manufacturing.repository.js";
import { createManufacturingService } from "../src/modules/manufacturing/service/manufacturing.service.js";
import type { SupplyPreview } from "../src/modules/planning/service/supply.js";
import { REFILL_FAILED_MESSAGE, type CreateSupplyResult } from "../src/modules/planning/service/planning.service.js";
import { testArticleService, testDocumentPdfService } from "./helpers/services.js";
import { parsed } from "./helpers/parsed.js";
import { unwiredSalesOrderLinks } from "./helpers/unwired.js";

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const mfgService = createManufacturingService(createManufacturingRepository(db), testDocumentPdfService, testArticleService, unwiredSalesOrderLinks);

const TRUNCATE = sql`TRUNCATE audit_log, purchase_receipts, purchase_order_rows, purchase_orders, article_suppliers, suppliers,
  mo_operation_plan_days, mo_material_consumptions, mo_operation_scrap, mo_operations, manufacturing_orders, routing_operations,
  work_centers, production_groups, sales_order_rows, sales_orders, customers, stock_transactions, stock_locations, warehouses,
  bom_components, articles, user_settings, users CASCADE`;
const PASSWORD = "correcthorsebattery";

let app: ReturnType<typeof buildApp>;
let errorLog: ReturnType<typeof vi.spyOn>;

beforeAll(async () => {
  app = buildApp();
  await app.ready();
});
beforeEach(async () => {
  state.fail = false;
  state.failSuppliers = false;
  // The failure is written to the server log — kept out of the test output.
  errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
  await db.execute(TRUNCATE);
});
afterAll(async () => {
  state.fail = false;
  vi.restoreAllMocks();
  await app.close();
  await db.execute(TRUNCATE);
});

function inject(cookie: string, method: "GET" | "POST", url: string, payload?: unknown) {
  return app.inject({ method, url, headers: { cookie }, ...(payload !== undefined ? { payload: payload as object } : {}) });
}

// A product R (one operation) made of a lagerstyrd screw LS (safety stock
// 10), and a kundorder for 2 × R.
async function world() {
  const email = `rf-${crypto.randomUUID()}@example.com`;
  await authService.createUser({ email, password: PASSWORD, name: "P", role: "admin", permissionGroupId: null, readOnly: false });
  const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  const cookie = `session=${login.cookies.find((c) => c.name === "session")!.value}`;
  const [supplier] = await db.insert(suppliers).values({ supplierNumber: `L${crypto.randomUUID().slice(0, 8)}`, name: "Skruvboden AB" }).returning();
  const machine = await mfgService.createWorkCenter(parsed(createWorkCenterSchema, { code: "100", name: "Kant", type: "machine", hoursPerDay: 8, active: true }));
  const make = (articleNumber: string, type: "purchased" | "manufactured", extra: Record<string, unknown> = {}) =>
    testArticleService.createArticle(parsed(createArticleSchema, { articleNumber, name: `Artikel ${articleNumber}`, type, active: true, ...extra }));
  const ls = await make("LS-1", "purchased", { stockControlled: true, safetyStock: 10 });
  const r = await make("R-1", "manufactured");
  await db.insert(articleSuppliers).values({ articleId: ls.id, supplierId: supplier!.id, price: "1", isPrimary: true, leadTimeDays: 3 });
  await testArticleService.addBomComponent(r.id, { componentArticleId: ls.id, quantity: 4 });
  await mfgService.createRoutingOperation(r.id, { sequenceNo: 10, workCenterId: machine.id, setupTime: 0, runTimePerUnit: 30 });
  const customer = await inject(cookie, "POST", "/api/v1/customers", { name: "Kund AB", active: true });
  const order = await inject(cookie, "POST", "/api/v1/quotes", { customerId: customer.json().id, confirm: true, rows: [{ articleId: r.id, quantity: 2, unitPrice: 500 }] });
  expect(order.statusCode).toBe(201);
  return { cookie, ls, r, koId: order.json().order.id as string, machineId: machine.id, customerId: customer.json().id as string };
}

describe("Order på det som saknas — the refill fails after the commit", () => {
  it("201 with what was made and an error row per ticked article — never a 500; the refill alone goes through afterwards", async () => {
    const w = await world();
    await inject(w.cookie, "GET", "/api/v1/planning/requirements?refresh=true&limit=1");
    const shown = (await inject(w.cookie, "GET", `/api/v1/sales-orders/${w.koId}/supply?withRefills=true`)).json() as SupplyPreview;
    expect(shown.stock.map((s) => [s.articleNumber, s.refills!.length > 0])).toEqual([["LS-1", true]]);

    state.fail = true;
    const res = await inject(w.cookie, "POST", `/api/v1/sales-orders/${w.koId}/supply`, { expected: shown.expected, refills: [{ articleId: w.ls.id, kind: "purchase" }] });
    expect(res.statusCode).toBe(201);
    const result = res.json() as CreateSupplyResult;
    // The supply is there…
    expect(result.manufacturingOrders.map((mo) => mo.articleNumber)).toEqual(["R-1"]);
    expect((await db.select().from(manufacturingOrders)).length).toBe(1);
    // …and the refill is an error row, with the article's number.
    expect(result.refill).toEqual({
      purchaseOrders: [],
      manufacturingOrders: [],
      errors: [{ articleId: w.ls.id, articleNumber: "LS-1", message: REFILL_FAILED_MESSAGE }],
      warnings: [],
      notNeeded: [],
    });
    expect(REFILL_FAILED_MESSAGE).toBe("kunde inte räknas fram");
    expect(await db.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.articleId, w.ls.id))).toEqual([]);
    expect(errorLog).toHaveBeenCalled();

    // The same failure when the refill is all there is to do: still 201.
    const after = (await inject(w.cookie, "GET", `/api/v1/sales-orders/${w.koId}/supply`)).json() as SupplyPreview;
    const again = await inject(w.cookie, "POST", `/api/v1/sales-orders/${w.koId}/supply`, { expected: after.expected, refills: [{ articleId: w.ls.id, kind: "purchase" }] });
    expect(again.statusCode).toBe(201);
    expect((again.json() as CreateSupplyResult).refill!.errors.map((e) => e.articleNumber)).toEqual(["LS-1"]);

    // Once the behovsberäkning works again the refill is made.
    state.fail = false;
    const retry = await inject(w.cookie, "POST", `/api/v1/sales-orders/${w.koId}/supply`, { expected: after.expected, refills: [{ articleId: w.ls.id, kind: "purchase" }] });
    expect(retry.statusCode).toBe(201);
    const retried = (retry.json() as CreateSupplyResult).refill!;
    expect([retried.errors, retried.purchaseOrders.length]).toEqual([[], 1]);
  });

  it("a failure after a refill TO was made is answered truthfully: the TO is in the answer, only the other article is an error row", async () => {
    const w = await world();
    // A lagerstyrd made article M and the screw, both as the order's own rows:
    // nothing to make or buy here, the refill is all there is.
    const m = await testArticleService.createArticle(
      parsed(createArticleSchema, { articleNumber: "M-1", name: "Artikel M-1", type: "manufactured", active: true, stockControlled: true })
    );
    await mfgService.createRoutingOperation(m.id, { sequenceNo: 10, workCenterId: w.machineId, setupTime: 0, runTimePerUnit: 30 });
    const order = await inject(w.cookie, "POST", "/api/v1/quotes", {
      customerId: w.customerId,
      confirm: true,
      rows: [
        { articleId: m.id, quantity: 4, unitPrice: 50 },
        { articleId: w.ls.id, quantity: 15, unitPrice: 2 },
      ],
    });
    const koId = order.json().order.id as string;
    await inject(w.cookie, "GET", "/api/v1/planning/requirements?refresh=true&limit=1");
    const shown = (await inject(w.cookie, "GET", `/api/v1/sales-orders/${koId}/supply?withRefills=true`)).json() as SupplyPreview;
    expect(shown.stock.map((s) => [s.articleNumber, s.refills![0]?.kind]).sort()).toEqual([
      ["LS-1", "purchase"],
      ["M-1", "manufacture"],
    ]);

    state.failSuppliers = true;
    const res = await inject(w.cookie, "POST", `/api/v1/sales-orders/${koId}/supply`, {
      expected: shown.expected,
      refills: [
        { articleId: m.id, kind: "manufacture" },
        { articleId: w.ls.id, kind: "purchase" },
      ],
    });
    state.failSuppliers = false;
    expect(res.statusCode).toBe(201);
    const refill = (res.json() as CreateSupplyResult).refill!;
    // The TO Skapa ordrar had made is reported, not hidden…
    const mos = await db.select().from(manufacturingOrders).where(eq(manufacturingOrders.articleId, m.id));
    expect(mos).toHaveLength(1);
    expect(refill.manufacturingOrders.map((mo) => [mo.id, mo.articleNumber])).toEqual([[mos[0]!.id, "M-1"]]);
    // …and only the screw, which it never got to, is an error row.
    expect(refill.errors).toEqual([{ articleId: w.ls.id, articleNumber: "LS-1", message: REFILL_FAILED_MESSAGE }]);
    expect(refill.purchaseOrders).toEqual([]);
    // The cache was dropped: the next read sees the new TO (nothing more to
    // make for M), and the screw's refill goes through.
    const retry = await inject(w.cookie, "POST", `/api/v1/sales-orders/${koId}/supply`, {
      expected: shown.expected,
      refills: [
        { articleId: m.id, kind: "manufacture" },
        { articleId: w.ls.id, kind: "purchase" },
      ],
    });
    expect([retry.statusCode, retry.json().code]).toEqual([201, undefined]);
    const retried = (retry.json() as CreateSupplyResult).refill!;
    expect([retried.errors, retried.manufacturingOrders, retried.purchaseOrders.length]).toEqual([[], [], 1]);
    expect(retried.notNeeded).toEqual([{ articleId: m.id, articleNumber: "M-1" }]);
    expect((await db.select().from(manufacturingOrders).where(eq(manufacturingOrders.articleId, m.id))).length).toBe(1);
  });
});

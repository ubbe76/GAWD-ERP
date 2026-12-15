import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  auditLog,
  db,
  deliveries,
  invoiceDocuments,
  permissionGroups,
  salesOrderRows,
  salesOrderTexts,
  salesOrders,
  type Tx,
} from "@navet/db";
import {
  createArticleSchema,
  createStockLocationSchema,
  orderTextPlainText,
  type OrderText,
  type OrderTextDocument,
  type SalesOrderStatus,
} from "@navet/shared";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { salesTextsForDocument } from "../src/modules/sales/repository/order-texts.js";
import { createStockRepository } from "../src/modules/stock/repository/stock.repository.js";
import { createStockService } from "../src/modules/stock/service/stock.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { parsed } from "./helpers/parsed.js";
import { pdfText } from "./helpers/pdf.js";
import { setupPostingBaseline, testArticleService } from "./helpers/services.js";
import { resetVatCodes } from "./helpers/vat-codes.js";
import { waitForLockWaiter } from "./helpers/year-end.js";

// Ordertexter (0254) on the quote and the sales order, through the real app:
// the three routes, the placement rule and the composite FK, the status
// whitelist, the revision rule, the cascade from a removed row, the copy at
// Skapa kundorder från offert, the händelselogg, permissions, the lock order
// (row → header → text) and — per document — which texts are printed where,
// with the invoice freezing them at Utfärda.

const auditRepository = createAuditRepository(db);
const authService = createAuthService(createAuthRepository(db), "unused", auditRepository);
const stockService = createStockService(createStockRepository(db));

const PASSWORD = "correcthorsebattery";
const TABLES = sql`TRUNCATE posting_rules, verification_rows, verifications, verification_counters, verification_series, accounting_periods, fiscal_years, accounts,
  audit_log, email_log, invoice_documents, invoice_rows, invoices, delivery_rows, deliveries, sales_order_texts, sales_order_rows, sales_orders,
  customer_delivery_addresses, customers, stock_transactions, stock_locations, warehouses, articles, user_settings, users CASCADE`;

let app: ReturnType<typeof buildApp>;
let cookie: string;
let seq = 0;
const groupIds: string[] = [];

beforeAll(async () => {
  app = buildApp(db);
  await app.ready();
});
beforeEach(async () => {
  await db.execute(TABLES);
  await resetVatCodes();
  await setupPostingBaseline();
  location = null;
  const email = `ot-${crypto.randomUUID()}@example.com`;
  await authService.createUser({ email, password: PASSWORD, name: "Säljaren", role: "admin" });
  cookie = await login(email);
});
afterAll(async () => {
  await app.close();
  await db.execute(TABLES);
  await resetVatCodes();
  if (groupIds.length > 0) await db.delete(permissionGroups).where(inArray(permissionGroups.id, groupIds));
});

async function login(email: string) {
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  return `session=${res.cookies.find((c) => c.name === "session")!.value}`;
}
async function userCookie(permissions: string[], readOnly = false) {
  const [group] = await db
    .insert(permissionGroups)
    .values({ code: `OT${crypto.randomUUID().slice(0, 6)}`, name: "Ordertexter", permissions })
    .returning();
  groupIds.push(group!.id);
  const email = `ot-user-${crypto.randomUUID()}@example.com`;
  await authService.createUser({ email, password: PASSWORD, name: "Användare", role: "user", permissionGroupId: group!.id, readOnly });
  return login(email);
}
type Method = "GET" | "POST" | "PATCH" | "DELETE";
function call(method: Method, url: string, payload?: unknown, as: string = cookie) {
  return app.inject({
    method,
    url: `/api/v1${url}`,
    headers: { cookie: as, origin: "http://localhost" },
    ...(payload !== undefined ? { payload: payload as object } : {}),
  });
}
async function ok(method: Method, url: string, payload?: unknown) {
  const res = await call(method, url, payload);
  expect([url, res.statusCode, res.statusCode >= 400 ? res.body : ""]).toEqual([url, res.statusCode < 400 ? res.statusCode : 200, ""]);
  return res.statusCode === 204 ? null : res.json();
}
async function pdf(url: string) {
  const res = await call("GET", url);
  expect([url, res.statusCode]).toEqual([url, 200]);
  return pdfText(res.rawPayload);
}

const doc = (...lines: string[]): OrderTextDocument => ({
  type: "doc",
  content: lines.map((line) => ({ type: "paragraph", attrs: { align: "left" }, content: [{ type: "text", text: line }] })),
});

async function article(name = "Diskbänk") {
  return testArticleService.createArticle(
    parsed(createArticleSchema, { articleNumber: `OT-${++seq}-${crypto.randomUUID().slice(0, 6)}`, name, type: "purchased", active: true })
  );
}
type Created = { order: { id: string; orderNumber: string }; rows: { id: string; articleId: string }[]; customerId: string };
// A quote (confirm: false) or an order with one row per article name given.
async function order(opts: { confirm?: boolean; customerId?: string; articles?: string[] } = {}): Promise<Created> {
  const customerId = opts.customerId ?? ((await ok("POST", "/customers", { name: "Exempelkunden AB" })) as { id: string }).id;
  const rows = [];
  for (const name of opts.articles ?? ["Diskbänk"]) rows.push({ articleId: (await article(name)).id, quantity: 2, unitPrice: 100 });
  const created = await ok("POST", "/quotes", { customerId, rows, confirm: opts.confirm ?? true });
  return { order: created.order, rows: created.rows, customerId };
}
const texts = (orderId: string) => `/sales-orders/${orderId}/texts`;
async function addText(orderId: string, body: Record<string, unknown>) {
  return (await ok("POST", texts(orderId), body)) as OrderText & { onDeliveryNote: boolean; onInvoice: boolean };
}
async function header(orderId: string) {
  const [row] = await db.select().from(salesOrders).where(eq(salesOrders.id, orderId));
  return row!;
}
async function setStatus(orderId: string, status: SalesOrderStatus) {
  await db.update(salesOrders).set({ status }).where(eq(salesOrders.id, orderId));
}
async function audits(entityId: string, action: string) {
  // Oldest first: the tests take [0] as the first change (no ORDER BY gave either row).
  return db
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.entityId, entityId), eq(auditLog.action, action)))
    .orderBy(asc(auditLog.createdAt));
}

// One warehouse per test (Flera lager is off by default).
let location: { id: string } | null = null;
async function stock(articleId: string, quantity = 100) {
  if (!location) {
    const warehouse = await stockService.createWarehouse({ name: `Lager ${crypto.randomUUID().slice(0, 6)}`, active: true });
    location = await stockService.createLocation(parsed(createStockLocationSchema, { warehouseId: warehouse!.id, name: "A1", active: true }));
  }
  await stockService.recordTransaction({ articleId, locationId: location.id, quantityDelta: quantity, transactionType: "inventory_adjustment" });
}
// Delivers every row in full and answers the delivery (följesedel).
async function deliverAll(created: Created) {
  for (const row of created.rows) await stock(row.articleId);
  await ok("POST", `/sales-orders/${created.order.id}/deliver`, {
    locationId: location!.id,
    rows: created.rows.map((row) => ({ rowId: row.id, quantity: 2 })),
  });
  const [delivery] = await db.select().from(deliveries).where(eq(deliveries.salesOrderId, created.order.id)).orderBy(asc(deliveries.deliveredAt));
  return delivery!;
}
async function invoiceFor(customerId: string, orders: Created[]) {
  const rows = orders.flatMap((o) => o.rows.map((row) => ({ salesOrderRowId: row.id, articleId: row.articleId, description: "Vara", quantity: 2, unitPrice: 100 })));
  return (await ok("POST", "/invoices", { customerId, rows })) as { id: string };
}

// Runs `action` while another transaction holds the locks `lock` took and
// lets it commit once the action waits on them.
async function whileHolding<T>(lock: (tx: Tx) => Promise<unknown>, action: () => Promise<T>) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let locked!: () => void;
  const hasLocks = new Promise<void>((resolve) => (locked = resolve));
  const holder = db.transaction(async (tx) => {
    await lock(tx);
    locked();
    await gate;
  });
  await Promise.race([hasLocks, holder]);
  const acting = action();
  try {
    await waitForLockWaiter();
  } finally {
    release();
  }
  await holder;
  return acting;
}

describe("the routes", () => {
  it("adds, changes and removes a text, and the order carries its texts in print order", async () => {
    const created = await order({ articles: ["Diskbänk", "Blandare"] });
    const [first, second] = created.rows;
    const after = await addText(created.order.id, { content: doc("Tack för ordern"), placement: "after_rows" });
    const underSecond = await addText(created.order.id, { content: doc("Monteras på plats"), placement: "row", rowId: second!.id });
    const before = await addText(created.order.id, {
      content: doc("Leverans till port 3", "Ring före ankomst"),
      placement: "before_rows",
      onDeliveryNote: true,
      onInvoice: true,
    });
    const underFirst = await addText(created.order.id, { content: doc("Skyddas med kartong"), placement: "row", rowId: first!.id, onOrderDocument: false });

    // The defaults: on the order's own document, nothing else.
    expect(after).toMatchObject({ placement: "after_rows", rowId: null, text: "Tack för ordern", onOrderDocument: true, onDeliveryNote: false, onInvoice: false });
    expect(after.content).toEqual(doc("Tack för ordern"));
    expect(Object.keys(after).sort()).toEqual(
      ["content", "createdAt", "id", "onDeliveryNote", "onInvoice", "onOrderDocument", "placement", "rowId", "text", "updatedAt"].sort()
    );
    // The server derives the plain text from the document.
    expect(before.text).toBe("Leverans till port 3\nRing före ankomst");

    // Print order: before the rows, the row texts in the rows' order, after.
    const card = await ok("GET", `/sales-orders/${created.order.id}`);
    expect((card.texts as OrderText[]).map((t) => t.id)).toEqual([before.id, underFirst.id, underSecond.id, after.id]);
    expect(card.texts[1]).toMatchObject({ placement: "row", rowId: first!.id, onOrderDocument: false });

    // PATCH: the wording, the place and a flag — the plain text follows.
    const patched = await ok("PATCH", `${texts(created.order.id)}/${after.id}`, { content: doc("Välkommen åter"), placement: "before_rows", onInvoice: true });
    expect(patched).toMatchObject({ id: after.id, placement: "before_rows", rowId: null, text: "Välkommen åter", onInvoice: true, onOrderDocument: true });
    // A row text moved to stand on its own loses its row.
    const freed = await ok("PATCH", `${texts(created.order.id)}/${underSecond.id}`, { placement: "after_rows" });
    expect(freed).toMatchObject({ placement: "after_rows", rowId: null });
    // …and back under a row.
    const moved = await ok("PATCH", `${texts(created.order.id)}/${underSecond.id}`, { placement: "row", rowId: first!.id });
    expect(moved).toMatchObject({ placement: "row", rowId: first!.id });

    expect((await call("DELETE", `${texts(created.order.id)}/${before.id}`)).statusCode).toBe(204);
    const left = (await ok("GET", `/sales-orders/${created.order.id}`)).texts as OrderText[];
    // Both row texts stand under the first row now: the older one first.
    expect(left.map((t) => t.id)).toEqual([after.id, underSecond.id, underFirst.id]);
  });

  it("answers 400 for a bad body, 404 for an unknown order, text or row", async () => {
    const created = await order();
    const other = await order();
    const content = doc("Hej");
    const bad = async (body: unknown) => {
      const res = await call("POST", texts(created.order.id), body);
      expect([JSON.stringify(body).slice(0, 60), res.statusCode, res.json().code]).toEqual([JSON.stringify(body).slice(0, 60), 400, "validation-failed"]);
    };
    await bad({ content, placement: "row" });
    await bad({ content, placement: "before_rows", rowId: created.rows[0]!.id });
    await bad({ text: "Hej", placement: "before_rows" });
    await bad({ content: { type: "doc", content: [] }, placement: "before_rows" });
    await bad({ content: doc("x".repeat(2001)), placement: "before_rows" });
    await bad({ content: { type: "doc", content: [{ type: "table" }] }, placement: "before_rows" });
    await bad({ content, placement: "before_rows", color: "red" });
    // Half a surrogate pair (a cut-off emoji) is not text — Postgres would
    // refuse the jsonb with a 500.
    await bad({ content: doc("abc\ud83d"), placement: "before_rows" });
    await bad({ content: doc("\ude00abc"), placement: "before_rows" });
    expect((await call("POST", texts(created.order.id), { content: doc("Hel \ud83d\ude00"), placement: "before_rows" })).statusCode).toBe(201);
    await ok("DELETE", `${texts(created.order.id)}/${(await ok("GET", `/sales-orders/${created.order.id}`)).texts[0].id}`);

    const unknownOrder = await call("POST", texts(crypto.randomUUID()), { content, placement: "before_rows" });
    expect([unknownOrder.statusCode, unknownOrder.json().code]).toEqual([404, "sales-order-not-found"]);
    const unknownRow = await call("POST", texts(created.order.id), { content, placement: "row", rowId: crypto.randomUUID() });
    expect([unknownRow.statusCode, unknownRow.json().code]).toEqual([404, "order-text-row-not-found"]);
    // Another order's row is not a row of this order.
    const foreignRow = await call("POST", texts(created.order.id), { content, placement: "row", rowId: other.rows[0]!.id });
    expect([foreignRow.statusCode, foreignRow.json().code]).toEqual([404, "order-text-row-not-found"]);

    const text = await addText(created.order.id, { content, placement: "before_rows" });
    const moveForeign = await call("PATCH", `${texts(created.order.id)}/${text.id}`, { placement: "row", rowId: other.rows[0]!.id });
    expect([moveForeign.statusCode, moveForeign.json().code]).toEqual([404, "order-text-row-not-found"]);
    // A text is reached through its own order only.
    for (const res of [
      await call("PATCH", `${texts(other.order.id)}/${text.id}`, { onInvoice: true }),
      await call("DELETE", `${texts(other.order.id)}/${text.id}`),
      await call("PATCH", `${texts(created.order.id)}/${crypto.randomUUID()}`, { onInvoice: true }),
      await call("DELETE", `${texts(created.order.id)}/${crypto.randomUUID()}`),
    ]) {
      expect([res.statusCode, res.json().code]).toEqual([404, "order-text-not-found"]);
    }
    const notUuid = await call("DELETE", `${texts(created.order.id)}/abc`);
    expect([notUuid.statusCode, notUuid.json().code]).toEqual([400, "validation-failed"]);
    expect(await db.select().from(salesOrderTexts)).toHaveLength(1);
  });

  it("the database itself refuses another order's row, a row text without a row and an empty text", async () => {
    const created = await order();
    const other = await order();
    const base = { salesOrderId: created.order.id, content: doc("Hej"), text: "Hej" };
    const refused = async (values: typeof salesOrderTexts.$inferInsert, constraint: string) => {
      const error = await db.insert(salesOrderTexts).values(values).then(
        () => null,
        (err: unknown) => err
      );
      expect(JSON.stringify(error) + String((error as { cause?: unknown } | null)?.cause), constraint).toContain(constraint);
    };
    await refused({ ...base, placement: "row", salesOrderRowId: other.rows[0]!.id }, "sales_order_texts_row_fk");
    await refused({ ...base, placement: "row", salesOrderRowId: null }, "sales_order_texts_placement_row");
    await refused({ ...base, placement: "before_rows", salesOrderRowId: created.rows[0]!.id }, "sales_order_texts_placement_row");
    await refused({ ...base, placement: "before_rows", text: "   " }, "sales_order_texts_text_length");
    await refused({ ...base, placement: "before_rows", text: "x".repeat(2001) }, "sales_order_texts_text_length");
    await db.insert(salesOrderTexts).values({ ...base, placement: "row", salesOrderRowId: created.rows[0]!.id });
  });
});

describe("the status whitelist", () => {
  it("allows a quote, an ordered quote, an open and a delivered order — not an invoiced, cancelled or lost one", async () => {
    const created = await order();
    const text = await addText(created.order.id, { content: doc("Hej"), placement: "before_rows" });
    for (const status of ["quote", "ordered", "confirmed", "in_production", "delivered"] as const) {
      await setStatus(created.order.id, status);
      await ok("PATCH", `${texts(created.order.id)}/${text.id}`, { content: doc(`Hej ${status}`) });
      const added = await addText(created.order.id, { content: doc("Ny"), placement: "after_rows" });
      await ok("DELETE", `${texts(created.order.id)}/${added.id}`);
    }
    for (const status of ["invoiced", "cancelled", "lost"] as const) {
      await setStatus(created.order.id, status);
      for (const res of [
        await call("POST", texts(created.order.id), { content: doc("Ny"), placement: "after_rows" }),
        await call("PATCH", `${texts(created.order.id)}/${text.id}`, { onInvoice: true }),
        await call("DELETE", `${texts(created.order.id)}/${text.id}`),
      ]) {
        expect([status, res.statusCode, res.json().code]).toEqual([status, 409, "order-text-locked"]);
      }
    }
    const [stored] = await db.select().from(salesOrderTexts);
    expect(stored).toMatchObject({ text: "Hej delivered", onInvoice: false });
  });
});

describe("the revision", () => {
  it("is bumped exactly when the order's own document changes, unless the caller opts out", async () => {
    const created = await order();
    const id = created.order.id;
    const revision = async () => (await header(id)).revision;
    const start = await revision();

    // On the order document: add, change, opt out, flag off, remove.
    const printed = await addText(id, { content: doc("Hej"), placement: "before_rows" });
    expect(await revision()).toBe(start + 1);
    await ok("PATCH", `${texts(id)}/${printed.id}`, { content: doc("Hej igen") });
    expect(await revision()).toBe(start + 2);
    await ok("PATCH", `${texts(id)}/${printed.id}`, { placement: "after_rows" });
    expect(await revision()).toBe(start + 3);
    await ok("PATCH", `${texts(id)}/${printed.id}`, { content: doc("Tyst ändring"), bumpRevision: false });
    expect(await revision()).toBe(start + 3);
    // The other flags alone never change the order's document.
    await ok("PATCH", `${texts(id)}/${printed.id}`, { onInvoice: true, onDeliveryNote: true });
    expect(await revision()).toBe(start + 3);
    // The same values again: nothing changed, nothing bumped, nothing logged.
    const updatedBefore = (await db.select().from(salesOrderTexts).where(eq(salesOrderTexts.id, printed.id)))[0]!.updatedAt;
    await ok("PATCH", `${texts(id)}/${printed.id}`, { content: doc("Tyst ändring"), placement: "after_rows", onInvoice: true });
    expect(await revision()).toBe(start + 3);
    expect((await db.select().from(salesOrderTexts).where(eq(salesOrderTexts.id, printed.id)))[0]!.updatedAt).toEqual(updatedBefore);
    // Taking it off the document changes the document; so does putting it back.
    await ok("PATCH", `${texts(id)}/${printed.id}`, { onOrderDocument: false });
    expect(await revision()).toBe(start + 4);
    await ok("PATCH", `${texts(id)}/${printed.id}`, { content: doc("Syns inte på ordern") });
    expect(await revision()).toBe(start + 4);
    await ok("PATCH", `${texts(id)}/${printed.id}`, { onOrderDocument: true });
    expect(await revision()).toBe(start + 5);
    await ok("DELETE", `${texts(id)}/${printed.id}?bumpRevision=false`);
    expect(await revision()).toBe(start + 5);

    // An internal text and one for the delivery note/invoice only: never.
    const internal = await addText(id, { content: doc("Intern"), placement: "before_rows", onOrderDocument: false });
    const invoiceOnly = await addText(id, { content: doc("Till fakturan"), placement: "row", rowId: created.rows[0]!.id, onOrderDocument: false, onInvoice: true, onDeliveryNote: true });
    await ok("PATCH", `${texts(id)}/${internal.id}`, { content: doc("Intern, ändrad"), placement: "after_rows" });
    await ok("PATCH", `${texts(id)}/${invoiceOnly.id}`, { onInvoice: false });
    await ok("DELETE", `${texts(id)}/${internal.id}`);
    expect(await revision()).toBe(start + 5);
    // A removed text that was on the document bumps.
    const last = await addText(id, { content: doc("Sista"), placement: "after_rows", bumpRevision: false });
    expect(await revision()).toBe(start + 5);
    await ok("DELETE", `${texts(id)}/${last.id}`);
    expect(await revision()).toBe(start + 6);
  });
});

describe("rows and texts", () => {
  it("a removed row takes its texts with it", async () => {
    const created = await order({ articles: ["Diskbänk", "Blandare"] });
    const [first, second] = created.rows;
    await addText(created.order.id, { content: doc("Under första"), placement: "row", rowId: first!.id });
    await addText(created.order.id, { content: doc("Också under första"), placement: "row", rowId: first!.id, onOrderDocument: false });
    const kept = await addText(created.order.id, { content: doc("Under andra"), placement: "row", rowId: second!.id });
    const free = await addText(created.order.id, { content: doc("Fristående"), placement: "before_rows" });
    await ok("DELETE", `/sales-orders/${created.order.id}/rows/${first!.id}`);
    const left = await db.select({ id: salesOrderTexts.id }).from(salesOrderTexts);
    expect(left.map((t) => t.id).sort()).toEqual([kept.id, free.id].sort());
  });

  it("Skapa kundorder från offert copies the texts, a row text onto its row's copy", async () => {
    const quote = await order({ confirm: false, articles: ["Diskbänk", "Blandare"] });
    const [first, second] = quote.rows;
    await addText(quote.order.id, { content: doc("Före"), placement: "before_rows", onDeliveryNote: true });
    await addText(quote.order.id, { content: doc("Under andra"), placement: "row", rowId: second!.id, onInvoice: true, onOrderDocument: false });
    await addText(quote.order.id, { content: doc("Under första"), placement: "row", rowId: first!.id });
    await addText(quote.order.id, { content: doc("Första efter"), placement: "after_rows" });
    await addText(quote.order.id, { content: doc("Andra efter"), placement: "after_rows", onOrderDocument: false });

    const made = (await ok("POST", `/sales-orders/${quote.order.id}/create-order`)) as { id: string };
    const copyRows = await db.select().from(salesOrderRows).where(eq(salesOrderRows.salesOrderId, made.id)).orderBy(asc(salesOrderRows.createdAt), asc(salesOrderRows.id));
    const copies = (await ok("GET", `/sales-orders/${made.id}`)).texts as (OrderText & { onInvoice: boolean; onDeliveryNote: boolean })[];
    const originals = (await ok("GET", `/sales-orders/${quote.order.id}`)).texts as OrderText[];
    // Same texts in the same order, every flag kept, new ids, the rows mapped.
    expect(copies.map((t) => [t.placement, t.text, t.onOrderDocument, t.onDeliveryNote, t.onInvoice])).toEqual([
      ["before_rows", "Före", true, true, false],
      ["row", "Under första", true, false, false],
      ["row", "Under andra", false, false, true],
      ["after_rows", "Första efter", true, false, false],
      ["after_rows", "Andra efter", false, false, false],
    ]);
    expect(copies.map((t) => t.rowId)).toEqual([null, copyRows[0]!.id, copyRows[1]!.id, null, null]);
    expect(copies.map((t) => t.content)).toEqual(originals.map((t) => t.content));
    expect(new Set([...copies, ...originals].map((t) => t.id)).size).toBe(10);
    // The quote keeps its own, and the copy starts at revision 1.
    expect(originals).toHaveLength(5);
    expect((await header(made.id)).revision).toBe(1);
  });
});

describe("the händelselogg", () => {
  it("logs text_added, text_updated and text_deleted on the order", async () => {
    const created = await order();
    const row = created.rows[0]!;
    const [articleRow] = await db.select().from(salesOrderRows).where(eq(salesOrderRows.id, row.id));
    const articleNumber = (await testArticleService.getArticle(articleRow!.articleId))!.articleNumber;
    const long = `${"Lång text ".repeat(12)}slut`;
    const text = await addText(created.order.id, { content: doc(long), placement: "row", rowId: row.id, onInvoice: true });
    const [added] = await audits(created.order.orderNumber, "text_added");
    expect(added).toMatchObject({ entityType: "sales_order" });
    expect(added!.detail).toEqual({
      placement: "row",
      articleNumber,
      text: `${long.slice(0, 80)}…`,
      onOrderDocument: true,
      onDeliveryNote: false,
      onInvoice: true,
    });
    expect(added!.userId).not.toBeNull();

    await ok("PATCH", `${texts(created.order.id)}/${text.id}`, { content: doc("Kort"), placement: "after_rows", onDeliveryNote: true });
    const [updated] = await audits(created.order.orderNumber, "text_updated");
    expect(updated!.detail).toEqual({
      before: { placement: "row", articleNumber, text: `${long.slice(0, 80)}…`, onOrderDocument: true, onDeliveryNote: false, onInvoice: true },
      after: { placement: "after_rows", articleNumber: null, text: "Kort", onOrderDocument: true, onDeliveryNote: true, onInvoice: true },
      contentChanged: true,
    });
    // A PATCH that changes nothing logs nothing.
    await ok("PATCH", `${texts(created.order.id)}/${text.id}`, { onDeliveryNote: true });
    expect(await audits(created.order.orderNumber, "text_updated")).toHaveLength(1);

    await ok("DELETE", `${texts(created.order.id)}/${text.id}`);
    const [deleted] = await audits(created.order.orderNumber, "text_deleted");
    expect(deleted!.detail).toEqual({ placement: "after_rows", articleNumber: null, text: "Kort", onOrderDocument: true, onDeliveryNote: true, onInvoice: true });
  });
});

describe("permissions", () => {
  it("writing needs Försäljning; a read-only account and other modules are refused", async () => {
    const created = await order();
    const text = await addText(created.order.id, { content: doc("Hej"), placement: "before_rows" });
    const seller = await userCookie(["forsaljning"]);
    const buyer = await userCookie(["inkop"]);
    const reader = await userCookie(["forsaljning"], true);
    const body = { content: doc("Ny"), placement: "after_rows" };

    const added = await call("POST", texts(created.order.id), body, seller);
    expect(added.statusCode).toBe(201);
    expect((await call("PATCH", `${texts(created.order.id)}/${text.id}`, { onInvoice: true }, seller)).statusCode).toBe(200);
    expect((await call("DELETE", `${texts(created.order.id)}/${added.json().id}`, undefined, seller)).statusCode).toBe(204);

    for (const res of [
      await call("POST", texts(created.order.id), body, buyer),
      await call("PATCH", `${texts(created.order.id)}/${text.id}`, { onInvoice: false }, buyer),
      await call("DELETE", `${texts(created.order.id)}/${text.id}`, undefined, buyer),
    ]) {
      expect(res.statusCode).toBe(403);
    }
    for (const res of [
      await call("POST", texts(created.order.id), body, reader),
      await call("PATCH", `${texts(created.order.id)}/${text.id}`, { onInvoice: false }, reader),
      await call("DELETE", `${texts(created.order.id)}/${text.id}`, undefined, reader),
    ]) {
      expect([res.statusCode, res.json().code]).toEqual([403, "read-only-account"]);
    }
    // The read-only account still reads the texts with the order.
    const card = await call("GET", `/sales-orders/${created.order.id}`, undefined, reader);
    expect(card.json().texts).toHaveLength(1);
    expect(card.json().texts[0]).toMatchObject({ onInvoice: true });
  });
});

describe("concurrency (row → header → text)", () => {
  it("a row removal and a change of a text on that row never deadlock", async () => {
    for (let round = 0; round < 4; round++) {
      const created = await order({ articles: ["Diskbänk", "Blandare"] });
      const [first, second] = created.rows;
      const text = await addText(created.order.id, { content: doc("Under raden"), placement: "row", rowId: first!.id });
      const [removal, change, addition, move] = await Promise.all([
        call("DELETE", `/sales-orders/${created.order.id}/rows/${first!.id}`),
        call("PATCH", `${texts(created.order.id)}/${text.id}`, { content: doc(`Ändrad ${round}`) }),
        call("POST", texts(created.order.id), { content: doc("Ny under raden"), placement: "row", rowId: first!.id }),
        call("PATCH", `${texts(created.order.id)}/${text.id}`, { placement: "row", rowId: second!.id }),
      ]);
      // Never a 500 (a deadlock is 40P01): each either made it before the
      // removal or finds the row/text gone.
      expect(removal.statusCode).toBe(204);
      expect([200, 404]).toContain(change.statusCode);
      expect([201, 404]).toContain(addition.statusCode);
      expect([200, 404]).toContain(move.statusCode);
      // Whatever is left belongs to a row that still exists.
      const left = await db.select().from(salesOrderTexts).where(eq(salesOrderTexts.salesOrderId, created.order.id));
      for (const t of left) expect(t.salesOrderRowId).toBe(second!.id);
    }
  });

  it("deterministically: a text change waits for a held row removal and then finds the text gone", async () => {
    const created = await order();
    const row = created.rows[0]!;
    const text = await addText(created.order.id, { content: doc("Under raden"), placement: "row", rowId: row.id });
    // The removal's own locks in its own order: row, header — then the
    // DELETE, whose cascade takes the text.
    const res = await whileHolding(
      async (tx) => {
        await tx.select().from(salesOrderRows).where(eq(salesOrderRows.id, row.id)).for("update");
        await tx.select().from(salesOrders).where(eq(salesOrders.id, created.order.id)).for("update");
        await tx.delete(salesOrderRows).where(eq(salesOrderRows.id, row.id));
      },
      () => call("PATCH", `${texts(created.order.id)}/${text.id}`, { content: doc("Ändrad") })
    );
    expect([res.statusCode, res.json().code]).toEqual([404, "order-text-not-found"]);
  });

  // Granskning 2026-12-15: the removal took the header before it reached
  // the row's Ställkostnad row — a writer on that row (a new text under it,
  // updateRow: the row, then the header) and the removal then each held what
  // the other wanted (40P01). Now every row the removal touches is locked
  // before the header.
  it("deterministically: a row removal takes its Ställkostnad row before the header", async () => {
    const created = await order();
    const main = created.rows[0]!;
    const [mainRow] = await db.select().from(salesOrderRows).where(eq(salesOrderRows.id, main.id));
    const { id: _id, ...copy } = mainRow!;
    const [setupRow] = await db.insert(salesOrderRows).values({ ...copy, setupForRowId: main.id }).returning();

    // Like a new text under the Ställkostnad row: the row FOR KEY SHARE,
    // then — once the removal waits — the header FOR UPDATE.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const hasLock = new Promise<void>((resolve) => (locked = resolve));
    const writer = db.transaction(async (tx) => {
      await tx.select({ id: salesOrderRows.id }).from(salesOrderRows).where(eq(salesOrderRows.id, setupRow!.id)).for("key share");
      locked();
      await gate;
      await tx.select({ id: salesOrders.id }).from(salesOrders).where(eq(salesOrders.id, created.order.id)).for("update");
    });
    await Promise.race([hasLock, writer]);
    const removal = call("DELETE", `/sales-orders/${created.order.id}/rows/${main.id}`);
    try {
      await waitForLockWaiter();
    } finally {
      release();
    }
    // With the header held by the removal the writer's last lock was a
    // deadlock; now it gets the header, commits and the removal goes on.
    await writer;
    expect((await removal).statusCode).toBe(204);
    expect(await db.select().from(salesOrderRows).where(eq(salesOrderRows.salesOrderId, created.order.id))).toEqual([]);
  });

  it("deterministically: a new row text waits for a delivery's hold on the row and the header's status decides", async () => {
    const created = await order();
    const row = created.rows[0]!;
    // Like a delivery/invoice that closes the order: row, then header.
    const res = await whileHolding(
      async (tx) => {
        await tx.select().from(salesOrderRows).where(eq(salesOrderRows.id, row.id)).for("update");
        await tx.update(salesOrders).set({ status: "invoiced" }).where(eq(salesOrders.id, created.order.id));
      },
      () => call("POST", texts(created.order.id), { content: doc("För sent"), placement: "row", rowId: row.id })
    );
    expect([res.statusCode, res.json().code]).toEqual([409, "order-text-locked"]);
    expect(await db.select().from(salesOrderTexts)).toHaveLength(0);
  });

  it("two texts added at once both land and bump the revision twice", async () => {
    const created = await order();
    const start = (await header(created.order.id)).revision;
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, i) => call("POST", texts(created.order.id), { content: doc(`Text ${i}`), placement: "row", rowId: created.rows[0]!.id }))
    );
    expect(results.map((r) => r.statusCode)).toEqual(Array(6).fill(201));
    expect((await header(created.order.id)).revision).toBe(start + 6);
  });
});

describe("the documents", () => {
  // One text per document flag and place, so each PDF can be asked exactly
  // which ones it printed.
  async function withTexts(created: Created) {
    const id = created.order.id;
    const rowId = created.rows[0]!.id;
    await addText(id, { content: doc("ORDER-FÖRE"), placement: "before_rows" });
    await addText(id, { content: doc("ORDER-RAD"), placement: "row", rowId });
    await addText(id, { content: doc("ORDER-EFTER"), placement: "after_rows" });
    await addText(id, { content: doc("FÖLJESEDEL-FÖRE"), placement: "before_rows", onOrderDocument: false, onDeliveryNote: true });
    await addText(id, { content: doc("FÖLJESEDEL-RAD"), placement: "row", rowId, onOrderDocument: false, onDeliveryNote: true });
    await addText(id, { content: doc("FÖLJESEDEL-EFTER"), placement: "after_rows", onOrderDocument: false, onDeliveryNote: true });
    await addText(id, { content: doc("FAKTURA-FÖRE"), placement: "before_rows", onOrderDocument: false, onInvoice: true });
    await addText(id, { content: doc("FAKTURA-RAD"), placement: "row", rowId, onOrderDocument: false, onInvoice: true });
    await addText(id, { content: doc("FAKTURA-EFTER"), placement: "after_rows", onOrderDocument: false, onInvoice: true });
    await addText(id, { content: doc("INTERN-TEXT"), placement: "before_rows", onOrderDocument: false });
    await addText(id, { content: doc("INTERN-RAD"), placement: "row", rowId, onOrderDocument: false });
  }
  const KINDS = ["ORDER", "FÖLJESEDEL", "FAKTURA"] as const;
  function expectOnly(printed: string, kind: (typeof KINDS)[number] | null) {
    for (const k of KINDS) {
      for (const place of ["FÖRE", "RAD", "EFTER"]) {
        if (k === kind) expect(printed, `${k}-${place}`).toContain(`${k}-${place}`);
        else expect(printed, `${k}-${place}`).not.toContain(`${k}-${place}`);
      }
    }
    expect(printed).not.toContain("INTERN");
  }

  it("the quote and the order confirmation print the order document's texts, in their places", async () => {
    const quote = await order({ confirm: false });
    await withTexts(quote);
    const printedQuote = await pdf(`/sales-orders/${quote.order.id}/pdf?variant=quote`);
    expectOnly(printedQuote, "ORDER");
    const at = (piece: string) => printedQuote.indexOf(piece);
    expect(at("ORDER-FÖRE")).toBeLessThan(at("Diskbänk"));
    expect(at("Diskbänk")).toBeLessThan(at("ORDER-RAD"));
    expect(at("ORDER-RAD")).toBeLessThan(at("Summa exkl. moms"));
    expect(at("Summa inkl. moms")).toBeLessThan(at("ORDER-EFTER"));

    const confirmed = await order();
    await withTexts(confirmed);
    expectOnly(await pdf(`/sales-orders/${confirmed.order.id}/pdf?variant=confirmation`), "ORDER");
    // The pick list has no texts at all.
    expectOnly(await pdf(`/sales-orders/${confirmed.order.id}/pick-list`), null);
  });

  it("the delivery note prints the Följesedel texts — also for a row that was undone", async () => {
    const created = await order();
    await withTexts(created);
    const delivery = await deliverAll(created);
    const printed = await pdf(`/deliveries/${delivery.id}/pdf`);
    expectOnly(printed, "FÖLJESEDEL");
    expect(printed.indexOf("FÖLJESEDEL-FÖRE")).toBeLessThan(printed.indexOf("Diskbänk"));
    expect(printed.indexOf("Diskbänk")).toBeLessThan(printed.indexOf("FÖLJESEDEL-RAD"));
    expect(printed.indexOf("FÖLJESEDEL-RAD")).toBeLessThan(printed.indexOf("FÖLJESEDEL-EFTER"));

    const rows = await ok("GET", `/deliveries/${delivery.id}/rows`);
    for (const row of rows.rows ?? rows) await ok("POST", `/sales-orders/${created.order.id}/deliveries/${delivery.id}/rows/${row.id}/undo`, {});
    const undone = await pdf(`/deliveries/${delivery.id}/pdf`);
    expect(undone).toContain("Ångrad");
    expectOnly(undone, "FÖLJESEDEL");
  });

  it("the invoice prints the Faktura texts and freezes them at Utfärda; the credit note prints none", async () => {
    const created = await order();
    await withTexts(created);
    await deliverAll(created);
    // A text for the invoice can still be written on the delivered order.
    expect((await header(created.order.id)).status).toBe("delivered");
    const late = await addText(created.order.id, { content: doc("FAKTURA-SENT TILLAGD"), placement: "after_rows", onOrderDocument: false, onInvoice: true });

    const invoice = await invoiceFor(created.customerId, [created]);
    await ok("POST", `/invoices/${invoice.id}/issue`, {});
    const issued = await pdf(`/invoices/${invoice.id}/pdf`);
    expectOnly(issued, "FAKTURA");
    expect(issued).toContain("FAKTURA-SENT TILLAGD");
    // One order on the invoice: no order number in front of the texts.
    expect(issued).not.toContain(`${created.order.orderNumber}: `);
    expect(issued.indexOf("FAKTURA-FÖRE")).toBeLessThan(issued.indexOf("FAKTURA-RAD"));
    expect(issued.indexOf("Att betala")).toBeLessThan(issued.indexOf("FAKTURA-EFTER"));

    // The order is Fakturerad now: its texts are closed. Change them behind
    // the API's back all the same — the issued invoice is the archived PDF.
    expect((await call("PATCH", `${texts(created.order.id)}/${late.id}`, { content: doc("ÄNDRAD") })).statusCode).toBe(409);
    await db.update(salesOrderTexts).set({ content: doc("ÄNDRAD EFTER UTFÄRDA"), text: "ÄNDRAD EFTER UTFÄRDA" }).where(eq(salesOrderTexts.id, late.id));
    await db.delete(salesOrderTexts).where(and(eq(salesOrderTexts.salesOrderId, created.order.id), eq(salesOrderTexts.text, "FAKTURA-RAD")));
    const again = await pdf(`/invoices/${invoice.id}/pdf`);
    expect(again).toContain("FAKTURA-SENT TILLAGD");
    expect(again).toContain("FAKTURA-RAD");
    expect(again).not.toContain("ÄNDRAD EFTER UTFÄRDA");
    expect(await db.select({ id: invoiceDocuments.id }).from(invoiceDocuments).where(eq(invoiceDocuments.invoiceId, invoice.id))).toHaveLength(1);

    // The credit note: none of the order's texts (the live ones included).
    const credit = (await ok("POST", `/invoices/${invoice.id}/credit`, {})) as { id: string };
    await ok("POST", `/invoices/${credit.id}/issue`, {});
    const creditText = await pdf(`/invoices/${credit.id}/pdf`);
    expect(creditText).toContain("Kreditfaktura");
    expectOnly(creditText, null);
    expect(creditText).not.toContain("ÄNDRAD EFTER UTFÄRDA");
    expect(creditText).not.toContain("FAKTURA-SENT");
  });

  it("an invoice with rows from two orders leads each freestanding text with its order's number", async () => {
    const first = await order();
    const second = await order({ customerId: first.customerId, articles: ["Blandare"] });
    await addText(first.order.id, { content: doc("Märk godset A"), placement: "before_rows", onOrderDocument: false, onInvoice: true });
    await addText(first.order.id, { content: doc("Radtext A"), placement: "row", rowId: first.rows[0]!.id, onOrderDocument: false, onInvoice: true });
    await addText(second.order.id, { content: doc("Märk godset B"), placement: "after_rows", onOrderDocument: false, onInvoice: true });
    await addText(second.order.id, { content: doc("Inte på fakturan"), placement: "after_rows" });
    await deliverAll(first);
    await deliverAll(second);
    const invoice = await invoiceFor(first.customerId, [first, second]);
    await ok("POST", `/invoices/${invoice.id}/issue`, {});
    const printed = await pdf(`/invoices/${invoice.id}/pdf`);
    expect(printed).toContain(`${first.order.orderNumber}: Märk godset A`);
    expect(printed).toContain(`${second.order.orderNumber}: Märk godset B`);
    // A row text stands under its row — the row already names its order.
    expect(printed).toContain("Radtext A");
    expect(printed).not.toContain(`: Radtext A`);
    expect(printed).not.toContain("Inte på fakturan");
  });

  it("EN läsare: salesTextsForDocument groups per order and document", async () => {
    const created = await order();
    await withTexts(created);
    const other = await order();
    const forInvoice = await salesTextsForDocument(db, [created.order.id, other.order.id], "invoice");
    expect([...forInvoice.keys()]).toEqual([created.order.id]);
    const grouped = forInvoice.get(created.order.id)!;
    expect(grouped.before.map(orderTextPlainText)).toEqual(["FAKTURA-FÖRE"]);
    expect(grouped.after.map(orderTextPlainText)).toEqual(["FAKTURA-EFTER"]);
    expect([...grouped.byRowId.entries()].map(([rowId, list]) => [rowId, list.map(orderTextPlainText)])).toEqual([[created.rows[0]!.id, ["FAKTURA-RAD"]]]);
    expect((await salesTextsForDocument(db, [], "order_document")).size).toBe(0);
  });
});

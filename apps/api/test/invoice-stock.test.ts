import {
  createArticleSchema,
  createCustomerSchema,
  createInvoiceSchema,
  createQuoteSchema,
  createStockCountSchema,
  createStockLocationSchema,
  deliverBatchSchema,
  listStockTransactionsQuerySchema,
  updateSystemSettingsSchema,
} from "@navet/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  articles,
  auditLog,
  db,
  invoiceRowLocations,
  invoiceRows,
  invoices,
  numberSeries,
  permissionGroups,
  stockBatches,
  stockLocations,
  stockTransactions,
  systemSettings,
  verifications,
} from "@navet/db";
import { buildApp } from "../src/app.js";
import { createArticleRepository } from "../src/modules/article/repository/article.repository.js";
import { createArticleService } from "../src/modules/article/service/article.service.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createVerificationPoster } from "../src/modules/economy/service/verification-poster.js";
import { createMailRepository } from "../src/modules/mail/repository/mail.repository.js";
import { createMailService } from "../src/modules/mail/service/mail.service.js";
import { createRegisterRepository } from "../src/modules/register/repository/register.repository.js";
import { createRegisterService } from "../src/modules/register/service/register.service.js";
import { createInvoiceRepository } from "../src/modules/sales/repository/invoice.repository.js";
import { createSalesRepository } from "../src/modules/sales/repository/sales.repository.js";
import { createInvoiceService } from "../src/modules/sales/service/invoice.service.js";
import { resolvePrice } from "../src/modules/sales/service/price-resolver.js";
import {
  InvoiceStockNotDrawnError,
  InvoiceStockReturnAmbiguousError,
  InvoiceStockSerialAtDeliveryError,
} from "../src/modules/sales/service/sales.errors.js";
import { createSalesService } from "../src/modules/sales/service/sales.service.js";
import { createStockCountRepository } from "../src/modules/stock/repository/stock-count.repository.js";
import { createStockRepository } from "../src/modules/stock/repository/stock.repository.js";
import { SerialAlreadyInStockError } from "../src/modules/stock/service/batch.errors.js";
import { BATCH_TRACKING_ENABLED_KEY } from "../src/modules/stock/service/batch-tracking.js";
import { createStockService, LocationUnderStockCountError } from "../src/modules/stock/service/stock.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { parsed } from "./helpers/parsed.js";
import { pdfText } from "./helpers/pdf.js";
import { DEFAULT_POSTING_SETTINGS, setupPostingBaseline, testDocumentPdfService, testSystemService } from "./helpers/services.js";
import { waitForLockWaiter } from "./helpers/year-end.js";

// Dra från lagret (0259): an invoice made by hand takes its goods out of
// stock at Utfärda — in the issue's own transaction, only for the rows with a
// stocked article that bill no order row — and its credit note can put them
// back where they were taken from.

const articleService = createArticleService(createArticleRepository(db));
const stockService = createStockService(createStockRepository(db));
const authRepo = createAuthRepository(db);
const auditRepository = createAuditRepository(db);
const mailService = createMailService(createMailRepository(db), testSystemService, () => ({ async sendMail() {} }));
const salesService = createSalesService(
  createSalesRepository(db),
  createRegisterService(createRegisterRepository(db)),
  mailService,
  testDocumentPdfService,
  stockService,
  articleService,
  testSystemService,
  (query) => resolvePrice(db, query),
  auditRepository
);
const invoiceService = createInvoiceService(
  createInvoiceRepository(db),
  mailService,
  testDocumentPdfService,
  createVerificationPoster({ read: async () => ({ ...DEFAULT_POSTING_SETTINGS }) }),
  auditRepository,
  articleService
);
const countRepo = createStockCountRepository(db);

const TABLES = sql`TRUNCATE posting_rules, verification_rows, verifications, verification_counters, verification_series, accounting_periods, fiscal_years, accounts, invoice_row_locations, invoice_rows, invoices, audit_log, stock_count_rows, stock_count_sessions, delivery_rows, deliveries, sales_order_rows, sales_orders, customers, stock_transactions, stock_batches, stock_locations, warehouses, bom_components, articles, users CASCADE`;
const resetSetting = () => db.delete(systemSettings).where(eq(systemSettings.key, BATCH_TRACKING_ENABLED_KEY));
const DELETE_GROUPS = sql`DELETE FROM permission_groups WHERE code LIKE 'INVST%'`;

let user: { id: string };
let warehouseId: string;
let customerId: string;

beforeEach(async () => {
  await db.execute(TABLES);
  await db.execute(DELETE_GROUPS);
  await resetSetting();
  await setupPostingBaseline();
  await testSystemService.updateSettings(parsed(updateSystemSettingsSchema, { batchTrackingEnabled: true }));
  user = await authRepo.create({ email: `inv-stock-${crypto.randomUUID()}@example.com`, passwordHash: "not-a-real-hash", name: "Säljare", role: "admin" });
  warehouseId = (await stockService.createWarehouse({ name: "Huvudlager", active: true }))!.id;
  customerId = (await salesService.createCustomer(parsed(createCustomerSchema, { name: "Exempelkund AB", active: true }))).id;
});

const app = buildApp();
afterAll(async () => {
  await db.execute(TABLES);
  await db.execute(DELETE_GROUPS);
  await resetSetting();
  await app.close();
});

const makeLocation = async (name: string, patch: Record<string, unknown> = {}) =>
  (await stockService.createLocation(parsed(createStockLocationSchema, { warehouseId, name, active: true, ...patch })))!;
let n = 0;
const makeArticle = (patch: Record<string, unknown> = {}) =>
  articleService.createArticle(
    parsed(createArticleSchema, { articleNumber: `FL-${++n}-${crypto.randomUUID().slice(0, 6)}`, name: "Beslag", type: "purchased", active: true, ...patch })
  );
const adjust = (articleId: string, locationId: string, quantityDelta: number, batchNumber?: string) =>
  stockService.recordTransaction({ articleId, locationId, quantityDelta, transactionType: "inventory_adjustment", batchNumber });
const DAY = 24 * 60 * 60 * 1000;
const age = (batchNumber: string, days: number) =>
  db.update(stockBatches).set({ createdAt: new Date(Date.now() - days * DAY) }).where(eq(stockBatches.batchNumber, batchNumber));

type Row = { articleId?: string | null; quantity: number; description?: string; salesOrderRowId?: string };
const createInvoice = async (rows: Row[], drawStock?: boolean) =>
  (await invoiceService.create(
    parsed(createInvoiceSchema, { customerId, drawStock, rows: rows.map((r) => ({ description: "Rad", unitPrice: 100, ...r })) }),
    user.id
  ))!;
const issue = async (id: string) => (await invoiceService.issue(id, user.id))!;
const invoiceOf = async (id: string) => (await invoiceService.getInvoice(id))!;
const createCredit = async (invoiceId: string) => (await invoiceService.createCredit(invoiceId, {}, user.id))!;

// "<place>[/<batch>]=<quantity>" for what stands in stock, sorted.
async function inStock(articleId: string) {
  const rows = await db
    .select({ place: stockLocations.name, number: stockBatches.batchNumber, quantity: sql<string>`sum(${stockTransactions.quantityDelta})` })
    .from(stockTransactions)
    .innerJoin(stockLocations, eq(stockLocations.id, stockTransactions.locationId))
    .leftJoin(stockBatches, eq(stockBatches.id, stockTransactions.batchId))
    .where(eq(stockTransactions.articleId, articleId))
    .groupBy(stockLocations.name, stockBatches.batchNumber)
    .having(sql`sum(${stockTransactions.quantityDelta}) <> 0`);
  return rows.map((r) => `${r.place}${r.number ? `/${r.number}` : ""}=${Number(r.quantity)}`).sort();
}
const invoiceMovements = (invoiceId: string) =>
  db
    .select()
    .from(stockTransactions)
    .where(eq(stockTransactions.referenceId, invoiceId))
    .orderBy(asc(stockTransactions.createdAt), asc(stockTransactions.id));
const statusOf = async (id: string) => (await db.select().from(invoices).where(eq(invoices.id, id)))[0]!;

// A confirmed order row for `quantity`, delivered.
async function deliveredOrder(articleId: string, quantity: number) {
  const { order, rows } = await salesService.createQuote(
    parsed(createQuoteSchema, { customerId, confirm: true, rows: [{ articleId, quantity, unitPrice: 100 }] }),
    user.id
  );
  const rowId = rows[0]!.id;
  await salesService.deliverBatch(order.id, parsed(deliverBatchSchema, { rows: [{ rowId, quantity }] }), user.id);
  return rowId;
}

describe("Utfärda with Dra från lagret", () => {
  it("draws nothing on the draft, and the row's quantity at Utfärda — logged on the invoice", async () => {
    const [a1, b2] = [await makeLocation("A1"), await makeLocation("B2")];
    const article = await makeArticle({ defaultLocationId: a1.id });
    await adjust(article.id, a1.id, 3);
    await adjust(article.id, b2.id, 10);

    const draft = await createInvoice([{ articleId: article.id, quantity: 5 }], true);
    expect(draft.drawStock).toBe(true);
    expect(await inStock(article.id)).toEqual(["A1=3", "B2=10"]);

    const issued = await issue(draft.id);
    expect(issued.invoiceNumber).toMatch(/^FA-/);
    expect(await inStock(article.id)).toEqual(["B2=8"]);
    const moved = await invoiceMovements(draft.id);
    expect(moved.map((m) => [m.transactionType, Number(m.quantityDelta), m.unitCost, m.createdBy])).toEqual(
      expect.arrayContaining([
        ["sales_delivery", -3, null, user.id],
        ["sales_delivery", -2, null, user.id],
      ])
    );
    expect(moved).toHaveLength(2);

    const detail = await invoiceOf(draft.id);
    expect(detail.rows[0]!.stockLocations).toEqual([
      { warehouseName: "Huvudlager", locationName: "A1", quantity: 3, batchNumber: null, batchKind: null },
      { warehouseName: "Huvudlager", locationName: "B2", quantity: 2, batchNumber: null, batchKind: null },
    ]);
    // The stock log names the invoice as its document.
    const log = await stockService.listTransactions(parsed(listStockTransactionsQuerySchema, { articleId: article.id, type: "sales_delivery" }));
    expect(log.rows.map((r) => r.reference)).toEqual([
      { kind: "invoice", id: draft.id, number: issued.invoiceNumber },
      { kind: "invoice", id: draft.id, number: issued.invoiceNumber },
    ]);
    const [event] = await db.select().from(auditLog).where(and(eq(auditLog.entityType, "invoice"), eq(auditLog.action, "issued")));
    expect(event!.detail).toMatchObject({ stock: [{ articleNumber: article.articleNumber, quantity: 5 }] });
  });

  it("leaves the stock alone without the bock, and it can be ticked and unticked on the draft", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id });
    await adjust(article.id, a1.id, 10);

    const plain = await createInvoice([{ articleId: article.id, quantity: 2 }]);
    expect(plain.drawStock).toBe(false);
    await issue(plain.id);
    expect(await inStock(article.id)).toEqual(["A1=10"]);

    const ticked = await createInvoice([{ articleId: article.id, quantity: 2 }]);
    await invoiceService.updateHeader(ticked.id, { drawStock: true }, user.id);
    await issue(ticked.id);
    expect(await inStock(article.id)).toEqual(["A1=8"]);
    // Locked once issued, like the rest of the header.
    await expect(invoiceService.updateHeader(ticked.id, { drawStock: false }, user.id)).rejects.toThrow();

    const unticked = await createInvoice([{ articleId: article.id, quantity: 2 }], true);
    await invoiceService.updateHeader(unticked.id, { drawStock: false }, user.id);
    await issue(unticked.id);
    expect(await inStock(article.id)).toEqual(["A1=8"]);
  });

  it("never draws an order row (delivered already), a tjänst or a row without an article", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id });
    const service = await makeArticle({ type: "service" });
    await adjust(article.id, a1.id, 10);
    const orderRowId = await deliveredOrder(article.id, 4);
    expect(await inStock(article.id)).toEqual(["A1=6"]);

    const invoice = await createInvoice(
      [
        { salesOrderRowId: orderRowId, articleId: article.id, quantity: 4 },
        { articleId: service.id, quantity: 2 },
        { quantity: 1, description: "Avgift" },
        { articleId: article.id, quantity: 1 },
      ],
      true
    );
    await issue(invoice.id);
    expect(await inStock(article.id)).toEqual(["A1=5"]);
    const moved = await invoiceMovements(invoice.id);
    expect(moved.map((m) => [m.articleId, Number(m.quantityDelta)])).toEqual([[article.id, -1]]);
  });

  it("books a shortage as a minus on the article's place", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id });
    await adjust(article.id, a1.id, 1);
    const invoice = await createInvoice([{ articleId: article.id, quantity: 4 }], true);
    await issue(invoice.id);
    expect(await inStock(article.id)).toEqual(["A1=-3"]);
  });

  it("two rows of one article share the stock, and an emptied temporary place is put out of use", async () => {
    const [a1, t1] = [await makeLocation("A1"), await makeLocation("T1", { fixed: false })];
    const article = await makeArticle({ defaultLocationId: a1.id });
    await adjust(article.id, a1.id, 3);
    await adjust(article.id, t1.id, 4);
    const invoice = await createInvoice([{ articleId: article.id, quantity: 5 }, { articleId: article.id, quantity: 2 }], true);
    await issue(invoice.id);
    expect(await inStock(article.id)).toEqual([]);
    expect((await db.select().from(stockLocations).where(eq(stockLocations.id, t1.id)))[0]!.active).toBe(false);
  });

  it("a refused draw rolls the whole issue back — no number, no verifikat, no stock", async () => {
    const [a1, b2] = [await makeLocation("A1"), await makeLocation("B2")];
    const [free, counted] = [await makeArticle({ defaultLocationId: a1.id }), await makeArticle({ defaultLocationId: b2.id })];
    await adjust(free.id, a1.id, 5);
    await adjust(counted.id, b2.id, 5);
    await countRepo.createSession(parsed(createStockCountSchema, { locationId: b2.id, blocksTransactions: true }), user.id);
    const nextNumber = async () => (await db.select().from(numberSeries).where(eq(numberSeries.key, "invoice")))[0]?.nextNumber;
    const before = await nextNumber();

    const invoice = await createInvoice([{ articleId: free.id, quantity: 1 }, { articleId: counted.id, quantity: 1 }], true);
    await expect(issue(invoice.id)).rejects.toThrow(LocationUnderStockCountError);
    expect(await statusOf(invoice.id)).toMatchObject({ status: "draft", invoiceNumber: null, verificationId: null });
    expect(await inStock(free.id)).toEqual(["A1=5"]);
    expect(await nextNumber()).toBe(before);
    expect(await db.select().from(verifications)).toHaveLength(0);
    expect(await db.select().from(invoiceRowLocations)).toHaveLength(0);
  });

  it("draws the oldest batches first and prints them on the invoice", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id, tracking: "batch" });
    await adjust(article.id, a1.id, 6, "NY");
    await adjust(article.id, a1.id, 5, "GAMMAL");
    await age("GAMMAL", 30);
    const invoice = await createInvoice([{ articleId: article.id, quantity: 7 }], true);
    await issue(invoice.id);
    expect(await inStock(article.id)).toEqual(["A1/NY=4"]);
    expect(pdfText((await invoiceService.renderPdf(invoice.id)).content)).toContain("Batch: GAMMAL (5), NY (2)");

    // Spårbarhet: the batch left on the invoice.
    const [batch] = await db.select().from(stockBatches).where(eq(stockBatches.batchNumber, "GAMMAL"));
    const trace = await stockService.traceBatch(batch!.id);
    expect(trace.forward.deliveries).toMatchObject([
      { invoiceId: invoice.id, deliveryNumber: (await statusOf(invoice.id)).invoiceNumber, customerName: "Exempelkund AB", quantity: 5, orderNumber: null },
    ]);
  });

  it("draws serial numbers from stock, and refuses an article numbered at the delivery", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id, tracking: "serial" });
    for (const number of ["SN-1", "SN-2", "SN-3"]) await adjust(article.id, a1.id, 1, number);
    await age("SN-1", 3);
    await age("SN-2", 2);
    const invoice = await createInvoice([{ articleId: article.id, quantity: 2 }], true);
    await issue(invoice.id);
    expect(await inStock(article.id)).toEqual(["A1/SN-3=1"]);
    expect(pdfText((await invoiceService.renderPdf(invoice.id)).content)).toContain("Serienummer: SN-1, SN-2");

    const atDelivery = await makeArticle({ defaultLocationId: a1.id, tracking: "serial", serialAssignedAt: "delivery" });
    await adjust(atDelivery.id, a1.id, 3);
    const refused = await createInvoice([{ articleId: atDelivery.id, quantity: 1 }], true);
    await expect(issue(refused.id)).rejects.toThrow(InvoiceStockSerialAtDeliveryError);
    expect((await statusOf(refused.id)).status).toBe("draft");
    expect(await inStock(atDelivery.id)).toEqual(["A1=3"]);
  });

  it("waits for a delivery of the same article instead of deadlocking with it", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id });
    await adjust(article.id, a1.id, 10);
    const orderRowId = await deliveredOrder(article.id, 2);
    // Bills an order row (locked by the issue) AND draws a free one.
    const invoice = await createInvoice([{ salesOrderRowId: orderRowId, articleId: article.id, quantity: 2 }, { articleId: article.id, quantity: 3 }], true);
    let issuing: Promise<unknown>;
    await db.transaction(async (tx) => {
      // As deliverBatch holds it: the article first, then the order row.
      await tx.select().from(articles).where(eq(articles.id, article.id)).for("no key update");
      issuing = issue(invoice.id);
      issuing.catch(() => {});
      await waitForLockWaiter();
      await tx.execute(sql`SELECT id FROM sales_order_rows WHERE id = ${orderRowId} FOR UPDATE NOWAIT`);
    });
    await issuing!;
    expect(await inStock(article.id)).toEqual(["A1=5"]);
  });
});

describe("Lägg tillbaka i lagret on the credit note", () => {
  // The credit note with the bock set, optionally with another quantity.
  async function creditOf(invoiceId: string, quantity?: number) {
    const credit = await createCredit(invoiceId);
    if (quantity !== undefined) {
      const [row] = (await invoiceOf(credit.id)).rows;
      await invoiceService.updateRow(credit.id, row!.id, { quantity }, user.id);
    }
    await invoiceService.updateHeader(credit.id, { drawStock: true }, user.id);
    return credit.id;
  }

  it("is off by default, and puts the goods back on the places they came from", async () => {
    const [a1, t1] = [await makeLocation("A1"), await makeLocation("T1", { fixed: false })];
    const article = await makeArticle({ defaultLocationId: a1.id });
    await adjust(article.id, a1.id, 3);
    await adjust(article.id, t1.id, 2);
    const invoice = await createInvoice([{ articleId: article.id, quantity: 5 }], true);
    await issue(invoice.id);
    expect(await inStock(article.id)).toEqual([]);

    const untouched = await createCredit(invoice.id);
    const detail = await invoiceOf(untouched.id);
    expect(detail).toMatchObject({ drawStock: false, creditedInvoiceDrewStock: true });

    await invoiceService.updateHeader(untouched.id, { drawStock: true }, user.id);
    await issue(untouched.id);
    expect(await inStock(article.id)).toEqual(["A1=3", "T1=2"]);
    expect((await db.select().from(stockLocations).where(eq(stockLocations.id, t1.id)))[0]!.active).toBe(true);
    const moved = await invoiceMovements(untouched.id);
    expect(moved.every((m) => m.transactionType === "sales_delivery" && Number(m.quantityDelta) > 0 && m.unitCost === null)).toBe(true);
  });

  it("puts part of a row back, and never more than was drawn over several credit notes", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id });
    await adjust(article.id, a1.id, 10);
    const invoice = await createInvoice([{ articleId: article.id, quantity: 6 }], true);
    await issue(invoice.id);
    await issue(await creditOf(invoice.id, 2));
    expect(await inStock(article.id)).toEqual(["A1=6"]);

    // A second one with a higher quantity at a lower price: only 4 are out.
    const second = await createCredit(invoice.id);
    const [row] = (await invoiceOf(second.id)).rows;
    await invoiceService.updateRow(second.id, row!.id, { quantity: 6, unitPrice: 50 }, user.id);
    await invoiceService.updateHeader(second.id, { drawStock: true }, user.id);
    await issue(second.id);
    expect(await inStock(article.id)).toEqual(["A1=10"]);
  });

  it("puts batches back, all of them or none guessed", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id, tracking: "batch" });
    await adjust(article.id, a1.id, 5, "GAMMAL");
    await adjust(article.id, a1.id, 5, "NY");
    await age("GAMMAL", 30);
    const mixed = await createInvoice([{ articleId: article.id, quantity: 7 }], true);
    await issue(mixed.id);

    const part = await creditOf(mixed.id, 1);
    await expect(issue(part)).rejects.toThrow(InvoiceStockReturnAmbiguousError);
    expect((await statusOf(part)).status).toBe("draft");
    expect(await inStock(article.id)).toEqual(["A1/NY=3"]);
    // Without the bock the same credit note goes through.
    await invoiceService.updateHeader(part, { drawStock: false }, user.id);
    await issue(part);
    expect(await inStock(article.id)).toEqual(["A1/NY=3"]);

    // One batch: part of it is no guess — and the trace shows what is still out.
    const single = await createInvoice([{ articleId: article.id, quantity: 3 }], true);
    await issue(single.id);
    await issue(await creditOf(single.id, 1));
    expect(await inStock(article.id)).toEqual(["A1/NY=1"]);
    const [batch] = await db.select().from(stockBatches).where(eq(stockBatches.batchNumber, "NY"));
    const trace = await stockService.traceBatch(batch!.id);
    expect(trace.forward.deliveries.map((d) => [d.invoiceId, d.quantity])).toEqual([[mixed.id, 2], [single.id, 2]]);
  });

  it("refuses a serial number that has come back some other way", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id, tracking: "serial" });
    await adjust(article.id, a1.id, 1, "SN-77");
    const invoice = await createInvoice([{ articleId: article.id, quantity: 1 }], true);
    await issue(invoice.id);
    await adjust(article.id, a1.id, 1, "SN-77");
    const credit = await creditOf(invoice.id);
    await expect(issue(credit)).rejects.toThrow(SerialAlreadyInStockError);
    expect((await statusOf(credit)).status).toBe("draft");
    expect(await inStock(article.id)).toEqual(["A1/SN-77=1"]);
  });

  it("is refused when the credited invoice drew nothing, and skips a row added by hand", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id });
    await adjust(article.id, a1.id, 10);
    const plain = await createInvoice([{ articleId: article.id, quantity: 2 }]);
    await issue(plain.id);
    const credit = await createCredit(plain.id);
    expect((await invoiceOf(credit.id)).creditedInvoiceDrewStock).toBe(false);
    await expect(invoiceService.updateHeader(credit.id, { drawStock: true }, user.id)).rejects.toThrow(InvoiceStockNotDrawnError);

    const drawn = await createInvoice([{ articleId: article.id, quantity: 2 }], true);
    await issue(drawn.id);
    const byHand = await createCredit(drawn.id);
    const [mirrored] = (await invoiceOf(byHand.id)).rows;
    await invoiceService.deleteRow(byHand.id, mirrored!.id, user.id);
    await invoiceService.addRow(byHand.id, { articleId: article.id, description: "Egen rad", quantity: 1, unitPrice: 100 }, user.id);
    await invoiceService.updateHeader(byHand.id, { drawStock: true }, user.id);
    await issue(byHand.id);
    expect(await inStock(article.id)).toEqual(["A1=8"]);
  });

  it("two credit notes issued at once put the goods back once", async () => {
    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id });
    await adjust(article.id, a1.id, 4);
    const invoice = await createInvoice([{ articleId: article.id, quantity: 4 }], true);
    await issue(invoice.id);
    // Half the price each, so the amounts fit within the invoice.
    const credits = [];
    for (let i = 0; i < 2; i++) {
      const id = await creditOf(invoice.id);
      const [row] = (await invoiceOf(id)).rows;
      await invoiceService.updateRow(id, row!.id, { unitPrice: 50 }, user.id);
      credits.push(id);
    }
    await Promise.all(credits.map(issue));
    expect(await inStock(article.id)).toEqual(["A1=4"]);
  });
});

describe("over HTTP", () => {
  it("takes the bock on POST and PATCH and answers the refusals in Swedish", async () => {
    const authService = createAuthService(authRepo, "unused", auditRepository);
    const [group] = await db
      .insert(permissionGroups)
      .values({ code: `INVST${crypto.randomUUID().slice(0, 8)}`, name: "Säljare", permissions: ["forsaljning"] })
      .returning();
    const email = `invst-${crypto.randomUUID()}@example.com`;
    await authService.createUser({ email, password: "correcthorse", name: "T", role: "user", permissionGroupId: group!.id });
    const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: "correcthorse" } });
    const cookie = `session=${login.cookies.find((c) => c.name === "session")!.value}`;
    const call = (method: "POST" | "PATCH", url: string, payload?: object) => app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, payload });

    const a1 = await makeLocation("A1");
    const article = await makeArticle({ defaultLocationId: a1.id });
    await adjust(article.id, a1.id, 5);
    const rows = [{ articleId: article.id, description: "Beslag", quantity: 2, unitPrice: 10 }];
    const created = await call("POST", "/invoices", { customerId, drawStock: true, rows });
    expect(created.statusCode).toBe(201);
    expect(created.json().drawStock).toBe(true);
    const session = await countRepo.createSession(parsed(createStockCountSchema, { locationId: a1.id, blocksTransactions: true }), user.id);
    const blocked = await call("POST", `/invoices/${created.json().id}/issue`);
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().code).toBe("location-under-stock-count");
    await db.execute(sql`UPDATE stock_count_sessions SET status = 'cancelled' WHERE id = ${session.id}`);
    expect((await call("POST", `/invoices/${created.json().id}/issue`)).statusCode).toBe(200);
    expect(await inStock(article.id)).toEqual(["A1=3"]);

    const atDelivery = await makeArticle({ defaultLocationId: a1.id, tracking: "serial", serialAssignedAt: "delivery" });
    const refused = await call("POST", "/invoices", { customerId, drawStock: true, rows: [{ ...rows[0], articleId: atDelivery.id }] });
    const answer = await call("POST", `/invoices/${refused.json().id}/issue`);
    expect(answer.statusCode).toBe(409);
    expect(answer.json()).toMatchObject({ code: "invoice-stock-serial-at-delivery" });

    const plain = await call("POST", "/invoices", { customerId, rows });
    await call("POST", `/invoices/${plain.json().id}/issue`);
    const credit = await call("POST", `/invoices/${plain.json().id}/credit`, {});
    expect(credit.statusCode).toBe(201);
    const notDrawn = await call("PATCH", `/invoices/${credit.json().id}`, { drawStock: true });
    expect(notDrawn.statusCode).toBe(400);
    expect(notDrawn.json().code).toBe("invoice-stock-not-drawn");
  });

  it("keeps the mirrored row's source through a PATCH, never from the client", async () => {
    const article = await makeArticle();
    const invoice = await createInvoice([{ articleId: article.id, quantity: 2 }], true);
    await issue(invoice.id);
    const credit = await createCredit(invoice.id);
    const sourceRow = (await db.select().from(invoiceRows).where(eq(invoiceRows.invoiceId, invoice.id)))[0]!;
    const creditRow = (await db.select().from(invoiceRows).where(eq(invoiceRows.invoiceId, credit.id)))[0]!;
    expect(creditRow.creditedRowId).toBe(sourceRow.id);
    await invoiceService.updateRow(credit.id, creditRow.id, { quantity: 1 }, user.id);
    expect((await db.select().from(invoiceRows).where(eq(invoiceRows.id, creditRow.id)))[0]!.creditedRowId).toBe(sourceRow.id);
    const body: unknown = { customerId, rows: [{ description: "x", quantity: 1, unitPrice: 1, creditedRowId: sourceRow.id }] };
    expect(createInvoiceSchema.parse(body).rows[0]).not.toHaveProperty("creditedRowId");
  });
});

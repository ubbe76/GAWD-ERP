import { createArticleSchema } from "@navet/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asc, eq, sql } from "drizzle-orm";
import { db, emailLog, salesOrders } from "@navet/db";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import type { MailTransportFactory } from "../src/modules/mail/service/mail.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { parsed } from "./helpers/parsed.js";
import { testArticleService, testSystemService } from "./helpers/services.js";

// email_log.document_revision (migration 0251) through the real app with a
// fake mail transport: the quote and order confirmation mails stamp the
// revision of the order they rendered, a later revision bump leaves the old
// row alone, a failed send is stamped too, Skicka om stamps the revision it
// actually sends, and GET /email-log returns it (the kundorder card's
// "ordern ändrad sedan dess"). All data made up.

let failNext = false;
const sent: string[] = [];
const fakeTransport: MailTransportFactory = () => ({
  async sendMail(opts) {
    if (failNext) {
      failNext = false;
      throw new Error("Connection refused");
    }
    sent.push(opts.to);
  },
});

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const PASSWORD = "correcthorsebattery";
const TRUNCATE = sql`TRUNCATE audit_log, email_log, sales_order_rows, sales_orders, customer_delivery_addresses, customers, articles, user_settings, users CASCADE`;

let app: ReturnType<typeof buildApp>;
let admin: string;

beforeAll(async () => {
  app = buildApp(db, { mailTransport: fakeTransport });
  await app.ready();
});
beforeEach(async () => {
  await db.execute(TRUNCATE);
  await testSystemService.updateSettings({ smtpHost: "smtp.test.local", smtpFromEmail: "erp@test.local" });
  sent.length = 0;
  failNext = false;
  const email = `admin-${crypto.randomUUID()}@example.com`;
  await authService.createUser({ email, password: PASSWORD, name: "Admin", role: "admin" });
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  admin = `session=${res.cookies.find((c) => c.name === "session")!.value}`;
});
afterAll(async () => {
  await app.close();
  await db.execute(TRUNCATE);
});

type Method = "GET" | "POST" | "PATCH";
const call = (method: Method, url: string, payload?: unknown) =>
  app.inject({ method, url: `/api/v1${url}`, headers: { cookie: admin }, ...(payload === undefined ? {} : { payload: payload as never }) });

async function makeOrder(confirm = true) {
  const customer = await call("POST", "/customers", { name: "Kund AB", email: "anna@kund.example" });
  expect(customer.statusCode, customer.body).toBe(201);
  const article = await testArticleService.createArticle(
    parsed(createArticleSchema, { articleNumber: `RV-${crypto.randomUUID().slice(0, 8)}`, name: "Diskbänk", type: "purchased", active: true })
  );
  const res = await call("POST", "/quotes", {
    customerId: (customer.json() as { id: string }).id,
    rows: [{ articleId: article.id, quantity: 2, unitPrice: 100 }],
    confirm,
  });
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as { order: { id: string }; rows: { id: string }[] };
}

const send = (orderId: string, variant: "quote" | "confirmation", to = "anna@kund.example") =>
  call("POST", `/sales-orders/${orderId}/send-email`, { to, subject: "Dokument", message: "Hej", variant });

// A content change with a new revision (the card's "Ny revision?" answered yes).
async function bump(orderId: string, rowId: string, quantity: number) {
  const res = await call("PATCH", `/sales-orders/${orderId}/rows/${rowId}`, { quantity, bumpRevision: true });
  expect(res.statusCode, res.body).toBe(200);
}

async function revisionOf(orderId: string) {
  const [row] = await db.select({ revision: salesOrders.revision }).from(salesOrders).where(eq(salesOrders.id, orderId));
  return row!.revision;
}

const logRows = (orderId: string) =>
  db.select().from(emailLog).where(eq(emailLog.documentId, orderId)).orderBy(asc(emailLog.createdAt), asc(emailLog.id));

describe("email_log.document_revision", () => {
  it("the order confirmation stamps the order's revision; a later bump leaves the row alone", async () => {
    const { order, rows } = await makeOrder();
    expect(await revisionOf(order.id)).toBe(1);
    expect((await send(order.id, "confirmation")).statusCode).toBe(200);
    expect((await logRows(order.id)).map((r) => [r.documentType, r.status, r.documentRevision])).toEqual([["order_confirmation", "sent", 1]]);

    await bump(order.id, rows[0]!.id, 3);
    expect(await revisionOf(order.id)).toBe(2);
    expect((await logRows(order.id)).map((r) => r.documentRevision)).toEqual([1]);

    // A new send carries the new revision; the old row still says 1.
    expect((await send(order.id, "confirmation")).statusCode).toBe(200);
    expect((await logRows(order.id)).map((r) => r.documentRevision)).toEqual([1, 2]);
  });

  it("GET /email-log returns documentRevision on the card's read", async () => {
    const { order, rows } = await makeOrder();
    await send(order.id, "confirmation");
    await bump(order.id, rows[0]!.id, 5);
    const res = await call("GET", `/email-log?documentId=${order.id}&documentType=order_confirmation&limit=20`);
    expect(res.statusCode, res.body).toBe(200);
    const body = res.json() as { rows: { status: string; recipient: string; documentRevision: number | null }[]; total: number };
    expect(body.total).toBe(1);
    expect(body.rows[0]).toMatchObject({ status: "sent", recipient: "anna@kund.example", documentRevision: 1 });
  });

  it("a failed send is stamped, and Skicka om stamps the revision it sends — not the failed row's", async () => {
    const { order, rows } = await makeOrder();
    failNext = true;
    expect((await send(order.id, "confirmation")).statusCode).toBe(502);
    const [failed] = await logRows(order.id);
    expect(failed).toMatchObject({ status: "failed", documentRevision: 1 });

    await bump(order.id, rows[0]!.id, 4);
    const resend = await call("POST", `/email-log/${failed!.id}/resend`);
    expect(resend.statusCode, resend.body).toBe(200);
    expect(sent).toEqual(["anna@kund.example"]);
    expect((await logRows(order.id)).map((r) => [r.status, r.documentRevision])).toEqual([
      ["failed", 1],
      ["sent", 2],
    ]);
  });

  it("the quote mail is stamped too, and the confirmation that confirms a quote", async () => {
    const { order, rows } = await makeOrder(false);
    expect((await send(order.id, "quote")).statusCode).toBe(200);
    await bump(order.id, rows[0]!.id, 6);
    expect((await send(order.id, "confirmation")).statusCode).toBe(200);
    expect((await logRows(order.id)).map((r) => [r.documentType, r.documentRevision])).toEqual([
      ["quote", 1],
      ["order_confirmation", 2],
    ]);
    // Confirming is a status change — it bumps nothing, so the row matches the order.
    expect(await revisionOf(order.id)).toBe(2);
  });

  it("a mail without a document revision stays null (the test mail)", async () => {
    const res = await call("POST", "/mail/test", { to: "test@kund.example" });
    expect(res.statusCode, res.body).toBeLessThan(300);
    const rows = await db.select().from(emailLog);
    expect(rows.map((r) => [r.documentType, r.documentRevision])).toEqual([["test", null]]);
  });
});

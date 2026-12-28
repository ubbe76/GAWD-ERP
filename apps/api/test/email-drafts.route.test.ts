import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asc, eq, sql } from "drizzle-orm";
import { simpleParser } from "mailparser";
import {
  auditLog,
  companyInfo,
  customers,
  db,
  deviationEvents,
  emailDrafts,
  emailLog,
  inquiries,
  invoiceDocuments,
  invoiceReminders,
  permissionGroups,
  purchaseOrders,
  salesOrders,
} from "@navet/db";
import { createArticleSchema, EMAIL_DRAFT_ID_HEADER, type Permission } from "@navet/shared";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { asUnsent, draftFileName } from "../src/modules/mail/service/mail-draft-file.js";
import type { MailTransportFactory } from "../src/modules/mail/service/mail.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { parsed } from "./helpers/parsed.js";
import { pdfText } from "./helpers/pdf.js";
import { DEFAULT_POSTING_SETTINGS, setupPostingBaseline, testArticleService, testSystemService } from "./helpers/services.js";

// Eget e-postprogram (0265), through the real app: every document mail as a
// draft file, that nothing has happened until "Ja", what "Ja" then does, that
// "Nej" leaves no trace, and who may do it. No SMTP server is set up, and the
// transport below fails the test if anything is sent. All data made up.

const sent: string[] = [];
const noTransport: MailTransportFactory = () => ({
  async sendMail(opts) {
    sent.push(opts.to);
  },
});

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const PASSWORD = "correcthorsebattery";
const TABLES = sql`TRUNCATE posting_rules, verification_rows, verifications, verification_counters, verification_series,
  accounting_periods, fiscal_years, accounts, customer_payment_rows, customer_payments, invoice_reminders, invoice_rows, invoices,
  sales_order_rows, sales_orders, customers, inquiry_rows, inquiries, purchase_order_rows, purchase_orders, suppliers,
  deviations, articles, email_log, email_drafts, audit_log, user_settings, users CASCADE`;

let app: ReturnType<typeof buildApp>;
let admin: string;

beforeAll(async () => {
  app = buildApp(db, { mailTransport: noTransport });
  await app.ready();
});
beforeEach(async () => {
  await db.execute(TABLES);
  await db.execute(sql`DELETE FROM permission_groups WHERE code LIKE 'UTK%'`);
  await setupPostingBaseline();
  await testSystemService.updateSettings({ ...DEFAULT_POSTING_SETTINGS, reminderFee: 60, smtpHost: "", smtpFromEmail: "" });
  sent.length = 0;
  admin = await session();
});
afterAll(async () => {
  expect(sent).toEqual([]);
  await app.close();
  await db.execute(TABLES);
  await db.execute(sql`DELETE FROM permission_groups WHERE code LIKE 'UTK%'`);
});

async function session(options: { permissions?: Permission[]; readOnly?: boolean } = {}) {
  const email = `utkast-${crypto.randomUUID()}@example.com`;
  let group: { id: string } | undefined;
  if (options.permissions) {
    [group] = await db
      .insert(permissionGroups)
      .values({ code: `UTK${Math.floor(Math.random() * 1e6)}`, name: "Utkast", permissions: options.permissions })
      .returning();
  }
  await authService.createUser({
    email,
    password: PASSWORD,
    name: "Anna Andersson",
    role: group ? "user" : "admin",
    ...(group ? { permissionGroupId: group.id, readOnly: options.readOnly ?? false } : {}),
  });
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  return `session=${res.cookies.find((c) => c.name === "session")!.value}`;
}

const call = (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: unknown, cookie = admin) =>
  app.inject({ method, url: `/api/v1${url}`, headers: { cookie }, ...(payload === undefined ? {} : { payload: payload as object }) });

async function made<T = { id: string }>(url: string, payload: unknown, status = 201): Promise<T> {
  const res = await call("POST", url, payload);
  expect(res.statusCode, res.body).toBe(status);
  return res.json() as T;
}

const TEXT = { to: "Anna@Kund.example", subject: "Dokument från oss", message: "Hej!\n\nSe bifogat. Åäö." };

async function draft(document: string, documentId: string, mail: Record<string, unknown> = {}) {
  const res = await call("POST", "/email-drafts", { document, documentId, mail: { ...TEXT, ...mail } });
  expect(res.statusCode, res.body.slice(0, 500)).toBe(201);
  return { id: res.headers[EMAIL_DRAFT_ID_HEADER] as string, headers: res.headers, file: res.rawPayload };
}
const confirm = (id: string, cookie = admin) => call("POST", `/email-drafts/${id}/confirm`, undefined, cookie);
const waiting = async (documentId: string) =>
  (await call("GET", `/email-drafts?documentId=${documentId}`)).json() as { id: string; documentType: string; senderName: string }[];
const logged = (documentId: string) =>
  db.select().from(emailLog).where(eq(emailLog.documentId, documentId)).orderBy(asc(emailLog.createdAt));

async function article() {
  return testArticleService.createArticle(
    parsed(createArticleSchema, { articleNumber: `UK-${crypto.randomUUID().slice(0, 8)}`, name: "Plåt 2 mm", type: "purchased", active: true })
  );
}
async function purchaseOrder() {
  const supplier = await made("/suppliers", { name: "Plåtleverantören AB", purchaseOrderEmail: "order@plat.example" });
  const order = await made<{ id: string; orderNumber: string }>("/purchase-orders", { supplierId: supplier.id, expectedDeliveryDate: "2099-01-15" });
  await made(`/purchase-orders/${order.id}/rows`, { articleId: (await article()).id, quantity: 10, unitPrice: 100 });
  return order;
}
async function salesOrder(confirmed: boolean) {
  const customer = await made("/customers", { name: "Kund AB", email: "anna@kund.example" });
  const { order } = await made<{ order: { id: string; orderNumber: string } }>("/quotes", {
    customerId: customer.id,
    rows: [{ articleId: (await article()).id, quantity: 2, unitPrice: 100 }],
    confirm: confirmed,
  });
  return order;
}
async function issuedInvoice() {
  const [customer] = await db
    .insert(customers)
    .values({ name: "Kund AB", customerNumber: `UK-${crypto.randomUUID()}`, active: true, invoiceAddress: "Fakturagatan 1", invoicePostalCode: "12345", invoiceCity: "Stad" })
    .returning();
  const invoice = await made("/invoices", { customerId: customer!.id, rows: [{ description: "Leverans", quantity: 1, unitPrice: 800, vatRate: 25 }] });
  const issued = await call("POST", `/invoices/${invoice.id}/issue`);
  expect(issued.statusCode, issued.body).toBe(200);
  return invoice.id;
}

describe("the draft file", () => {
  it("opens as an unsent mail: no sender, date or message id, and everything else in place", async () => {
    const order = await purchaseOrder();
    const { headers, file } = await draft("purchase_order", order.id, { cc: ["lager@plat.example", "anna@kund.example"] });
    expect(headers["content-type"]).toBe("message/rfc822");
    expect(headers["content-disposition"]).toContain(`${order.orderNumber}.eml`);

    const head = file.subarray(0, file.indexOf("\r\n\r\n")).toString("latin1");
    expect(head.startsWith("X-Unsent: 1\r\n")).toBe(true);
    expect(head).not.toMatch(/^(From|Date|Message-ID|Bcc):/im);

    const mail = await simpleParser(file);
    expect(mail.subject).toBe("Dokument från oss");
    expect(mail.text).toContain("Se bifogat. Åäö.");
    expect([mail.to].flat().map((a) => a!.text)).toEqual(["Anna@kund.example"]);
    // The recipient is not its own copy — as in a mail gawd sends.
    expect([mail.cc].flat().map((a) => a!.text)).toEqual(["lager@plat.example"]);
    expect(mail.attachments.map((a) => [a.filename, a.contentType])).toEqual([[`${order.orderNumber}.pdf`, "application/pdf"]]);
    expect(pdfText(mail.attachments[0]!.content)).toContain(order.orderNumber);
  });

  it("carries the sender's signature, when it is switched on", async () => {
    await db.update(companyInfo).set({ name: "Exempelverkstaden AB" });
    const signature = { enabled: true, fields: ["name", "title"], title: "Inköpare", phone: null, mobile: null };
    expect((await call("PUT", "/me/mail-signature", signature)).statusCode).toBe(200);
    const mail = await simpleParser((await draft("purchase_order", (await purchaseOrder()).id)).file);
    expect(mail.text).toContain("Anna Andersson\nInköpare");
    expect(mail.html).toContain("Inköpare");
  });

  it("takes a folded header away whole, and leaves the body's bytes alone", () => {
    const body = Buffer.from([0xff, 0x00, 0x0d, 0x0a, 0x0d, 0x0a, 0xfe]);
    const raw = Buffer.concat([
      Buffer.from("From: gawd\r\n <erp@example.com>\r\nTo: a@example.com\r\nSubject: Date: 1\r\n Message-ID: 2\r\nDate: Mon\r\n\r\n", "latin1"),
      body,
    ]);
    const unsent = asUnsent(raw);
    expect(unsent.subarray(0, unsent.length - body.length).toString("latin1")).toBe(
      "X-Unsent: 1\r\nTo: a@example.com\r\nSubject: Date: 1\r\n Message-ID: 2\r\n\r\n"
    );
    expect(unsent.subarray(unsent.length - body.length)).toEqual(body);
  });

  it("is named after the document", () => {
    expect(draftFileName([{ filename: "Orderbekraftelse-KO-1001.pdf" }, { filename: "ritning.pdf" }])).toBe("Orderbekraftelse-KO-1001.eml");
    expect(draftFileName([])).toBe("Utkast.eml");
  });
});

describe("nothing happens before Ja, and then what a sent mail does", () => {
  it("purchase order: Utkast until the answer, then Skickad", async () => {
    const order = await purchaseOrder();
    const { id } = await draft("purchase_order", order.id, { cc: ["lager@plat.example"] });
    const status = async () => (await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, order.id)))[0]!.status;
    expect(await status()).toBe("draft");
    expect(await logged(order.id)).toEqual([]);
    expect(await waiting(order.id)).toMatchObject([{ id, documentType: "purchase_order", senderName: "Anna Andersson" }]);

    expect((await confirm(id)).statusCode).toBe(204);
    expect(await status()).toBe("sent");
    expect(await waiting(order.id)).toEqual([]);
    expect(await logged(order.id)).toMatchObject([
      { documentType: "purchase_order", status: "sent", ownClient: true, recipient: "Anna@Kund.example", cc: ["lager@plat.example"], message: TEXT.message },
    ]);
    // Answered once.
    const again = await confirm(id);
    expect(again.statusCode).toBe(404);
    expect(again.json()).toMatchObject({ code: "email-draft-not-found" });
    expect(await logged(order.id)).toHaveLength(1);
  });

  it("Nej leaves no trace", async () => {
    const order = await purchaseOrder();
    const { id } = await draft("purchase_order", order.id);
    expect((await call("DELETE", `/email-drafts/${id}`)).statusCode).toBe(204);
    expect(await waiting(order.id)).toEqual([]);
    expect(await logged(order.id)).toEqual([]);
    expect((await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, order.id)))[0]!.status).toBe("draft");
    expect((await confirm(id)).statusCode).toBe(404);
    expect((await call("DELETE", `/email-drafts/${id}`)).statusCode).toBe(404);
  });

  it("a double click on Ja registers one mail", async () => {
    const order = await purchaseOrder();
    const { id } = await draft("purchase_order", order.id);
    const answers = await Promise.all([confirm(id), confirm(id), confirm(id)]);
    expect(answers.map((a) => a.statusCode).sort()).toEqual([204, 404, 404]);
    expect(await logged(order.id)).toHaveLength(1);
  });

  it("an order cancelled while the draft waited keeps its status; the mail is still logged", async () => {
    const order = await purchaseOrder();
    const { id } = await draft("purchase_order", order.id);
    await db.update(purchaseOrders).set({ status: "cancelled" }).where(eq(purchaseOrders.id, order.id));
    expect((await confirm(id)).statusCode).toBe(204);
    expect((await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, order.id)))[0]!.status).toBe("cancelled");
    expect(await logged(order.id)).toHaveLength(1);
  });

  it("inquiry", async () => {
    const supplier = await made("/suppliers", { name: "Plåtleverantören AB" });
    const { inquiry } = await made<{ inquiry: { id: string } }>("/inquiries", { supplierId: supplier.id, rows: [{ articleId: (await article()).id, quantity: 5 }] });
    const { id } = await draft("inquiry", inquiry.id);
    const status = async () => (await db.select().from(inquiries).where(eq(inquiries.id, inquiry.id)))[0]!.status;
    expect(await status()).toBe("draft");
    expect((await confirm(id)).statusCode).toBe(204);
    expect(await status()).toBe("sent");
    expect(await logged(inquiry.id)).toMatchObject([{ documentType: "inquiry", ownClient: true }]);
  });

  it("the reminder to the supplier: Påmind and the order's history only after Ja", async () => {
    const order = await purchaseOrder();
    await db.update(purchaseOrders).set({ status: "sent" }).where(eq(purchaseOrders.id, order.id));
    const { id, file } = await draft("purchase_reminder", order.id, { kind: "delivery", message: "Kvar:\n{rader}" });
    // {rader} is written in when the draft is made.
    expect((await simpleParser(file)).text).toContain("Plåt 2 mm");
    const reminded = () => db.select().from(auditLog).where(eq(auditLog.action, "reminder_sent"));
    expect(await reminded()).toEqual([]);
    expect((await confirm(id)).statusCode).toBe(204);
    expect((await reminded()).map((r) => r.detail)).toMatchObject([{ kind: "delivery", to: "Anna@Kund.example" }]);
    expect(await logged(order.id)).toMatchObject([{ documentType: "purchase_order_delivery_reminder", ownClient: true }]);
  });

  it("the order confirmation confirms the quote after Ja, under the number it was printed with", async () => {
    const quote = await salesOrder(false);
    const { id, file } = await draft("sales_order", quote.id, { variant: "confirmation" });
    const read = async () => (await db.select().from(salesOrders).where(eq(salesOrders.id, quote.id)))[0]!;
    const before = await read();
    expect(before.status).toBe("quote");
    const [pdf] = (await simpleParser(file)).attachments;
    expect(pdfText(pdf!.content)).toContain(before.orderNumber);

    expect((await confirm(id)).statusCode).toBe(204);
    const after = await read();
    expect(after).toMatchObject({ status: "confirmed", orderNumber: before.orderNumber });
    expect(await logged(quote.id)).toMatchObject([{ documentType: "order_confirmation", ownClient: true, documentRevision: before.revision }]);
  });

  it("the quote stays a quote, and the log keeps the revision the draft was made from", async () => {
    const quote = await salesOrder(false);
    const { id } = await draft("sales_order", quote.id, { variant: "quote" });
    await db.update(salesOrders).set({ revision: 7 }).where(eq(salesOrders.id, quote.id));
    expect((await confirm(id)).statusCode).toBe(204);
    expect((await db.select().from(salesOrders).where(eq(salesOrders.id, quote.id)))[0]!.status).toBe("quote");
    expect(await logged(quote.id)).toMatchObject([{ documentType: "quote", documentRevision: 1 }]);
  });

  it("invoice and deviation", async () => {
    const invoiceId = await issuedInvoice();
    const invoice = await draft("invoice", invoiceId);
    expect((await confirm(invoice.id)).statusCode).toBe(204);
    expect(await logged(invoiceId)).toMatchObject([{ documentType: "invoice", ownClient: true }]);

    const deviation = await made("/deviations", { type: "internal", title: "Sprucken svets" });
    const report = await draft("deviation", deviation.id, { includeDetails: true });
    const mailed = () => db.select().from(deviationEvents).where(eq(deviationEvents.event, "email_sent"));
    expect(await mailed()).toEqual([]);
    expect((await confirm(report.id)).statusCode).toBe(204);
    const [log] = await logged(deviation.id);
    expect(log).toMatchObject({ documentType: "deviation", ownClient: true, includeDetails: true });
    expect((await mailed()).map((e) => e.detail)).toMatchObject([{ emailLogId: log!.id, to: "Anna@Kund.example", includeDetails: true }]);
  });
});

describe("the payment reminder", () => {
  const reminders = (invoiceId: string) => db.select().from(invoiceReminders).where(eq(invoiceReminders.invoiceId, invoiceId));

  it("is registered, charged and archived after Ja — the same PDF as in the draft", async () => {
    const invoiceId = await issuedInvoice();
    const { id, file } = await draft("payment_reminder", invoiceId, { withFee: true });
    expect(await reminders(invoiceId)).toEqual([]);

    expect((await confirm(id)).statusCode).toBe(204);
    const [reminder] = await reminders(invoiceId);
    expect(reminder).toMatchObject({ level: 1, fee: "60.00" });
    expect(reminder!.feeVerificationId).not.toBeNull();
    const [archived] = await db.select().from(invoiceDocuments).where(eq(invoiceDocuments.reminderId, reminder!.id));
    const [pdf] = (await simpleParser(file)).attachments;
    expect(archived!.filename).toBe(pdf!.filename);
    expect(archived!.data.equals(pdf!.content)).toBe(true);
    expect(await logged(invoiceId)).toMatchObject([{ documentType: "payment_reminder", ownClient: true }]);
  });

  it("that can no longer be registered says why, and the draft stays", async () => {
    const invoiceId = await issuedInvoice();
    const first = await draft("payment_reminder", invoiceId, { withFee: true });
    const second = await draft("payment_reminder", invoiceId, { withFee: true });
    expect((await confirm(first.id)).statusCode).toBe(204);
    // The fee can be charged once.
    const refused = await confirm(second.id);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ code: "reminder-fee-already-charged" });
    expect((await waiting(invoiceId)).map((d) => d.id)).toEqual([second.id]);
    expect(await logged(invoiceId)).toHaveLength(1);
    // …and can be taken away.
    expect((await call("DELETE", `/email-drafts/${second.id}`)).statusCode).toBe(204);
  });
});

describe("what is refused", () => {
  it("answers as the document's own send route", async () => {
    const order = await purchaseOrder();
    await db.update(purchaseOrders).set({ status: "cancelled" }).where(eq(purchaseOrders.id, order.id));
    const refused = await call("POST", "/email-drafts", { document: "purchase_order", documentId: order.id, mail: TEXT });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ code: "invalid-status-transition" });
    const missing = await call("POST", "/email-drafts", { document: "invoice", documentId: crypto.randomUUID(), mail: TEXT });
    expect(missing.statusCode).toBe(404);
    // The mail is checked as the send route checks it.
    for (const mail of [{ ...TEXT, to: "ingen adress" }, { ...TEXT, subject: "" }]) {
      expect((await call("POST", "/email-drafts", { document: "invoice", documentId: crypto.randomUUID(), mail })).statusCode).toBe(400);
    }
    expect((await call("POST", "/email-drafts", { document: "test", documentId: order.id, mail: TEXT })).statusCode).toBe(400);
    expect(await db.select().from(emailDrafts)).toEqual([]);
  });

  it("follows the document's own permission", async () => {
    const order = await purchaseOrder();
    const quote = await salesOrder(false);
    const { id } = await draft("purchase_order", order.id);
    const seller = await session({ permissions: ["forsaljning"] });
    const make = (document: string, documentId: string, mail: object, cookie: string) =>
      call("POST", "/email-drafts", { document, documentId, mail: { ...TEXT, ...mail } }, cookie);
    expect((await make("purchase_order", order.id, {}, seller)).statusCode).toBe(403);
    expect((await make("purchase_reminder", order.id, { kind: "delivery" }, seller)).statusCode).toBe(403);
    expect((await confirm(id, seller)).statusCode).toBe(403);
    expect((await call("DELETE", `/email-drafts/${id}`, undefined, seller)).statusCode).toBe(403);
    expect((await make("sales_order", quote.id, { variant: "quote" }, seller)).statusCode).toBe(201);

    const reader = await session({ permissions: ["inkop"], readOnly: true });
    expect((await make("purchase_order", order.id, {}, reader)).statusCode).toBe(403);
    expect((await confirm(id, reader)).statusCode).toBe(403);
    expect(await waiting(order.id)).toHaveLength(1);
  });
});

it("the e-mail log and its export say who sent it", async () => {
  const order = await purchaseOrder();
  await confirm((await draft("purchase_order", order.id)).id);
  const list = (await call("GET", `/email-log?documentId=${order.id}`)).json() as { rows: { ownClient: boolean }[] };
  expect(list.rows).toMatchObject([{ ownClient: true }]);
  expect((await call("GET", "/email-log/csv")).body).toContain("Skickat från eget e-postprogram");
});

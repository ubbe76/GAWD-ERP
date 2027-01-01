import { createCustomerSchema, createInvoiceSchema, createPaymentSchema, updateInvoiceHeaderSchema } from "@navet/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db, paymentTerms, permissionGroups } from "@navet/db";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { stockholmToday } from "../src/modules/system/service/delivery-days.js";
import { parsed } from "./helpers/parsed.js";
import { pdfText } from "./helpers/pdf.js";
import { setupPostingBaseline } from "./helpers/services.js";

// Betald i förskott (0266): an invoice for something the customer has already
// paid (a card payment in a web shop). Issued, it asks for nothing — no due
// date, no payment box — while the payment is registered as usual.

const TABLES = sql`TRUNCATE customer_payment_rows, customer_payments, verification_rows, verifications, verification_counters, verification_series, accounting_periods, fiscal_years, accounts, invoice_rows, invoices, audit_log, customers, payment_terms, users CASCADE`;
const DELETE_GROUPS = sql`DELETE FROM permission_groups WHERE code LIKE 'PREPAID%'`;

const app = buildApp();
const authRepo = createAuthRepository(db);
let cookies: Record<string, string>;
let customerId: string;

const call = (method: "GET" | "POST" | "PATCH", url: string, payload?: object) =>
  app.inject({ method, url: `/api/v1${url}`, cookies, ...(payload ? { payload } : {}) });
const PAID = "2026-06-30";
const invoice = async (patch: Record<string, unknown> = {}) => {
  const res = await call("POST", "/invoices", {
    customerId,
    rows: [{ description: "Emaljmugg", quantity: 1, unitPrice: 151.2, vatRate: 25 }],
    ...patch,
  });
  expect(res.statusCode).toBe(201);
  return res.json();
};
const issue = async (id: string) => {
  const res = await call("POST", `/invoices/${id}/issue`);
  expect(res.statusCode).toBe(200);
  return res.json();
};
const printed = async (id: string) => pdfText((await call("GET", `/invoices/${id}/pdf`)).rawPayload);

beforeEach(async () => {
  await db.execute(TABLES);
  await db.execute(DELETE_GROUPS);
  await setupPostingBaseline();
  const [group] = await db.insert(permissionGroups).values({ code: "PREPAID", name: "Försäljning", permissions: ["forsaljning"] }).returning();
  const email = `prepaid-${crypto.randomUUID()}@example.com`;
  await createAuthService(authRepo, "unused", createAuditRepository(db)).createUser({ email, password: "correcthorse", name: "Säljare", role: "user", permissionGroupId: group!.id });
  const login = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: "correcthorse" } });
  cookies = { session: login.cookies.find((c) => c.name === "session")!.value };
  const [term] = await db.insert(paymentTerms).values({ code: "30", name: "30 dagar netto" }).returning();
  const created = await call("POST", "/customers", parsed(createCustomerSchema, { name: "Exempelkund AB", active: true, paymentTermId: term!.id }));
  customerId = created.json().id;
});

afterAll(async () => {
  await db.execute(TABLES);
  await db.execute(DELETE_GROUPS);
  await app.close();
});

describe("Betald i förskott", () => {
  it("issued: no term and no due date, and the PDF asks for nothing", async () => {
    const draft = await invoice({ prepaidOn: PAID });
    expect(draft.prepaidOn).toBe(PAID);
    const issued = await issue(draft.id);
    expect(issued).toMatchObject({ status: "issued", prepaidOn: PAID, dueDate: null, paymentTermName: null, openAmount: 189 });

    const text = await printed(draft.id);
    expect(text).toContain("Summa inkl. moms SEK");
    expect(text).toContain(`Betalt ${PAID}`);
    expect(text).toContain("-189,00");
    expect(text).toMatch(/Att betala SEK\s*0,00/);
    expect(text).not.toContain("OCR-nummer");
    expect(text).not.toContain("Förfallodatum");
  });

  it("an ordinary invoice is unchanged", async () => {
    const draft = await invoice();
    expect(draft.prepaidOn).toBeNull();
    const issued = await issue(draft.id);
    expect(issued.dueDate).not.toBeNull();
    const text = await printed(draft.id);
    expect(text).toMatch(/Att betala SEK\s*189,00/);
    expect(text).toContain("OCR-nummer");
    expect(text).not.toContain("Betalt ");
  });

  it("a private customer's invoice ends in Att betala 0 too", async () => {
    await call("PATCH", `/customers/${customerId}`, { privatePerson: true });
    const draft = await invoice({ prepaidOn: PAID });
    await issue(draft.id);
    const text = await printed(draft.id);
    expect(text).toContain("Varav moms");
    expect(text).toContain(`Betalt ${PAID}`);
    expect(text).toMatch(/Att betala SEK\s*0,00/);
  });

  it("the payment is registered as usual and closes the invoice", async () => {
    const draft = await invoice({ prepaidOn: PAID });
    await issue(draft.id);
    const paid = await call(
      "POST",
      "/payments",
      parsed(createPaymentSchema, {
        customerId,
        paymentDate: stockholmToday(),
        bankAccountNumber: "1930",
        amount: 189,
        rows: [{ invoiceId: draft.id, appliedAmount: 189 }],
      })
    );
    expect(paid.statusCode).toBe(201);
    expect((await call("GET", `/invoices/${draft.id}`)).json()).toMatchObject({ status: "paid", openAmount: 0 });
  });

  it("is set and cleared on the draft, never after issue", async () => {
    const draft = await invoice();
    const header = (prepaidOn: string | null) =>
      call("PATCH", `/invoices/${draft.id}`, parsed(updateInvoiceHeaderSchema, { prepaidOn }));
    expect((await header(PAID)).json().prepaidOn).toBe(PAID);
    expect((await header(null)).json().prepaidOn).toBeNull();
    await header(PAID);
    await issue(draft.id);
    expect((await header(null)).statusCode).toBe(409);
  });

  it("a credit note is never prepaid, and credits a prepaid invoice as usual", async () => {
    const draft = await invoice({ prepaidOn: PAID });
    await issue(draft.id);
    const credit = (await call("POST", `/invoices/${draft.id}/credit`, {})).json();
    expect(credit.prepaidOn).toBeNull();
    const refused = await call("PATCH", `/invoices/${credit.id}`, { prepaidOn: PAID });
    expect(refused.statusCode).toBe(400);
    expect(refused.json().code).toBe("credit-invoice-prepaid");
    await issue(credit.id);
    expect(await printed(credit.id)).not.toContain("Betalt ");
  });

  it("refuses a date that does not exist", async () => {
    expect(() => parsed(createInvoiceSchema, { customerId, prepaidOn: "2026-02-30" })).toThrow();
    expect((await call("POST", "/invoices", { customerId, prepaidOn: "2026-02-30" })).statusCode).toBe(400);
  });
});

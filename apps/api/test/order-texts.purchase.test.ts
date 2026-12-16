import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { auditLog, db, permissionGroups, purchaseOrderRows, purchaseOrderTexts, purchaseOrders, type Tx } from "@navet/db";
import { createArticleSchema, type OrderText, type OrderTextDocument, type PurchaseOrderStatus } from "@navet/shared";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { parsed } from "./helpers/parsed.js";
import { pdfText } from "./helpers/pdf.js";
import { testArticleService } from "./helpers/services.js";
import { resetVatCodes } from "./helpers/vat-codes.js";
import { waitForLockWaiter } from "./helpers/year-end.js";

// Ordertexter (0254) on the purchase order, through the real app — the
// mirror of order-texts.sales.test.ts with one document (Inköpsorder): the
// routes, the composite FK, the open statuses, the revision rule, the
// cascade, the händelselogg, permissions, the lock order and the PDFs (the
// inköpsorder prints the ticked texts; the förfrågan has none).

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const PASSWORD = "correcthorsebattery";
const TABLES = sql`TRUNCATE audit_log, email_log, inquiry_rows, inquiries, purchase_receipts, purchase_order_texts, purchase_order_rows, purchase_orders,
  supplier_contacts, suppliers, articles, user_settings, users CASCADE`;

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
  const email = `otp-${crypto.randomUUID()}@example.com`;
  await authService.createUser({ email, password: PASSWORD, name: "Inköparen", role: "admin" });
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
    .values({ code: `OP${crypto.randomUUID().slice(0, 6)}`, name: "Ordertexter inköp", permissions })
    .returning();
  groupIds.push(group!.id);
  const email = `otp-user-${crypto.randomUUID()}@example.com`;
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

async function article(name: string) {
  return testArticleService.createArticle(
    parsed(createArticleSchema, { articleNumber: `OP-${++seq}-${crypto.randomUUID().slice(0, 6)}`, name, type: "purchased", active: true })
  );
}
type Created = { order: { id: string; orderNumber: string }; rows: { id: string; articleId: string }[]; supplierId: string };
async function order(names: string[] = ["Rostfri plåt"]): Promise<Created> {
  const supplier = (await ok("POST", "/suppliers", { name: "Exempelleverantören AB" })) as { id: string };
  const created = (await ok("POST", "/purchase-orders", { supplierId: supplier.id })) as { id: string; orderNumber: string };
  const rows = [];
  for (const name of names) {
    const a = await article(name);
    rows.push((await ok("POST", `/purchase-orders/${created.id}/rows`, { articleId: a.id, quantity: 5, unitPrice: 40, bumpRevision: false })) as { id: string; articleId: string });
  }
  return { order: created, rows, supplierId: supplier.id };
}
const texts = (orderId: string) => `/purchase-orders/${orderId}/texts`;
async function addText(orderId: string, body: Record<string, unknown>) {
  return (await ok("POST", texts(orderId), body)) as OrderText;
}
async function revisionOf(orderId: string) {
  const [row] = await db.select().from(purchaseOrders).where(eq(purchaseOrders.id, orderId));
  return row!.revision;
}
async function setStatus(orderId: string, status: PurchaseOrderStatus) {
  await db.update(purchaseOrders).set({ status }).where(eq(purchaseOrders.id, orderId));
}
async function audits(entityId: string, action: string) {
  // Oldest first: the tests take [0] as the first change (no ORDER BY gave either row).
  return db
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.entityId, entityId), eq(auditLog.action, action)))
    .orderBy(asc(auditLog.createdAt));
}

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
    const created = await order(["Rostfri plåt", "Skruv"]);
    const [first, second] = created.rows;
    const after = await addText(created.order.id, { content: doc("Leverans fritt vårt lager"), placement: "after_rows" });
    const underSecond = await addText(created.order.id, { content: doc("Förpackas om 100"), placement: "row", rowId: second!.id });
    const before = await addText(created.order.id, { content: doc("Märk godset", "med vårt ordernummer"), placement: "before_rows" });
    const underFirst = await addText(created.order.id, { content: doc("Intern: jämför med förra priset"), placement: "row", rowId: first!.id, onOrderDocument: false });

    expect(after).toMatchObject({ placement: "after_rows", rowId: null, text: "Leverans fritt vårt lager", onOrderDocument: true });
    expect(Object.keys(after).sort()).toEqual(["content", "createdAt", "id", "onOrderDocument", "placement", "rowId", "text", "updatedAt"].sort());
    expect(before.text).toBe("Märk godset\nmed vårt ordernummer");

    const card = await ok("GET", `/purchase-orders/${created.order.id}`);
    expect((card.texts as OrderText[]).map((t) => t.id)).toEqual([before.id, underFirst.id, underSecond.id, after.id]);

    const patched = await ok("PATCH", `${texts(created.order.id)}/${underSecond.id}`, { content: doc("Förpackas om 50"), placement: "after_rows" });
    expect(patched).toMatchObject({ placement: "after_rows", rowId: null, text: "Förpackas om 50" });
    expect((await call("DELETE", `${texts(created.order.id)}/${before.id}`)).statusCode).toBe(204);
    const left = (await ok("GET", `/purchase-orders/${created.order.id}`)).texts as OrderText[];
    expect(left.map((t) => t.id)).toEqual([underFirst.id, after.id, underSecond.id]);
  });

  it("answers 400 for a bad body, 404 for an unknown order, text or row — and the database agrees", async () => {
    const created = await order();
    const other = await order();
    const content = doc("Hej");
    for (const body of [
      { content, placement: "row" },
      { content, placement: "before_rows", rowId: created.rows[0]!.id },
      { text: "Hej", placement: "before_rows" },
      // The purchase side has no delivery note or invoice.
      { content, placement: "before_rows", onInvoice: true },
      { content: { type: "doc", content: [] }, placement: "before_rows" },
    ]) {
      const res = await call("POST", texts(created.order.id), body);
      expect([res.statusCode, res.json().code]).toEqual([400, "validation-failed"]);
    }
    const unknownOrder = await call("POST", texts(crypto.randomUUID()), { content, placement: "before_rows" });
    expect([unknownOrder.statusCode, unknownOrder.json().code]).toEqual([404, "purchase-order-not-found"]);
    for (const rowId of [crypto.randomUUID(), other.rows[0]!.id]) {
      const res = await call("POST", texts(created.order.id), { content, placement: "row", rowId });
      expect([res.statusCode, res.json().code]).toEqual([404, "order-text-row-not-found"]);
    }
    const text = await addText(created.order.id, { content, placement: "before_rows" });
    for (const res of [
      await call("PATCH", `${texts(other.order.id)}/${text.id}`, { onOrderDocument: false }),
      await call("DELETE", `${texts(other.order.id)}/${text.id}`),
      await call("DELETE", `${texts(created.order.id)}/${crypto.randomUUID()}`),
    ]) {
      expect([res.statusCode, res.json().code]).toEqual([404, "order-text-not-found"]);
    }
    // The composite FK: another order's row is refused by the database.
    const error = await db
      .insert(purchaseOrderTexts)
      .values({ purchaseOrderId: created.order.id, purchaseOrderRowId: other.rows[0]!.id, placement: "row", content, text: "Hej" })
      .then(
        () => null,
        (err: unknown) => err
      );
    expect(JSON.stringify(error) + String((error as { cause?: unknown } | null)?.cause)).toContain("purchase_order_texts_row_fk");
  });
});

describe("the status whitelist", () => {
  it("allows the open statuses, refuses a received, closed or cancelled order", async () => {
    const created = await order();
    const text = await addText(created.order.id, { content: doc("Hej"), placement: "before_rows" });
    for (const status of ["draft", "sent", "confirmed", "partially_received"] as const) {
      await setStatus(created.order.id, status);
      await ok("PATCH", `${texts(created.order.id)}/${text.id}`, { content: doc(`Hej ${status}`) });
      const added = await addText(created.order.id, { content: doc("Ny"), placement: "after_rows" });
      await ok("DELETE", `${texts(created.order.id)}/${added.id}`);
    }
    for (const status of ["received", "closed", "cancelled"] as const) {
      await setStatus(created.order.id, status);
      for (const res of [
        await call("POST", texts(created.order.id), { content: doc("Ny"), placement: "after_rows" }),
        await call("PATCH", `${texts(created.order.id)}/${text.id}`, { onOrderDocument: false }),
        await call("DELETE", `${texts(created.order.id)}/${text.id}`),
      ]) {
        expect([status, res.statusCode, res.json().code]).toEqual([status, 409, "order-text-locked"]);
      }
    }
  });
});

describe("the revision, the cascade and the händelselogg", () => {
  it("bumps the revision only for a text on the inköpsorder, unless the caller opts out", async () => {
    const created = await order();
    const id = created.order.id;
    const start = await revisionOf(id);
    const printed = await addText(id, { content: doc("Hej"), placement: "before_rows" });
    expect(await revisionOf(id)).toBe(start + 1);
    await ok("PATCH", `${texts(id)}/${printed.id}`, { content: doc("Hej igen"), bumpRevision: false });
    expect(await revisionOf(id)).toBe(start + 1);
    await ok("PATCH", `${texts(id)}/${printed.id}`, { placement: "row", rowId: created.rows[0]!.id });
    expect(await revisionOf(id)).toBe(start + 2);
    await ok("PATCH", `${texts(id)}/${printed.id}`, { onOrderDocument: false });
    expect(await revisionOf(id)).toBe(start + 3);
    // Internal now: neither a change nor the removal touches the revision.
    await ok("PATCH", `${texts(id)}/${printed.id}`, { content: doc("Intern") });
    await ok("DELETE", `${texts(id)}/${printed.id}`);
    const internal = await addText(id, { content: doc("Intern"), placement: "after_rows", onOrderDocument: false });
    expect(await revisionOf(id)).toBe(start + 3);
    await ok("PATCH", `${texts(id)}/${internal.id}`, { onOrderDocument: true });
    expect(await revisionOf(id)).toBe(start + 4);
    await ok("DELETE", `${texts(id)}/${internal.id}?bumpRevision=false`);
    expect(await revisionOf(id)).toBe(start + 4);
  });

  it("a removed row takes its texts with it, and every change is logged on the order", async () => {
    const created = await order(["Rostfri plåt", "Skruv"]);
    const [first, second] = created.rows;
    const articleNumber = (await testArticleService.getArticle(first!.articleId))!.articleNumber;
    const text = await addText(created.order.id, { content: doc("Under första"), placement: "row", rowId: first!.id });
    const kept = await addText(created.order.id, { content: doc("Under andra"), placement: "row", rowId: second!.id });

    const [added] = await audits(created.order.orderNumber, "text_added");
    expect(added).toMatchObject({ entityType: "purchase_order" });
    expect(added!.detail).toEqual({ placement: "row", articleNumber, text: "Under första", onOrderDocument: true });
    await ok("PATCH", `${texts(created.order.id)}/${text.id}`, { onOrderDocument: false });
    const [updated] = await audits(created.order.orderNumber, "text_updated");
    expect(updated!.detail).toEqual({
      before: { placement: "row", articleNumber, text: "Under första", onOrderDocument: true },
      after: { placement: "row", articleNumber, text: "Under första", onOrderDocument: false },
      contentChanged: false,
    });

    await ok("DELETE", `/purchase-orders/${created.order.id}/rows/${first!.id}`);
    expect((await db.select({ id: purchaseOrderTexts.id }).from(purchaseOrderTexts)).map((t) => t.id)).toEqual([kept.id]);
    await ok("DELETE", `${texts(created.order.id)}/${kept.id}`);
    const [deleted] = await audits(created.order.orderNumber, "text_deleted");
    expect(deleted!.detail).toMatchObject({ placement: "row", text: "Under andra", onOrderDocument: true });
  });
});

describe("permissions", () => {
  it("writing needs Inköp; a read-only account and other modules are refused", async () => {
    const created = await order();
    const text = await addText(created.order.id, { content: doc("Hej"), placement: "before_rows" });
    const buyer = await userCookie(["inkop"]);
    const seller = await userCookie(["forsaljning"]);
    const reader = await userCookie(["inkop"], true);
    const body = { content: doc("Ny"), placement: "after_rows" };
    const added = await call("POST", texts(created.order.id), body, buyer);
    expect(added.statusCode).toBe(201);
    expect((await call("PATCH", `${texts(created.order.id)}/${text.id}`, { onOrderDocument: false }, buyer)).statusCode).toBe(200);
    expect((await call("DELETE", `${texts(created.order.id)}/${added.json().id}`, undefined, buyer)).statusCode).toBe(204);
    for (const as of [seller, reader]) {
      for (const res of [
        await call("POST", texts(created.order.id), body, as),
        await call("PATCH", `${texts(created.order.id)}/${text.id}`, { onOrderDocument: true }, as),
        await call("DELETE", `${texts(created.order.id)}/${text.id}`, undefined, as),
      ]) {
        expect(res.statusCode).toBe(403);
        if (as === reader) expect(res.json().code).toBe("read-only-account");
      }
    }
    expect((await call("GET", `/purchase-orders/${created.order.id}`, undefined, reader)).json().texts).toHaveLength(1);
  });
});

describe("concurrency (row → header → text)", () => {
  it("a row removal and changes of the texts on that row never deadlock", async () => {
    for (let round = 0; round < 4; round++) {
      const created = await order(["Rostfri plåt", "Skruv"]);
      const [first, second] = created.rows;
      const text = await addText(created.order.id, { content: doc("Under raden"), placement: "row", rowId: first!.id });
      const [removal, change, addition, move] = await Promise.all([
        call("DELETE", `/purchase-orders/${created.order.id}/rows/${first!.id}`),
        call("PATCH", `${texts(created.order.id)}/${text.id}`, { content: doc(`Ändrad ${round}`) }),
        call("POST", texts(created.order.id), { content: doc("Ny under raden"), placement: "row", rowId: first!.id }),
        call("PATCH", `${texts(created.order.id)}/${text.id}`, { placement: "row", rowId: second!.id }),
      ]);
      expect(removal.statusCode).toBe(204);
      expect([200, 404]).toContain(change.statusCode);
      expect([201, 404]).toContain(addition.statusCode);
      expect([200, 404]).toContain(move.statusCode);
      const left = await db.select().from(purchaseOrderTexts).where(eq(purchaseOrderTexts.purchaseOrderId, created.order.id));
      for (const t of left) expect(t.purchaseOrderRowId).toBe(second!.id);
    }
  });

  it("deterministically: a text change waits for a held row removal and then finds the text gone", async () => {
    const created = await order();
    const row = created.rows[0]!;
    const text = await addText(created.order.id, { content: doc("Under raden"), placement: "row", rowId: row.id });
    const res = await whileHolding(
      async (tx) => {
        await tx.select().from(purchaseOrderRows).where(eq(purchaseOrderRows.id, row.id)).for("update");
        await tx.select().from(purchaseOrders).where(eq(purchaseOrders.id, created.order.id)).for("update");
        await tx.delete(purchaseOrderRows).where(eq(purchaseOrderRows.id, row.id));
      },
      () => call("PATCH", `${texts(created.order.id)}/${text.id}`, { content: doc("Ändrad") })
    );
    expect([res.statusCode, res.json().code]).toEqual([404, "order-text-not-found"]);
  });
});

describe("the documents", () => {
  it("the inköpsorder prints the ticked texts in their places; an internal text never", async () => {
    const created = await order();
    const rowId = created.rows[0]!.id;
    await addText(created.order.id, { content: doc("IO-FÖRE"), placement: "before_rows" });
    await addText(created.order.id, { content: doc("IO-RAD"), placement: "row", rowId });
    await addText(created.order.id, { content: doc("IO-EFTER"), placement: "after_rows" });
    await addText(created.order.id, { content: doc("INTERN-FÖRE"), placement: "before_rows", onOrderDocument: false });
    await addText(created.order.id, { content: doc("INTERN-RAD"), placement: "row", rowId, onOrderDocument: false });
    const printed = await pdf(`/purchase-orders/${created.order.id}/pdf`);
    expect(printed).not.toContain("INTERN");
    const at = (piece: string) => printed.indexOf(piece);
    expect(at("IO-FÖRE")).toBeGreaterThan(-1);
    expect(at("IO-FÖRE")).toBeLessThan(at("Rostfri plåt"));
    expect(at("Rostfri plåt")).toBeLessThan(at("IO-RAD"));
    expect(at("IO-RAD")).toBeLessThan(at("Summa exkl. moms"));
    expect(at("Summa inkl. moms")).toBeLessThan(at("IO-EFTER"));
    // The batch printout goes the same way.
    expect(await pdf(`/purchase-orders/pdf?ids=${created.order.id}`)).toContain("IO-RAD");
  });

  it("the förfrågan has no texts", async () => {
    const created = await order();
    await addText(created.order.id, { content: doc("IO-FÖRE"), placement: "before_rows" });
    const inquiry = (await ok("POST", "/inquiries", {
      supplierId: created.supplierId,
      rows: [{ articleId: created.rows[0]!.articleId, quantity: 5 }],
    })) as { id: string } | { inquiry: { id: string } };
    const inquiryId = "inquiry" in inquiry ? inquiry.inquiry.id : inquiry.id;
    const printed = await pdf(`/inquiries/${inquiryId}/pdf`);
    expect(printed).toContain("Förfrågan");
    expect(printed).not.toContain("IO-FÖRE");
    expect((await call("POST", `/inquiries/${inquiryId}/texts`, { content: doc("x"), placement: "before_rows" })).statusCode).toBe(404);
  });
});

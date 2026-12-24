import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { asc, eq, sql } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { articleDrawings, db, emailLog, manufacturingOrders, permissionGroups, systemSettings } from "@navet/db";
import { DOCUMENT_FILE_QUERY_MAX, documentFilesQuerySchema, type DocumentFile } from "@navet/shared";
import { buildApp } from "../src/app.js";
import { applyImportedRevisions } from "../src/modules/import/repository/article-revisions.js";
import {
  DocumentFileMissingError,
  loggedFileKeys,
  mailFileSelection,
  resendFileSelection,
  selectDocumentFiles,
} from "../src/modules/article/service/document-files.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import type { MailTransportFactory } from "../src/modules/mail/service/mail.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { decodeNewFileDocuments } from "../src/modules/system/service/new-file-documents.js";
import { testSystemService } from "./helpers/services.js";

// Filer på dokument (0260) through the real app: the choice on the article
// card, what follows the printouts and the mails, the choice for one printout
// or mail, and Skicka om. Every file is a one-page PDF with a width of its
// own, so a printout's pages say which files it holds. All data made up.

const sent: { to: string; attachments: { filename: string; content: Buffer }[] }[] = [];
let failNext = false;
const transport: MailTransportFactory = () => ({
  async sendMail(opts) {
    if (failNext) {
      failNext = false;
      throw new Error("Connection refused");
    }
    sent.push({ to: opts.to, attachments: opts.attachments ?? [] });
  },
});

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const PASSWORD = "correcthorsebattery";
const TABLES = sql`TRUNCATE audit_log, email_log, inquiry_rows, inquiries, purchase_order_rows, purchase_orders, sales_order_rows, sales_orders,
  customers, article_suppliers, suppliers, mo_material_consumptions, mo_operations, manufacturing_orders, routing_operation_files, routing_operations,
  work_centers, production_groups, stock_transactions, bom_components, article_files, article_drawings, articles, user_settings, users CASCADE`;
let app: ReturnType<typeof buildApp>;
let cookie: string;

async function login(permissions?: string[]) {
  const email = `filer-${crypto.randomUUID()}@example.com`;
  const group = permissions
    ? (await db.insert(permissionGroups).values({ code: `FIL${crypto.randomUUID().slice(0, 6)}`, name: "Filer", permissions }).returning())[0]!
    : null;
  await authService.createUser({
    email,
    password: PASSWORD,
    name: "Planeraren",
    ...(group ? { role: "user" as const, permissionGroupId: group.id } : { role: "admin" as const }),
  });
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  return `session=${res.cookies.find((c) => c.name === "session")!.value}`;
}
function call(method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown, as = cookie) {
  return app.inject({
    method,
    url: `/api/v1${url}`,
    headers: { cookie: as, origin: "http://localhost" },
    ...(payload !== undefined ? { payload: payload as object } : {}),
  });
}
async function ok(method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) {
  const res = await call(method, url, payload);
  expect(res.statusCode, `${method} ${url}: ${res.body.slice(0, 300)}`).toBeLessThan(300);
  return res.json();
}
const setNewFiles = (areas: string[]) => testSystemService.updateSettings({ newFileDocuments: areas as never });

async function pagePdf(width: number): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.addPage([width, 400]);
  return Buffer.from(await pdf.save());
}
async function multipart(url: string, filename: string, data: Buffer, contentType: string) {
  const boundary = "----filertest";
  const res = await app.inject({
    method: url.includes("routing") ? "PUT" : "POST",
    url: `/api/v1${url}`,
    payload: Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`),
      data,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}`, cookie, origin: "http://localhost" },
  });
  expect(res.statusCode, res.body.slice(0, 300)).toBeLessThan(300);
  return res;
}
// width = the page's, 0 = a DXF.
async function upload(articleId: string, filename: string, width: number, drawingRevisionId?: string): Promise<string> {
  const query = drawingRevisionId ? `?drawingRevisionId=${drawingRevisionId}` : "";
  const data = width === 0 ? Buffer.from("0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n") : await pagePdf(width);
  return (await multipart(`/articles/${articleId}/files${query}`, filename, data, width === 0 ? "application/dxf" : "application/pdf")).json().id;
}
const article = async (articleNumber: string, type = "purchased"): Promise<string> =>
  (await ok("POST", "/articles", { articleNumber, name: `Artikel ${articleNumber}`, type, active: true })).id;
async function drawing(articleId: string, drawingNumber: string, revisions: { revision: string; isActive: boolean; width?: number }[]) {
  const { id } = await ok("POST", `/articles/${articleId}/drawings`, { drawingNumber });
  const ids: Record<string, string> = {};
  for (const { width, ...revision } of revisions) {
    ids[revision.revision] = (await ok("POST", `/articles/${articleId}/drawings/${id}/revisions`, revision)).id;
    if (width) await upload(articleId, `${drawingNumber}-${revision.revision}.pdf`, width, ids[revision.revision]);
  }
  return { id: id as string, revisions: ids };
}
interface FileRow {
  id: string;
  filename: string;
  withManufacturing: boolean;
  withPurchase: boolean;
  withSales: boolean;
}
const filesOf = async (articleId: string) => (await ok("GET", `/articles/${articleId}/files`)) as FileRow[];
const choices = async (articleId: string) =>
  Object.fromEntries((await filesOf(articleId)).map((f) => [f.filename, [f.withManufacturing, f.withPurchase, f.withSales]]));

// The files' page widths, after the document's own A4 pages.
async function printed(url: string): Promise<number[]> {
  const res = await call("GET", url);
  expect(res.statusCode, res.body.slice(0, 200)).toBe(200);
  const pdf = await PDFDocument.load(res.rawPayload);
  return pdf.getPages().map((page) => Math.round(page.getWidth())).filter((width) => width !== 595);
}
async function supplier() {
  return (await ok("POST", "/suppliers", { name: `Leverantör ${crypto.randomUUID().slice(0, 6)}`, active: true, email: "lev@example.com" })).id as string;
}
async function purchaseOrder(articleIds: string[]) {
  const order = await ok("POST", "/purchase-orders", { supplierId: await supplier() });
  for (const articleId of articleIds) await ok("POST", `/purchase-orders/${order.id}/rows`, { articleId, quantity: 1, unitPrice: 10 });
  return order as { id: string; orderNumber: string };
}
async function salesOrder(articleIds: string[]) {
  const customer = await ok("POST", "/customers", { name: `Kund ${crypto.randomUUID().slice(0, 6)}`, active: true });
  const { order } = await ok("POST", "/quotes", {
    customerId: customer.id,
    rows: articleIds.map((articleId) => ({ articleId, quantity: 1, unitPrice: 10 })),
  });
  return order as { id: string; orderNumber: string };
}
const mail = (extra: object = {}) => ({ to: "mottagare@example.com", subject: "Order", message: "Hej", ...extra });
const attached = (index = 0) => sent[index]!.attachments.slice(1).map((a) => a.filename);

beforeAll(async () => {
  app = buildApp(db, { mailTransport: transport });
  await app.ready();
});
const clean = async () => {
  await db.execute(TABLES);
  await db.delete(systemSettings).where(eq(systemSettings.key, "new_file_documents"));
};
beforeEach(async () => {
  await clean();
  await testSystemService.updateSettings({ smtpHost: "smtp.test.local", smtpFromEmail: "erp@test.local" });
  sent.length = 0;
  failNext = false;
  cookie = await login();
});
afterAll(async () => {
  await app.close();
  await clean();
});

describe("the choice of files (pure)", () => {
  const file = (key: string, extra: Partial<DocumentFile> = {}): DocumentFile => ({
    key,
    fileId: `${key}-fil`,
    articleId: "a",
    articleNumber: "1000",
    filename: `${key}.pdf`,
    contentType: "application/pdf",
    sizeBytes: 1,
    drawingNumber: null,
    revision: null,
    preselected: false,
    printable: true,
    locked: false,
    ...extra,
  });
  const files = [file("lego", { locked: true, preselected: true }), file("a", { preselected: true }), file("b")];
  const keys = (chosen: DocumentFile[]) => chosen.map((f) => f.key);

  it("takes the preselected, exactly the chosen, or all — a locked file always", () => {
    expect(keys(selectDocumentFiles(files, "preselected"))).toEqual(["lego", "a"]);
    expect(keys(selectDocumentFiles(files, { keys: ["b"], missing: "refuse" }))).toEqual(["lego", "b"]);
    expect(keys(selectDocumentFiles(files, { keys: [], missing: "refuse" }))).toEqual(["lego"]);
    expect(keys(selectDocumentFiles(files, "all"))).toEqual(["lego", "a", "b"]);
  });

  it("refuses a file that is gone, or leaves it out of a resend", () => {
    expect(() => selectDocumentFiles(files, { keys: ["b", "borta"], missing: "refuse" })).toThrow(DocumentFileMissingError);
    expect(keys(selectDocumentFiles(files, { keys: ["b", "borta"], missing: "skip" }))).toEqual(["lego", "b"]);
  });

  it("reads the mail's choice, and a log row from before the choice existed", () => {
    expect(mailFileSelection({ attachDrawings: true })).toBe("preselected");
    expect(mailFileSelection({ attachDrawings: false })).toEqual({ keys: [], missing: "refuse" });
    expect(mailFileSelection({ attachDrawings: true, fileKeys: [] })).toEqual({ keys: [], missing: "refuse" });
    expect(resendFileSelection({ attachDrawings: true, attachedFiles: null })).toBe("all");
    expect(resendFileSelection({ attachDrawings: false, attachedFiles: null })).toEqual({ keys: [], missing: "skip" });
    expect(resendFileSelection({ attachDrawings: true, attachedFiles: ["b"] })).toEqual({ keys: ["b"], missing: "skip" });
    // The locked ones follow a resend by themselves.
    expect(loggedFileKeys(selectDocumentFiles(files, "all"))).toEqual(["a", "b"]);
  });

  it("reads ?files= and the setting", () => {
    expect(documentFilesQuerySchema.parse({}).files).toBeUndefined();
    expect(documentFilesQuerySchema.parse({ files: "none" }).files).toEqual([]);
    expect(documentFilesQuerySchema.parse({ files: "" }).files).toEqual([]);
    expect(documentFilesQuerySchema.safeParse({ files: "abc" }).success).toBe(false);
    const many = Array.from({ length: DOCUMENT_FILE_QUERY_MAX + 1 }, () => crypto.randomUUID()).join(",");
    expect(documentFilesQuerySchema.safeParse({ files: many }).success).toBe(false);
    expect(decodeNewFileDocuments(null)).toEqual(["manufacturing", "purchase"]);
    expect(decodeNewFileDocuments("[]")).toEqual([]);
    expect(decodeNewFileDocuments('["sales","okänd","manufacturing"]')).toEqual(["manufacturing", "sales"]);
    expect(decodeNewFileDocuments("inte json")).toEqual(["manufacturing", "purchase"]);
  });
});

describe("the choice on the article card", () => {
  it("starts with Tillverkning and Inköp, and is changed per file", async () => {
    const id = await article("8001");
    const loose = await upload(id, "lös.pdf", 301);
    expect(await choices(id)).toEqual({ "lös.pdf": [true, true, false] });
    const updated = await ok("PATCH", `/articles/${id}/files/${loose}`, { withSales: true, withPurchase: false });
    expect(updated).toMatchObject({ id: loose, withManufacturing: true, withPurchase: false, withSales: true });
    expect(await choices(id)).toEqual({ "lös.pdf": [true, false, true] });
    expect((await call("PATCH", `/articles/${id}/files/${loose}`, {})).statusCode).toBe(400);
    const other = await article("8002");
    expect((await call("PATCH", `/articles/${other}/files/${loose}`, { withSales: true })).json().code).toBe("article-file-not-found");
  });

  it("belongs to the drawing number for a revision's file — the next revision inherits it", async () => {
    const id = await article("8003");
    const d = await drawing(id, "R-1", [{ revision: "A", isActive: true, width: 301 }]);
    const [fileA] = await filesOf(id);
    await ok("PATCH", `/articles/${id}/files/${fileA!.id}`, { withSales: true, withPurchase: false });
    const revB = await ok("POST", `/articles/${id}/drawings/${d.id}/revisions`, { revision: "B", isActive: true });
    await upload(id, "R-1-B.pdf", 302, revB.id);
    expect((await choices(id))["R-1-B.pdf"]).toEqual([true, false, true]);
  });

  it("a loose file linked to a drawing without a file brings its choice; a drawing that has one keeps its own", async () => {
    const id = await article("8004");
    const secret = await upload(id, "intern.pdf", 301);
    await ok("PATCH", `/articles/${id}/files/${secret}`, { withPurchase: false });
    const d = await drawing(id, "R-2", [
      { revision: "A", isActive: true },
      { revision: "B", isActive: false },
    ]);
    const link = (revision: string, fileId: string) =>
      app.inject({
        method: "PUT",
        url: `/api/v1/articles/${id}/drawings/${d.id}/revisions/${d.revisions[revision]}/file`,
        headers: { cookie, origin: "http://localhost" },
        payload: { fileId },
      });
    expect((await link("A", secret)).statusCode).toBeLessThan(300);
    expect((await choices(id))["intern.pdf"]).toEqual([true, false, false]);
    const next = await upload(id, "nästa.pdf", 302);
    expect((await link("B", next)).statusCode).toBeLessThan(300);
    expect((await choices(id))["nästa.pdf"]).toEqual([true, false, false]);
  });

  it("a new file, drawing and imported drawing follow the setting; existing ones are left alone", async () => {
    const id = await article("8005");
    await upload(id, "före.pdf", 301);
    const settings = await ok("PATCH", "/settings", { newFileDocuments: ["sales", "manufacturing", "sales"] });
    expect(settings.newFileDocuments).toEqual(["manufacturing", "sales"]);
    await upload(id, "efter.pdf", 302);
    await drawing(id, "R-3", [{ revision: "A", isActive: true, width: 303 }]);
    expect(await choices(id)).toEqual({
      "före.pdf": [true, true, false],
      "efter.pdf": [true, false, true],
      "R-3-A.pdf": [true, false, true],
    });
    await db.transaction((tx) =>
      applyImportedRevisions(tx, [{ articleId: id, articleRevision: null, drawingNumber: "R-4", drawingRevision: "A" }])
    );
    const [imported] = await db.select().from(articleDrawings).where(eq(articleDrawings.drawingNumber, "R-4"));
    expect(imported).toMatchObject({ withManufacturing: true, withPurchase: false, withSales: true });
  });

  it("Kopiera från brings the choice along, with and without the revisions", async () => {
    const id = await article("8006");
    const loose = await upload(id, "lös.pdf", 301);
    await drawing(id, "R-5", [{ revision: "A", isActive: true, width: 302 }]);
    const files = await filesOf(id);
    await ok("PATCH", `/articles/${id}/files/${loose}`, { withManufacturing: false });
    await ok("PATCH", `/articles/${id}/files/${files.find((f) => f.filename === "R-5-A.pdf")!.id}`, { withPurchase: false, withSales: true });
    for (const [number, parts] of [
      ["8007", ["filer"]],
      ["8008", ["filer", "revisioner"]],
    ] as const) {
      const copy = await ok("POST", "/articles", {
        articleNumber: number,
        name: "Kopia",
        type: "purchased",
        active: true,
        copyFrom: { articleId: id, parts },
      });
      expect(await choices(copy.id)).toEqual({ "lös.pdf": [false, true, false], "R-5-A.pdf": [true, false, true] });
      const [d] = await db.select().from(articleDrawings).where(eq(articleDrawings.articleId, copy.id));
      expect(d).toMatchObject({ drawingNumber: "R-5", withPurchase: false, withSales: true });
    }
  });
});

describe("the printouts", () => {
  it("TO: the chosen files, one printout's own choice, the order's own revision — and never a DXF", async () => {
    const id = await article("8101", "manufactured");
    const d = await drawing(id, "R-10", [
      { revision: "A", isActive: true, width: 301 },
      { revision: "B", isActive: false, width: 302 },
    ]);
    const instruction = await upload(id, "instruktion.pdf", 303);
    const internal = await upload(id, "kalkylunderlag.pdf", 304);
    await upload(id, "plåt.dxf", 0);
    await ok("PATCH", `/articles/${id}/files/${internal}`, { withManufacturing: false });
    const order = await ok("POST", "/manufacturing-orders", { articleId: id, quantity: 2 });
    // A newer revision after the release: the order keeps its own.
    await ok("PATCH", `/articles/${id}/drawings/${d.id}/revisions/${d.revisions.B}`, { isActive: true });

    const list = (await ok("GET", `/manufacturing-orders/${order.id}/document-files`)) as DocumentFile[];
    expect(list.map((f) => [f.key, f.filename, f.revision, f.preselected])).toEqual([
      [d.id, "R-10-A.pdf", "A", true],
      [instruction, "instruktion.pdf", null, true],
      [internal, "kalkylunderlag.pdf", null, false],
    ]);
    const pdf = `/manufacturing-orders/${order.id}/pdf`;
    expect(await printed(pdf)).toEqual([301, 303]);
    expect(await printed(`${pdf}?files=${internal},${d.id}`)).toEqual([301, 304]);
    expect(await printed(`${pdf}?files=none`)).toEqual([]);
    // Nothing is remembered on the order; the batch printout follows the cards.
    expect(await printed(`/manufacturing-orders/pdf?ids=${order.id},${order.id}`)).toEqual([301, 303, 301, 303]);
    const gone = await call("GET", `${pdf}?files=${crypto.randomUUID()}`);
    expect(gone.statusCode).toBe(409);
    expect(gone.json().code).toBe("document-file-missing");
    expect((await call("GET", `${pdf}?files=abc`)).statusCode).toBe(400);
    expect((await call("GET", `/manufacturing-orders/${crypto.randomUUID()}/document-files`)).statusCode).toBe(404);
    // The terminal and an operation read the files in force whatever is ticked.
    const revisions = await ok("GET", `/manufacturing-orders/${order.id}/revisions`);
    expect(revisions.looseFiles.map((f: { filename: string }) => f.filename)).toContain("kalkylunderlag.pdf");
  });

  it("inköpsorder: in row order, an article on two rows once, the DXF listed but not printed", async () => {
    const second = await article("8201");
    const first = await article("8202");
    await upload(second, "andra.pdf", 301);
    await upload(first, "första.pdf", 302);
    const dxf = await upload(first, "plåt.dxf", 0);
    const hidden = await upload(first, "intern.pdf", 303);
    await ok("PATCH", `/articles/${first}/files/${hidden}`, { withPurchase: false });
    const order = await purchaseOrder([first, second, first]);
    const list = (await ok("GET", `/purchase-orders/${order.id}/document-files`)) as DocumentFile[];
    expect(list.map((f) => [f.articleNumber, f.filename, f.preselected, f.printable, f.locked])).toEqual([
      ["8202", "första.pdf", true, true, false],
      ["8202", "intern.pdf", false, true, false],
      ["8202", "plåt.dxf", true, false, false],
      ["8201", "andra.pdf", true, true, false],
    ]);
    expect(await printed(`/purchase-orders/${order.id}/pdf`)).toEqual([302, 301]);
    expect(await printed(`/purchase-orders/${order.id}/pdf?files=${hidden},${dxf}`)).toEqual([303]);
    expect(await printed(`/purchase-orders/pdf?ids=${order.id}`)).toEqual([302, 301]);
  });

  it("offert and orderbekräftelse: nothing goes to the customer until Försäljning is ticked", async () => {
    const id = await article("8301");
    const file = await upload(id, "kundritning.pdf", 301);
    const order = await salesOrder([id]);
    const pdf = (variant: string) => `/sales-orders/${order.id}/pdf?variant=${variant}`;
    expect(await printed(pdf("quote"))).toEqual([]);
    expect(await printed(`${pdf("quote")}&files=${file}`)).toEqual([301]);
    await ok("PATCH", `/articles/${id}/files/${file}`, { withSales: true });
    expect(await printed(pdf("quote"))).toEqual([301]);
    expect(await printed(pdf("confirmation"))).toEqual([301]);
    expect((await ok("GET", `/sales-orders/${order.id}/document-files`)) as DocumentFile[]).toMatchObject([
      { key: file, preselected: true, locked: false },
    ]);
  });

  it("a lego row always brings its drawing — on paper too, once, and as the operation says", async () => {
    const id = await article("8401", "manufactured");
    const d = await drawing(id, "R-20", [{ revision: "A", isActive: true, width: 301 }]);
    const [drawingFile] = await filesOf(id);
    await ok("PATCH", `/articles/${id}/files/${drawingFile!.id}`, { withPurchase: false });
    const supplierId = await supplier();
    const machine = await ok("POST", "/work-centers", { code: "100", name: "Svets", type: "machine", active: true });
    const lego = await ok("POST", "/work-centers", { code: "900", name: "Lack", type: "subcontract", supplierId, active: true });
    await ok("POST", `/articles/${id}/routing`, { sequenceNo: 10, workCenterId: machine.id, setupTime: 1, runTimePerUnit: 1 });
    const operation = await ok("POST", `/articles/${id}/routing`, {
      sequenceNo: 20,
      workCenterId: lego.id,
      setupTime: 0,
      runTimePerUnit: 0,
      unitPrice: 10,
    });
    const to = await ok("POST", "/manufacturing-orders", { articleId: id, quantity: 2 });
    const legoOp = (await ok("GET", `/manufacturing-orders/${to.id}/operations`)).find((op: { sequenceNo: number }) => op.sequenceNo === 20);
    const order = await ok("POST", "/purchase-orders", { supplierId });
    await ok("POST", `/purchase-orders/${order.id}/rows`, { articleId: id, quantity: 1, unitPrice: 10, moOperationId: legoOp.id });

    expect((await ok("GET", `/purchase-orders/${order.id}/document-files`)) as DocumentFile[]).toMatchObject([
      { key: d.id, filename: "R-20-A.pdf", locked: true, preselected: true },
    ]);
    expect(await printed(`/purchase-orders/${order.id}/pdf`)).toEqual([301]);
    expect(await printed(`/purchase-orders/${order.id}/pdf?files=none`)).toEqual([301]);

    // The inquiry asks for the same operation; with its own file, that one.
    const { inquiry } = await ok("POST", "/inquiries", { supplierId, rows: [{ articleId: id, quantity: 5, routingOperationId: operation.id }] });
    expect(await printed(`/inquiries/${inquiry.id}/pdf`)).toEqual([301]);
    await ok("PATCH", `/articles/${id}/routing/${operation.id}`, { useArticleDrawing: false });
    await multipart(`/articles/${id}/routing/${operation.id}/file`, "lackmall.pdf", await pagePdf(305), "application/pdf");
    const list = (await ok("GET", `/inquiries/${inquiry.id}/document-files`)) as DocumentFile[];
    expect(list.map((f) => [f.filename, f.locked, f.preselected, f.articleId === null])).toEqual([
      ["lackmall.pdf", true, true, true],
      ["R-20-A.pdf", false, false, false],
    ]);
    expect(await printed(`/inquiries/${inquiry.id}/pdf?files=${d.id}`)).toEqual([305, 301]);
    await ok("POST", `/inquiries/${inquiry.id}/send-email`, mail());
    expect(attached()).toEqual(["lackmall.pdf"]);
  });
});

describe("the mails", () => {
  it("attaches the chosen files as they are, the document without them", async () => {
    const id = await article("8501");
    const a = await upload(id, "a.pdf", 301);
    const b = await upload(id, "b.pdf", 302);
    const dxf = await upload(id, "plåt.dxf", 0);
    await ok("PATCH", `/articles/${id}/files/${b}`, { withPurchase: false });
    const order = await purchaseOrder([id]);
    const url = `/purchase-orders/${order.id}/send-email`;
    await ok("POST", url, mail({ attachDrawings: true }));
    await ok("POST", url, mail({ fileKeys: [b, dxf] }));
    await ok("POST", url, mail());
    await ok("POST", url, mail({ attachDrawings: true, fileKeys: [] }));
    expect([0, 1, 2, 3].map(attached)).toEqual([["a.pdf", "plåt.dxf"], ["b.pdf", "plåt.dxf"], [], []]);
    const document = await PDFDocument.load(sent[0]!.attachments[0]!.content);
    expect(document.getPages().every((page) => Math.round(page.getWidth()) === 595)).toBe(true);
    const log = await db.select().from(emailLog).orderBy(asc(emailLog.createdAt), asc(emailLog.id));
    expect(log.map((row) => [row.attachedFiles, row.attachDrawings])).toEqual([
      [[a, dxf], true],
      [[b, dxf], true],
      [[], false],
      [[], false],
    ]);
    const gone = await call("POST", url, mail({ fileKeys: [crypto.randomUUID()] }));
    expect([gone.statusCode, gone.json().code]).toEqual([409, "document-file-missing"]);
    expect(sent).toHaveLength(4);
  });

  it("the order confirmation carries only what Försäljning says, and two drawings of the same name both arrive", async () => {
    const one = await article("8601");
    const two = await article("8602");
    const files = [await upload(one, "ritning.pdf", 301), await upload(two, "ritning.pdf", 302)];
    const order = await salesOrder([one, two]);
    const url = `/sales-orders/${order.id}/send-email`;
    await ok("POST", url, mail({ variant: "quote", attachDrawings: true }));
    await ok("POST", url, mail({ variant: "quote", fileKeys: files }));
    expect([attached(0), attached(1)]).toEqual([[], ["ritning.pdf", "ritning (2).pdf"]]);
  });

  it("Skicka om sends the logged choice with the revision in force now, without a file removed since", async () => {
    const id = await article("8701");
    const d = await drawing(id, "R-30", [{ revision: "A", isActive: true, width: 301 }]);
    const loose = await upload(id, "lös.pdf", 303);
    const order = await purchaseOrder([id]);
    failNext = true;
    expect((await call("POST", `/purchase-orders/${order.id}/send-email`, mail({ fileKeys: [d.id, loose] }))).statusCode).toBe(502);
    const [failed] = await db.select().from(emailLog);
    expect(failed!.attachedFiles).toEqual([d.id, loose]);

    const revB = await ok("POST", `/articles/${id}/drawings/${d.id}/revisions`, { revision: "B", isActive: true });
    await upload(id, "R-30-B.pdf", 302, revB.id);
    expect((await call("DELETE", `/articles/${id}/files/${loose}`)).statusCode).toBe(204);
    await ok("POST", `/email-log/${failed!.id}/resend`);
    expect(attached()).toEqual(["R-30-B.pdf"]);

    // A row from before 0260 with Bifoga ritningar: all of them, as then.
    const [d2] = await filesOf(id);
    await ok("PATCH", `/articles/${id}/files/${d2!.id}`, { withPurchase: false });
    await db.update(emailLog).set({ attachedFiles: null, attachDrawings: true }).where(eq(emailLog.id, failed!.id));
    await ok("POST", `/email-log/${failed!.id}/resend`);
    expect(attached(1)).toEqual(["R-30-B.pdf"]);
  });
});

describe("who may read and change", () => {
  it("the workshop prints the TO with its files but neither changes the choice nor sees the purchase", async () => {
    const id = await article("8801", "manufactured");
    const file = await upload(id, "ritning.pdf", 301);
    const to = await ok("POST", "/manufacturing-orders", { articleId: id, quantity: 1 });
    expect(await db.select({ id: manufacturingOrders.id }).from(manufacturingOrders)).toHaveLength(1);
    const order = await purchaseOrder([id]);
    const workshop = await login(["tillverkningsorder_las"]);
    expect((await call("GET", `/manufacturing-orders/${to.id}/document-files`, undefined, workshop)).statusCode).toBe(200);
    expect((await call("GET", `/purchase-orders/${order.id}/document-files`, undefined, workshop)).statusCode).toBe(403);
    expect((await call("PATCH", `/articles/${id}/files/${file}`, { withSales: true }, workshop)).statusCode).toBe(403);
    const sales = await login(["forsaljning"]);
    expect((await call("PATCH", `/articles/${id}/files/${file}`, { withSales: true }, sales)).statusCode).toBe(403);
  });
});

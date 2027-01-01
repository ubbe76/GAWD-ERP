import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { articleImages, db, permissionGroups } from "@navet/db";
import { ARTICLE_IMAGES_MAX } from "@navet/shared";
import { buildApp } from "../src/app.js";
import { imageTypeOf } from "../src/modules/article/service/article-images.service.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { ARTICLE_IMAGES_MAX as WEB_MAX, canBecomeImage, moveImage } from "../../web/lib/articleImages.js";

// Produktbilder (0267) through the real app: a list of its own beside Filer,
// in an order the user chooses, that no document ever reads. All data made up.

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const TABLES = sql`TRUNCATE audit_log, mo_operations, manufacturing_orders, routing_operations, work_centers, production_groups, bom_components,
  article_images, article_files, article_drawings, articles, user_settings, users CASCADE`;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("påhittad bild")]);
const UNKNOWN = "11111111-1111-4111-8111-111111111111";
type Image = { id: string; filename: string; contentType: string; sizeBytes: number };

let app: ReturnType<typeof buildApp>;
let admin: string;

async function login(permissions?: string[], readOnly = false) {
  const email = `bild-${crypto.randomUUID()}@example.com`;
  const password = "correcthorsebattery";
  const group = permissions
    ? (await db.insert(permissionGroups).values({ code: `BIL${crypto.randomUUID().slice(0, 6)}`, name: "Bilder", permissions }).returning())[0]!
    : null;
  await authService.createUser({
    email,
    password,
    name: "Provaren",
    readOnly,
    ...(group ? { role: "user" as const, permissionGroupId: group.id } : { role: "admin" as const }),
  });
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password } });
  return `session=${res.cookies.find((c) => c.name === "session")!.value}`;
}
function call(method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH", url: string, payload?: unknown, cookie = admin) {
  return app.inject({
    method,
    url: `/api/v1${url}`,
    headers: { cookie, origin: "http://localhost" },
    ...(payload !== undefined ? { payload: payload as object } : {}),
  });
}
function upload(url: string, filename: string, data: Buffer, contentType: string, cookie = admin) {
  const boundary = "----bildtest";
  return app.inject({
    method: "POST",
    url: `/api/v1${url}`,
    payload: Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`),
      data,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}`, cookie, origin: "http://localhost" },
  });
}
const article = async (articleNumber: string, more: object = {}): Promise<string> => {
  const res = await call("POST", "/articles", { articleNumber, name: `Artikel ${articleNumber}`, type: "purchased", active: true, ...more });
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id;
};
async function addImage(articleId: string, filename: string, data = PNG): Promise<Image[]> {
  const res = await upload(`/articles/${articleId}/images`, filename, data, "image/png");
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
}
async function addFile(articleId: string, filename: string, data: Buffer, contentType: string, query = ""): Promise<string> {
  const res = await upload(`/articles/${articleId}/files${query}`, filename, data, contentType);
  expect(res.statusCode, res.body).toBe(201);
  return res.json().id;
}
const names = (images: Image[]) => images.map((image) => image.filename);
const listed = async (articleId: string): Promise<Image[]> => (await call("GET", `/articles/${articleId}/images`)).json();

beforeAll(async () => {
  app = buildApp();
  await app.ready();
});
beforeEach(async () => {
  await db.execute(TABLES);
  admin = await login();
});
afterAll(async () => {
  await db.execute(TABLES);
  await db.delete(permissionGroups).where(eq(permissionGroups.name, "Bilder"));
  await app.close();
});

describe("Produktbilder on the article", () => {
  it("keeps several pictures in the order they were added, and never the bytes in a list", async () => {
    const id = await article("B-1");
    await addImage(id, "fram.png");
    const images = await addImage(id, "bak.jpg", JPEG);
    expect(images).toEqual([
      expect.objectContaining({ filename: "fram.png", contentType: "image/png", sizeBytes: PNG.length }),
      // The type is what the file is, whatever the browser said.
      expect.objectContaining({ filename: "bak.jpg", contentType: "image/jpeg", sizeBytes: JPEG.length }),
    ]);
    expect(images[0]).not.toHaveProperty("data");
    expect(await listed(id)).toEqual(images);

    const res = await call("GET", `/articles/${id}/images/${images[1]!.id}`);
    expect(res.headers["content-type"]).toBe("image/jpeg");
    expect(res.rawPayload.equals(JPEG)).toBe(true);
    // Another article's picture, or none at all.
    expect((await call("GET", `/articles/${await article("B-2")}/images/${images[1]!.id}`)).statusCode).toBe(404);
    expect((await call("GET", `/articles/${UNKNOWN}/images`)).json()).toMatchObject({ code: "article-not-found" });
  });

  it("refuses what is not a JPEG or PNG, whatever its name, and the twenty-first picture", async () => {
    const id = await article("B-3");
    const heic = await upload(`/articles/${id}/images`, "mobil.jpg", Buffer.from("\0\0\0\x18ftypheic"), "image/jpeg");
    expect([heic.statusCode, heic.json().code]).toEqual([400, "article-image-type"]);
    for (let n = 1; n <= ARTICLE_IMAGES_MAX; n++) await addImage(id, `${n}.png`);
    const full = await upload(`/articles/${id}/images`, "21.png", PNG, "image/png");
    expect([full.statusCode, full.json().code]).toEqual([400, "article-images-too-many"]);
    const file = await addFile(id, "lös.png", PNG, "image/png");
    expect((await call("POST", `/articles/${id}/images/from-file`, { fileId: file })).json().code).toBe("article-images-too-many");
    expect((await call("GET", `/articles/${id}/files`)).json()).toHaveLength(1);
  });

  it("puts two pictures uploaded at the same time in different places", async () => {
    const id = await article("B-4");
    await Promise.all(["a.png", "b.png", "c.png", "d.png"].map((name) => addImage(id, name)));
    const places = await db.select({ position: articleImages.position }).from(articleImages).where(eq(articleImages.articleId, id));
    expect(places.map((p) => p.position).sort()).toEqual([0, 1, 2, 3]);
  });

  it("arranges them, and refuses an order that is not exactly the pictures there are", async () => {
    const id = await article("B-5");
    await addImage(id, "1.png");
    await addImage(id, "2.png");
    const [a, b, c] = (await addImage(id, "3.png")).map((image) => image.id);
    const order = (imageIds: unknown[]) => call("PUT", `/articles/${id}/images/order`, { imageIds });
    expect(names((await order([c, a, b])).json())).toEqual(["3.png", "1.png", "2.png"]);
    for (const wrong of [[a, b], [a, b, b], [a, b, UNKNOWN], [a, b, c, UNKNOWN]]) {
      const res = await order(wrong);
      expect([res.statusCode, res.json().code]).toEqual([409, "article-images-changed"]);
    }
    expect((await order([])).statusCode).toBe(400);
    expect(names(await listed(id))).toEqual(["3.png", "1.png", "2.png"]);
    // A removed main picture leaves the next one first, and a new one goes last.
    expect(names((await call("DELETE", `/articles/${id}/images/${c}`)).json())).toEqual(["1.png", "2.png"]);
    expect((await call("DELETE", `/articles/${id}/images/${c}`)).json().code).toBe("article-image-not-found");
    expect(names(await addImage(id, "4.png"))).toEqual(["1.png", "2.png", "4.png"]);
  });

  it("takes over a loose picture from Filer, but never a drawing or another kind of file", async () => {
    const id = await article("B-6", { type: "manufactured" });
    await addImage(id, "första.png");
    const loose = await addFile(id, "vas.jpg", JPEG, "image/jpeg");
    const pdf = await addFile(id, "blad.pdf", Buffer.from("%PDF-1.4"), "application/pdf");
    const drawing = (await call("POST", `/articles/${id}/drawings`, { drawingNumber: "R-1" })).json().id;
    const revision = (await call("POST", `/articles/${id}/drawings/${drawing}/revisions`, { revision: "1", isActive: true })).json().id;
    const drawn = await addFile(id, "ritning.png", PNG, "image/png", `?drawingRevisionId=${revision}`);
    const other = await article("B-7");
    const move = (fileId: string, to = id) => call("POST", `/articles/${to}/images/from-file`, { fileId });

    expect((await move(loose, other)).json().code).toBe("article-file-not-found");
    expect((await move(drawn)).json().code).toBe("drawing-file-not-loose");
    expect((await move(pdf)).json().code).toBe("article-image-type");

    const moved = (await move(loose)).json() as Image[];
    expect(moved[1]).toMatchObject({ filename: "vas.jpg", contentType: "image/jpeg", sizeBytes: JPEG.length });
    expect((await call("GET", `/articles/${id}/images/${moved[1]!.id}`)).rawPayload.equals(JPEG)).toBe(true);
    expect((await call("GET", `/articles/${id}/files`)).json().map((f: { id: string }) => f.id).sort()).toEqual([pdf, drawn].sort());
    expect((await move(loose)).json().code).toBe("article-file-not-found");
  });

  it("never follows a document: the files of an order don't know them", async () => {
    const id = await article("B-8", { type: "manufactured" });
    await addImage(id, "kund.png");
    const order = await call("POST", "/manufacturing-orders", { articleId: id, quantity: 1 });
    expect(order.statusCode, order.body).toBe(201);
    const orderId = order.json().id ?? order.json().order?.id;
    const files = await call("GET", `/manufacturing-orders/${orderId}/document-files`);
    expect(files.statusCode, files.body).toBe(200);
    expect(files.json()).toEqual([]);
    expect((await call("GET", `/articles/${id}/files`)).json()).toEqual([]);
  });

  it("follows Ritningar och filer to a copy, as pictures in the same order", async () => {
    const id = await article("B-9");
    await addImage(id, "1.png");
    await addImage(id, "2.jpg", JPEG);
    const copy = await article("B-10", { copyFrom: { articleId: id, parts: ["filer"] } });
    const without = await article("B-11", { copyFrom: { articleId: id, parts: ["information"] } });
    const images = await listed(copy);
    expect(names(images)).toEqual(["1.png", "2.jpg"]);
    expect((await call("GET", `/articles/${copy}/images/${images[1]!.id}`)).rawPayload.equals(JPEG)).toBe(true);
    expect(await listed(without)).toEqual([]);
    expect((await call("GET", `/articles/${copy}/files`)).json()).toEqual([]);
  });

  it("lists several articles in one read, for the web shop's tillägg", async () => {
    const [a, b, none] = [await article("B-12"), await article("B-13"), await article("B-14")];
    await addImage(a, "a1.png");
    await addImage(b, "b1.png");
    await addImage(a, "a2.png");
    const rows = (await call("GET", `/article-images?articleIds=${[a, b, none, UNKNOWN].join(",")}`)).json() as (Image & { articleId: string })[];
    expect(rows.filter((r) => r.articleId === a).map((r) => r.filename)).toEqual(["a1.png", "a2.png"]);
    expect(rows.filter((r) => r.articleId === b).map((r) => r.filename)).toEqual(["b1.png"]);
    expect(rows).toHaveLength(3);
    for (const wrong of ["", "abc", Array.from({ length: 101 }, () => crypto.randomUUID()).join(",")]) {
      expect((await call("GET", `/article-images?articleIds=${wrong}`)).statusCode).toBe(400);
    }
  });

  it("is read by Försäljning and written by Artiklar, never by a read-only account", async () => {
    const id = await article("B-15");
    const [image] = await addImage(id, "1.png");
    const sales = await login(["forsaljning"]);
    const reader = await login(["artiklar"], true);
    const writer = await login(["artiklar"]);
    for (const as of [sales, reader]) {
      expect((await call("GET", `/articles/${id}/images`, undefined, as)).statusCode).toBe(200);
      expect((await call("GET", `/articles/${id}/images/${image!.id}`, undefined, as)).statusCode).toBe(200);
      expect((await call("GET", `/article-images?articleIds=${id}`, undefined, as)).statusCode).toBe(200);
      expect((await upload(`/articles/${id}/images`, "2.png", PNG, "image/png", as)).statusCode).toBe(403);
      expect((await call("PUT", `/articles/${id}/images/order`, { imageIds: [image!.id] }, as)).statusCode).toBe(403);
      expect((await call("DELETE", `/articles/${id}/images/${image!.id}`, undefined, as)).statusCode).toBe(403);
    }
    expect((await upload(`/articles/${id}/images`, "2.png", PNG, "image/png", writer)).statusCode).toBe(201);
  });
});

describe("the rules", () => {
  it("knows a JPEG and a PNG by their first bytes", () => {
    expect(imageTypeOf(PNG)).toBe("image/png");
    expect(imageTypeOf(JPEG)).toBe("image/jpeg");
    for (const other of ["GIF89a", "%PDF-1.4", "RIFF0000WEBP", "<svg", ""]) expect(imageTypeOf(Buffer.from(other))).toBeNull();
  });

  it("the web has the same limit, moves a picture, and offers only a loose JPEG or PNG", () => {
    expect(WEB_MAX).toBe(ARTICLE_IMAGES_MAX);
    expect(moveImage(["a", "b", "c"], "c", 0)).toEqual(["c", "a", "b"]);
    expect(moveImage(["a", "b", "c"], "a", 1)).toEqual(["b", "a", "c"]);
    expect(canBecomeImage({ contentType: "image/png", drawingRevisionId: null })).toBe(true);
    expect(canBecomeImage({ contentType: "image/png", drawingRevisionId: UNKNOWN })).toBe(false);
    expect(canBecomeImage({ contentType: "application/pdf" })).toBe(false);
  });
});

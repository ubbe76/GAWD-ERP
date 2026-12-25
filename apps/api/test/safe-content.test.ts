import { readdirSync, readFileSync, statSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join, relative } from "node:path";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import Fastify, { type RouteOptions } from "fastify";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { articleFiles, companyInfo, db } from "@navet/db";
import { createArticleSchema } from "@navet/shared";
import { buildApp } from "../src/app.js";
import { createArticleRepository } from "../src/modules/article/repository/article.repository.js";
import { createArticleService } from "../src/modules/article/service/article.service.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { signatureLogo } from "../src/modules/mail/service/mail-signature.js";
import { isScriptless, SAFE_CONTENT_POLICY, safeContent } from "../src/modules/system/middleware/safe-content.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";
import { parsed } from "./helpers/parsed.js";
import { code } from "./helpers/time-zone-guard.js";

// No answer from the API can run a script when a browser opens it directly
// (safe-content.ts), on the real app: a stored SVG logo from before the
// upload rules, PDF, JSON and downloads. Then the logo's upload rules, and
// the guard that keeps the hook the only place that decides. What browsers
// make of the headers was tried by hand in Chromium and Firefox (2026-12-25).

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const articleService = createArticleService(createArticleRepository(db));
const PASSWORD = "correcthorsebattery";
const RESET = async () => {
  await db.execute(sql`TRUNCATE article_files, articles, user_settings, audit_log, users CASCADE`);
  await db.update(companyInfo).set({ logo: null, logoContentType: null });
};

const SVG = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>fetch("/api/v1/customers")</script></svg>`);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
// The start of a 2 x 1 JPEG: SOI, then the frame header a reader takes the size from.
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x02, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9]);
const WEBP = Buffer.from("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA", "base64");
const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(200, 0x20), Buffer.from("\n%%EOF\n")]);

const routes: RouteOptions[] = [];
let app: ReturnType<typeof buildApp>;
let cookie: string;

beforeAll(async () => {
  app = buildApp();
  app.addHook("onRoute", (route) => {
    routes.push(route);
  });
  // A route somebody adds later without a thought for any of this.
  app.get("/later/html", async (_req, reply) => reply.header("Content-Type", "text/html").send(Buffer.from("<script>1</script>")));
  await app.ready();
});
beforeEach(async () => {
  await RESET();
  const email = `admin-${crypto.randomUUID()}@example.com`;
  await authService.createUser({ email, password: PASSWORD, name: "Admin", role: "admin" });
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: PASSWORD } });
  expect(res.statusCode).toBe(200);
  cookie = `session=${res.cookies.find((c) => c.name === "session")!.value}`;
});
afterAll(async () => {
  await app.close();
  await RESET();
});

const get = (url: string) => app.inject({ method: "GET", url: `/api/v1${url}`, headers: { cookie } });

function uploadLogo(filename: string, contentType: string, content: Buffer) {
  const boundary = `----logo${crypto.randomUUID()}`;
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`),
    content,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return app.inject({ method: "POST", url: "/api/v1/company-info/logo", headers: { cookie, "content-type": `multipart/form-data; boundary=${boundary}` }, payload });
}

describe("the answers' headers", () => {
  it("serves an old SVG logo with the policy, and a PNG without", async () => {
    await db.update(companyInfo).set({ logo: SVG, logoContentType: "image/svg+xml" });
    const svg = await get("/company-info/logo");
    expect(svg.statusCode).toBe(200);
    expect(svg.rawPayload.equals(SVG)).toBe(true);
    expect(svg.headers["content-type"]).toBe("image/svg+xml");
    expect(svg.headers["content-security-policy"]).toBe(SAFE_CONTENT_POLICY);
    expect(svg.headers["x-content-type-options"]).toBe("nosniff");

    await db.update(companyInfo).set({ logo: PNG, logoContentType: "image/png" });
    const png = await get("/company-info/logo");
    expect(png.headers["content-type"]).toBe("image/png");
    expect(png.headers["content-security-policy"]).toBeUndefined();
    expect(png.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("stops scripts and gives the document an origin of its own", () => {
    const directives = SAFE_CONTENT_POLICY.split(";").map((d) => d.trim());
    expect(directives).toContain("default-src 'none'");
    // Bare: an `allow-scripts` or `allow-same-origin` would undo it.
    expect(directives).toContain("sandbox");
    expect(SAFE_CONTENT_POLICY).not.toContain("script-src");
  });

  it("leaves a stored PDF to the browser's viewer, but not a file stored as something else", async () => {
    const article = await articleService.createArticle(parsed(createArticleSchema, { articleNumber: "SAFE-1", name: "Hylla", type: "purchased" }));
    const file = await articleService.addFile(article.id, { filename: "ritning.pdf", contentType: "application/pdf", data: PDF });
    const url = `/articles/${article.id}/files/${file!.id}`;

    const pdf = await get(url);
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.headers["content-disposition"]).toContain("inline");
    expect(pdf.headers["content-security-policy"]).toBeUndefined();
    expect(pdf.headers["x-content-type-options"]).toBe("nosniff");

    await db.update(articleFiles).set({ contentType: "text/html" }).where(eq(articleFiles.id, file!.id));
    expect((await get(url)).headers["content-security-policy"]).toBe(SAFE_CONTENT_POLICY);
  });

  it("leaves JSON alone, errors included", async () => {
    for (const res of [await get("/company-info"), await get("/nowhere"), await app.inject({ method: "GET", url: "/api/v1/company-info" })]) {
      expect(res.headers["content-type"]).toContain("application/json");
      expect(res.headers["content-security-policy"]).toBeUndefined();
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
    }
  });

  it("leaves a download as it was", async () => {
    await db.update(companyInfo).set({ logo: PNG, logoContentType: "image/png" });
    const zip = await get("/storage/export");
    expect(zip.statusCode).toBe(200);
    expect(zip.headers["content-type"]).toBe("application/zip");
    expect(zip.headers["content-disposition"]).toMatch(/^attachment; /);
    expect(zip.headers["content-security-policy"]).toBeUndefined();
    expect(zip.rawPayload.subarray(0, 2).toString()).toBe("PK");

    const csv = await get("/articles/csv");
    expect(csv.statusCode).toBe(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.headers["content-security-policy"]).toBeUndefined();
  });

  it("covers a route added later, and an answer without a type", async () => {
    const html = await app.inject({ method: "GET", url: "/later/html" });
    expect(html.headers["content-security-policy"]).toBe(SAFE_CONTENT_POLICY);
    expect(html.headers["x-content-type-options"]).toBe("nosniff");
    const empty = await get("/company-info/logo");
    expect(empty.statusCode).toBe(404);
    expect(empty.headers["content-type"]).toBeUndefined();
    expect(empty.headers["content-security-policy"]).toBe(SAFE_CONTENT_POLICY);
  });

  it("sends a stream on as it comes", async () => {
    const streaming = Fastify();
    streaming.addHook("onSend", safeContent());
    const body = new PassThrough();
    streaming.get("/", async (_req, reply) => reply.header("Content-Type", "application/gzip").send(body));
    await streaming.listen({ port: 0, host: "127.0.0.1" });
    try {
      body.write("first");
      // Neither the headers nor the first part may wait for the end, which
      // is not written until both have arrived.
      const res = await fetch(`http://127.0.0.1:${(streaming.server.address() as AddressInfo).port}/`, { signal: AbortSignal.timeout(5000) });
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      const reader = res.body!.getReader();
      expect(Buffer.from((await reader.read()).value!).toString()).toBe("first");
      body.end("last");
      expect(Buffer.from((await reader.read()).value!).toString()).toBe("last");
    } finally {
      body.destroy();
      await streaming.close();
    }
  });
});

describe("isScriptless", () => {
  it("knows the listed types, with a charset and in any case", () => {
    for (const type of ["application/json; charset=utf-8", "text/csv; charset=utf-8", "text/plain; charset=ISO-8859-1", "IMAGE/PNG", "application/pdf"]) {
      expect(isScriptless(type), type).toBe(true);
    }
  });

  it("takes everything else for a document that can run a script", () => {
    for (const type of ["text/html", "image/svg+xml", "application/xml; charset=utf-8", "text/xml", "application/xhtml+xml", "application/dxf", "image/*", "", undefined, ["image/png"], "image/png, text/html", "image/png;a=b, text/html", "image/pngx", "text/html; image/png"]) {
      expect(isScriptless(type), String(type)).toBe(false);
    }
  });
});

describe("uploading a logo", () => {
  it("takes PNG and JPEG, and stores the type the bytes say", async () => {
    // What the browser calls the file does not matter.
    for (const [bytes, said, stored] of [[PNG, "image/png", "image/png"], [JPEG, "image/jpeg", "image/jpeg"], [PNG, "image/svg+xml", "image/png"], [JPEG, "text/html", "image/jpeg"]] as const) {
      expect((await uploadLogo("logotyp", said, bytes)).statusCode, said).toBe(204);
      const logo = await get("/company-info/logo");
      expect(logo.headers["content-type"], said).toBe(stored);
      expect(logo.rawPayload.equals(bytes), said).toBe(true);
      // Every logo that is taken can be printed and mailed.
      expect(signatureLogo(bytes)?.contentType, said).toBe(stored);
    }
  });

  it("refuses everything else and keeps the logo it had", async () => {
    expect((await uploadLogo("logotyp.png", "image/png", PNG)).statusCode).toBe(204);
    for (const [name, said, bytes] of [["logotyp.svg", "image/svg+xml", SVG], ["logotyp.png", "image/png", SVG], ["logotyp.webp", "image/webp", WEBP], ["logotyp.pdf", "application/pdf", PDF], ["tom.png", "image/png", Buffer.alloc(0)]] as const) {
      const res = await uploadLogo(name, said, bytes);
      expect(res.statusCode, `${name} as ${said}`).toBe(400);
      expect(res.json().code, `${name} as ${said}`).toBe("invalid-logo-file-type");
    }
    expect((await get("/company-info/logo")).rawPayload.equals(PNG)).toBe(true);
  });
});

describe("the guard", () => {
  const SRC = fileURLToPath(new URL("../src", import.meta.url));
  const HOOK = "modules/system/middleware/safe-content.ts";
  const sourceFiles = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sourceFiles(path);
      return path.endsWith(".ts") ? [path] : [];
    });

  it("has the hook on every route, whatever scope it is registered in", async () => {
    const paths = [...new Set(routes.filter((r) => [r.method].flat().includes("GET")).map((r) => r.url))];
    expect(paths.length).toBeGreaterThan(200);
    const missing: string[] = [];
    // Without a session: nearly every one answers 401, from its own scope.
    for (const path of paths) {
      const res = await app.inject({ method: "GET", url: path.replace(/:[^/]+/g, "11111111-1111-4111-8111-111111111111") });
      if (res.headers["x-content-type-options"] !== "nosniff") missing.push(path);
    }
    expect(missing).toEqual([]);
  });

  it("is the only place that sets a Content-Security-Policy, and nothing answers past it", () => {
    const found = sourceFiles(SRC)
      .map((path) => ({ file: relative(SRC, path), text: code(readFileSync(path, "utf8")) }))
      // A route's own policy would be overwritten or, for a listed type, be a
      // rule of its own; reply.raw and hijack() skip the onSend hooks.
      .filter(({ file, text }) => file !== HOOK && /content-security-policy|\breply\.raw\b|\.hijack\(/i.test(text))
      .map(({ file }) => file);
    expect(found).toEqual([]);
  });
});

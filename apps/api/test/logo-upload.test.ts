import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { companyInfo, db } from "@navet/db";
import { buildApp } from "../src/app.js";
import { createAuthRepository } from "../src/modules/auth/repository/auth.repository.js";
import { createAuthService } from "../src/modules/auth/service/auth.service.js";
import { signatureLogo } from "../src/modules/mail/service/mail-signature.js";
import { createAuditRepository } from "../src/modules/system/repository/audit.repository.js";

// The logo's upload rules (logo-file.ts): what is taken can be printed on the
// documents and sent in the e-mail signature. png-logo.test.ts has the damaged
// files.

const authService = createAuthService(createAuthRepository(db), "unused", createAuditRepository(db));
const PASSWORD = "correcthorsebattery";
const RESET = async () => {
  await db.execute(sql`TRUNCATE user_settings, audit_log, users CASCADE`);
  await db.update(companyInfo).set({ logo: null, logoContentType: null });
};

const SVG = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>fetch("/api/v1/customers")</script></svg>`);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
// The start of a 2 x 1 JPEG: SOI, then the frame header a reader takes the size from.
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x02, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9]);
const WEBP = Buffer.from("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA", "base64");
const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(200, 0x20), Buffer.from("\n%%EOF\n")]);

let app: ReturnType<typeof buildApp>;
let cookie: string;

beforeAll(async () => {
  app = buildApp();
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

  it("says that the file is too large, and keeps the logo it had", async () => {
    expect((await uploadLogo("logotyp.png", "image/png", PNG)).statusCode).toBe(204);
    const res = await uploadLogo("stor.png", "image/png", Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]));
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("logo-file-too-large");
    expect((await get("/company-info/logo")).rawPayload.equals(PNG)).toBe(true);
  });
});

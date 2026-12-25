import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { companyInfo, db } from "@navet/db";
import { signatureLogo } from "../src/modules/mail/service/mail-signature.js";
import { isIntactPng, logoContentType } from "../src/modules/system/service/logo-file.js";
import { chunk, PNG_SIGNATURE, seeded, testPng, type PngKind } from "./helpers/png.js";
import { testDocumentPdfService } from "./helpers/services.js";

// A damaged PNG as the logo ended the whole API at the next PDF: pdfkit's
// decoder (png-js) throws in a zlib callback. isIntactPng must refuse every
// file that decoder cannot take, and no file it can.

const KINDS: PngKind[] = (
  [[0, [1, 2, 4, 8, 16]], [2, [8, 16]], [3, [1, 2, 4, 8]], [4, [8, 16]], [6, [8, 16]]] as const
).flatMap(([colourType, depths]) =>
  depths.flatMap((bits) =>
    [false, true].flatMap((interlaced) =>
      (colourType === 4 || colourType === 6 ? [false] : [false, true]).map((transparent) => ({ width: 11, height: 9, colourType, bits, interlaced, transparent }))
    )
  )
);

// Draws each file with the real pdfkit in a process of its own, as the
// documents do. "" when it survived them all, else what ended it.
const pdfkit = createRequire(fileURLToPath(new URL("../src/app.ts", import.meta.url))).resolve("pdfkit");
function drawAll(files: Buffer[]): string {
  const script = `
    const PDFDocument = require(${JSON.stringify(pdfkit)});
    const files = JSON.parse(require("fs").readFileSync(0, "utf8"));
    for (const f of files) {
      const doc = new PDFDocument(); doc.on("data", () => {});
      try { doc.image(Buffer.from(f, "base64"), 0, 0, { fit: [120, 45] }); } catch {}
      doc.end();
    }`;
  const run = spawnSync(process.execPath, ["-e", script], { input: JSON.stringify(files.map((f) => f.toString("base64"))), timeout: 20_000, encoding: "utf8" });
  if (run.status === 0) return "";
  return run.error?.message ?? /^\w*Error: .*$/m.exec(run.stderr)?.[0] ?? `ended with ${run.status ?? run.signal}`;
}

describe("isIntactPng", () => {
  it("takes every kind of PNG the format has, and pdfkit draws them", () => {
    const files = KINDS.map(testPng);
    for (const [i, file] of files.entries()) expect(isIntactPng(file), JSON.stringify(KINDS[i])).toBe(true);
    expect(drawAll(files)).toBe("");
  }, 30_000);

  it("takes a picture split over several blocks, with other blocks between, and an animated one", () => {
    const file = testPng({ width: 40, height: 30, colourType: 6 });
    const at = file.indexOf("IDAT");
    const size = file.readUInt32BE(at - 4);
    const data = file.subarray(at + 4, at + 4 + size);
    const split = Buffer.concat([
      file.subarray(0, at - 4),
      chunk("pHYs", Buffer.alloc(9)),
      chunk("IDAT", data.subarray(0, 100)),
      chunk("IDAT", data.subarray(100)),
      file.subarray(at + 4 + size + 4),
    ]);
    const animated = Buffer.concat([file.subarray(0, 33), chunk("acTL", Buffer.alloc(8, 1)), chunk("fcTL", Buffer.alloc(26)), file.subarray(33)]);
    expect([split, animated].map(isIntactPng)).toEqual([true, true]);
    expect(drawAll([split, animated])).toBe("");
  });

  it("refuses the files that ended the process, and pdfkit shows why", () => {
    const whole = testPng({ width: 20, height: 10, colourType: 6 });
    const at = whole.indexOf("IDAT");
    const garbage = Buffer.from(whole);
    garbage.fill(0x55, at + 4, at + 40);
    const header = whole.subarray(8, 8 + 25);
    const end = chunk("IEND", Buffer.alloc(0));
    const badFilter = Buffer.concat([PNG_SIGNATURE, header, chunk("IDAT", deflateSync(Buffer.alloc(10 * 81, 9))), end]);
    const noPicture = Buffer.concat([PNG_SIGNATURE, header, end]);
    for (const [name, file] of Object.entries({ garbage, badFilter, noPicture })) {
      expect(isIntactPng(file), name).toBe(false);
      expect(drawAll([file]), name).not.toBe("");
    }
  }, 30_000);

  it("refuses a block length that sends pdfkit round for ever, a cut-off file and an impossible size", () => {
    const whole = testPng({ width: 20, height: 10, colourType: 2 });
    const long = Buffer.concat([whole.subarray(0, 33), Buffer.from("fffffff4", "hex"), Buffer.from("tEXt"), whole.subarray(33)]);
    expect(isIntactPng(long)).toBe(false);
    for (let length = 0; length < whole.length; length += 7) expect(isIntactPng(whole.subarray(0, length)), String(length)).toBe(false);
    const huge = Buffer.from(whole);
    huge.writeUInt32BE(100_000, 16);
    huge.writeUInt32BE(100_000, 20);
    expect(isIntactPng(huge)).toBe(false);
  });

  it("never takes a damaged file that pdfkit cannot draw", () => {
    const random = seeded(20261225);
    const pick = (n: number) => Math.floor(random() * n);
    const taken: Buffer[] = [];
    let refused = 0;
    for (let i = 0; i < 10_000; i++) {
      const file = testPng({ ...KINDS[pick(KINDS.length)]!, seed: i });
      const way = pick(4);
      let damaged = Buffer.from(file);
      if (way === 0) damaged[8 + pick(file.length - 8)] = pick(256);
      else if (way === 1) for (let n = 0; n < 4; n++) damaged[8 + pick(file.length - 8)]! ^= 1 << pick(8);
      else if (way === 2) damaged = Buffer.concat([file.subarray(0, 8 + pick(file.length - 8)), file.subarray(8 + pick(file.length - 8))]);
      else {
        // Picture data that unpacks, but to something else.
        const at = file.indexOf("IDAT");
        const rows = Buffer.from(Array.from({ length: pick(900) }, () => pick(random() < 0.5 ? 6 : 256)));
        damaged = Buffer.concat([file.subarray(0, at - 4), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
      }
      if (isIntactPng(damaged)) taken.push(damaged);
      else refused++;
    }
    // Both kinds are plenty, or the comparison says nothing.
    expect(taken.length).toBeGreaterThan(500);
    expect(refused).toBeGreaterThan(2000);
    expect(drawAll(taken)).toBe("");
  }, 60_000);
});

describe("a damaged logo already stored", () => {
  afterAll(async () => {
    await db.update(companyInfo).set({ logo: null, logoContentType: null });
  });

  it("is left out of the documents and the e-mail signature, and an intact one is not", async () => {
    const whole = testPng({ width: 60, height: 20, colourType: 6 });
    const damaged = Buffer.from(whole);
    damaged.fill(0x55, whole.indexOf("IDAT") + 4, whole.indexOf("IDAT") + 60);
    expect([logoContentType(whole), logoContentType(damaged)]).toEqual(["image/png", null]);
    expect(signatureLogo(whole)).toMatchObject({ contentType: "image/png", width: 60, height: 20 });
    expect(signatureLogo(damaged)).toBeNull();

    const pictures = async (logo: Buffer) => {
      await db.update(companyInfo).set({ logo, logoContentType: "image/png" });
      const pdf = await testDocumentPdfService.renderVerificationList({ title: "Prov", subtitle: "Prov", verifications: [], emptyText: "Inga verifikat" });
      return pdf.toString("latin1").split("/Subtype /Image").length - 1;
    };
    // The picture and its transparency.
    expect(await pictures(whole)).toBe(2);
    expect(await pictures(damaged)).toBe(0);
  });
});

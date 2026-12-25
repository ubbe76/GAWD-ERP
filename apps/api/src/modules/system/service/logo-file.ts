import { inflateSync } from "node:zlib";
import { hasSignature } from "../../purchase/service/invoice-scan/file-signature.js";

// The company logo is printed on the PDF documents and sent in the e-mail
// signature, and both read PNG and JPEG only (pdfkit skips anything else, so a
// WebP or SVG logo would be missing on every document).
const LOGO_TYPES = ["image/png", "image/jpeg"] as const;

// The type the bytes say, never the one the browser sent along. null = not a
// logo the documents can use. Asked at the upload AND before a stored logo is
// drawn: one saved earlier, or read in from a backup, was never checked.
export function logoContentType(data: Buffer): (typeof LOGO_TYPES)[number] | null {
  const type = LOGO_TYPES.find((t) => hasSignature(t, data));
  if (!type || (type === "image/png" && !isIntactPng(data))) return null;
  return type;
}

// Channels per colour type, and the bit depths the format allows for it.
const COLOUR_TYPES = new Map<number, { channels: number; bits: readonly number[] }>([
  [0, { channels: 1, bits: [1, 2, 4, 8, 16] }],
  [2, { channels: 3, bits: [8, 16] }],
  [3, { channels: 1, bits: [1, 2, 4, 8] }],
  [4, { channels: 2, bits: [8, 16] }],
  [6, { channels: 4, bits: [8, 16] }],
]);
const ONE_PASS = [[0, 0, 1, 1]] as const;
// Adam7: x0, y0, dx, dy of the seven passes of an interlaced picture.
const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] as const;
// 24 megapixels is a camera's picture; unpacked it is about 100 MB.
const MAX_PIXELS = 24_000_000;

// True when pdfkit can draw the PNG. Its decoder (png-js) unpacks a picture
// with transparency in a zlib callback and THROWS there, where no try/catch
// around doc.image reaches: a cut-off file as the logo ended the whole process
// at the next document (2026-12-25) — with several companies, for all of them.
// It can also go round for ever on a block length above 2^31. So everything it
// relies on is checked here first; png-logo.test.ts compares the two on
// thousands of damaged files.
export function isIntactPng(data: Buffer): boolean {
  let header: { width: number; height: number; channels: number; bits: number; interlaced: boolean } | null = null;
  let palette = false;
  let ended = false;
  const packed: Buffer[] = [];

  for (let pos = 8; !ended; ) {
    if (pos + 12 > data.length) return false;
    const size = data.readUInt32BE(pos);
    if (pos + 12 + size > data.length) return false;
    const type = data.toString("latin1", pos + 4, pos + 8);
    const body = data.subarray(pos + 8, pos + 8 + size);
    pos += 12 + size;

    if ((type === "IHDR") !== (header === null)) return false;
    if (type === "IHDR") {
      if (size !== 13) return false;
      const colour = COLOUR_TYPES.get(body[9]!);
      const bits = body[8]!;
      if (!colour?.bits.includes(bits) || body[10] !== 0 || body[11] !== 0 || body[12]! > 1) return false;
      header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), channels: colour.channels, bits, interlaced: body[12] === 1 };
      if (header.width === 0 || header.height === 0 || header.width * header.height > MAX_PIXELS) return false;
      palette = body[9] === 3; // needs a PLTE
    } else if (type === "PLTE") {
      if (size === 0 || size % 3 !== 0 || size > 768) return false;
      palette = false;
    } else if (type === "IDAT") packed.push(body);
    else if (type === "IEND") ended = true;
  }
  if (!header || palette) return false;

  const { width, height, channels, bits, interlaced } = header;
  const passes = (interlaced ? ADAM7 : ONE_PASS)
    .map(([x0, y0, dx, dy]) => ({ columns: Math.ceil((width - x0) / dx), rows: Math.ceil((height - y0) / dy) }))
    .filter((p) => p.columns > 0 && p.rows > 0)
    .map((p) => ({ rows: p.rows, rowBytes: 1 + Math.ceil((p.columns * channels * bits) / 8) }));
  const expected = passes.reduce((sum, p) => sum + p.rows * p.rowBytes, 0);
  let rows: Buffer;
  try {
    rows = inflateSync(Buffer.concat(packed), { maxOutputLength: expected + 1024 });
  } catch {
    return false;
  }
  if (rows.length < expected) return false;
  // Every row begins with the number of its filter, 0–4.
  let pos = 0;
  for (const pass of passes) {
    for (let row = 0; row < pass.rows; row++, pos += pass.rowBytes) if (rows[pos]! > 4) return false;
  }
  return true;
}

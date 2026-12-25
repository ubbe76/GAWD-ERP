import { crc32, deflateSync } from "node:zlib";

// Real PNG files for the tests: every kind the format has, with rows filtered
// at random (all five filters) and pixels that do not compress. Seeded, so a
// file is the same in every run.

export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function chunk(type: string, body: Buffer): Buffer {
  const head = Buffer.concat([Buffer.from(type, "latin1"), body]);
  const out = Buffer.alloc(8 + body.length + 4);
  out.writeUInt32BE(body.length, 0);
  head.copy(out, 4);
  out.writeUInt32BE(crc32(head), 8 + body.length);
  return out;
}

export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

export interface PngKind {
  width: number;
  height: number;
  colourType: 0 | 2 | 3 | 4 | 6;
  bits?: number;
  interlaced?: boolean;
  transparent?: boolean;
  seed?: number;
}

export function testPng(kind: PngKind): Buffer {
  const { width, height, colourType, bits = 8, interlaced = false, transparent = false } = kind;
  const random = seeded(kind.seed ?? 1);
  const byte = () => Math.floor(random() * 256);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([bits, colourType, 0, 0, interlaced ? 1 : 0], 8);
  const rows: Buffer[] = [];
  for (const [x0, y0, dx, dy] of interlaced ? ADAM7 : [[0, 0, 1, 1]]) {
    const columns = Math.ceil((width - x0!) / dx!);
    const count = Math.ceil((height - y0!) / dy!);
    if (columns <= 0 || count <= 0) continue;
    for (let r = 0; r < count; r++) {
      const row = Buffer.alloc(1 + Math.ceil((columns * CHANNELS[colourType]! * bits) / 8));
      for (let i = 1; i < row.length; i++) row[i] = byte();
      row[0] = Math.floor(random() * 5);
      rows.push(row);
    }
  }
  const parts = [PNG_SIGNATURE, chunk("IHDR", header)];
  if (colourType === 3) parts.push(chunk("PLTE", Buffer.from(Array.from({ length: 3 * 2 ** bits }, byte))));
  if (transparent) parts.push(chunk("tRNS", colourType === 3 ? Buffer.from([0, 128]) : Buffer.alloc(colourType === 2 ? 6 : 2)));
  return Buffer.concat([...parts, chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}

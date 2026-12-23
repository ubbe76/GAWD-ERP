// Reading a .zip without a dependency: the central directory (what the
// archive holds, before anything is unpacked) and one entry at a time. Used
// for an uploaded .zip of import files (import-parts.ts) and for bounding an
// .xlsx — which is a zip too — before the reader opens it (xlsx.ts). Pure.
import { inflateRawSync } from "node:zlib";

export interface ZipDirectoryEntry {
  name: string;
  directory: boolean;
  encrypted: boolean;
  /** 0 = stored, 8 = deflate; anything else is not read. */
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const ZIP64 = 0xffffffff;

// The names a zip written on Windows (Skicka till → Komprimerad mapp) or by
// an old program carries without the UTF-8 flag: code page 850, of which the
// letters a Swedish file name needs are read. Everything else outside ASCII
// becomes "_" — the name is only shown.
const CP850: Record<number, string> = {
  0x86: "å", 0x84: "ä", 0x94: "ö", 0x8f: "Å", 0x8e: "Ä", 0x99: "Ö",
  0x82: "é", 0x90: "É", 0x81: "ü", 0x9a: "Ü", 0x91: "æ", 0x92: "Æ", 0x9b: "ø", 0x9d: "Ø",
};

function entryName(bytes: Buffer, utf8: boolean): string {
  if (!utf8) {
    try {
      // Some programs write UTF-8 without saying so.
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return [...bytes].map((byte) => (byte < 0x80 ? String.fromCharCode(byte) : (CP850[byte] ?? "_"))).join("");
    }
  }
  return bytes.toString("utf8");
}

// null when the buffer has no readable central directory.
export function readZipDirectory(buf: Buffer): ZipDirectoryEntry[] | null {
  const min = Math.max(0, buf.length - 65557);
  let eocd = -1;
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  const entries: ZipDirectoryEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (offset + 46 > buf.length || buf.readUInt32LE(offset) !== CENTRAL) return null;
    const flags = buf.readUInt16LE(offset + 8);
    const nameLength = buf.readUInt16LE(offset + 28);
    const extraLength = buf.readUInt16LE(offset + 30);
    const commentLength = buf.readUInt16LE(offset + 32);
    const name = entryName(buf.subarray(offset + 46, offset + 46 + nameLength), (flags & 0x0800) !== 0);
    entries.push({
      name,
      directory: /[\\/]$/.test(name),
      encrypted: (flags & 0x0001) !== 0,
      method: buf.readUInt16LE(offset + 10),
      compressedSize: buf.readUInt32LE(offset + 20),
      size: buf.readUInt32LE(offset + 24),
      localOffset: buf.readUInt32LE(offset + 42),
    });
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

// The summed uncompressed size, as the directory states it. ZIP64 sizes
// count as too large — no import file needs them.
export const unpackedBytesOf = (entries: readonly ZipDirectoryEntry[]): number =>
  entries.reduce((sum, entry) => sum + (entry.size === ZIP64 ? Number.POSITIVE_INFINITY : entry.size), 0);

export function zipUnpackedBytes(buf: Buffer): number | null {
  const entries = readZipDirectory(buf);
  return entries === null ? null : unpackedBytesOf(entries);
}

// Every OOXML file (.xlsx) carries this part at its root; a .zip of files
// does not.
export const isOoxmlArchive = (entries: readonly ZipDirectoryEntry[]): boolean =>
  entries.some((entry) => entry.name === "[Content_Types].xml");

// The entry's bytes, or null when it cannot be read: encrypted, packed in
// another way, damaged — or larger than the directory said, which is how a
// zip bomb gets past the summed size.
export function readZipEntry(buf: Buffer, entry: ZipDirectoryEntry): Buffer | null {
  const { localOffset: offset, compressedSize, size } = entry;
  if (entry.encrypted || (entry.method !== 0 && entry.method !== 8)) return null;
  if (compressedSize === ZIP64 || size === ZIP64 || offset + 30 > buf.length || buf.readUInt32LE(offset) !== LOCAL) return null;
  const start = offset + 30 + buf.readUInt16LE(offset + 26) + buf.readUInt16LE(offset + 28);
  if (start + compressedSize > buf.length) return null;
  const packed = buf.subarray(start, start + compressedSize);
  if (entry.method === 0) return compressedSize === size ? packed : null;
  if (size === 0) return Buffer.alloc(0);
  try {
    const data = inflateRawSync(packed, { maxOutputLength: size });
    return data.length === size ? data : null;
  } catch {
    return null;
  }
}

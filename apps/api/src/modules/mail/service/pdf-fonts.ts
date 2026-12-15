import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The typeface of every PDF the API draws (granskning 2026-11-11, the
// user's choice): Liberation Sans, embedded. pdfkit's built-in Helvetica is
// a WinAnsi font — every character above 0xFF (Ł, ś, č, ř, ő, ș, Ω, ≤, ≈,
// √, U+2212 …) was encoded wrong and garbled the REST of the text call too
// ("Łódź Meble Spółka z o.o." came out as rubbish). An embedded TrueType
// font is written as glyph ids with a ToUnicode map, so any character the
// font has prints and extracts, and one it lacks (⌀ U+2300) becomes the
// font's .notdef box without touching its neighbours. Every character has
// its own glyph in 2.1.5 (no-break space, soft hyphen …), so the ToUnicode
// map gives back exactly what was printed — "1 234,50" keeps its U+00A0.
//
// Liberation Sans is metric-compatible with Helvetica/Arial (same advance
// widths; only a few kerning pairs differ), and registerDocumentFonts gives
// it Helvetica's VERTICAL metrics
// too — pdfkit places text by the font's ascender and spaces lines by
// ascender + gap − descender, and Liberation's own (905/−212/33 per 1000
// against Helvetica's 718/−207/231) would have moved every line ~0.19 em
// down and changed every heightOfString. With the patch below every y,
// row height and page break is what it was with Helvetica. It also gives
// the control characters Helvetica's zero width (CONTROL_CHARACTERS below).
//
// The files are Liberation Sans 2.1.5 (liberationfonts/liberation-fonts,
// the official GitHub release), in apps/api/assets/fonts with their
// license (SIL Open Font License 1.1) — production must not depend on a
// package's internals. ONE place registers them; every renderer calls
// registerDocumentFonts right after `new PDFDocument` and uses the names
// below, never "Helvetica".

export const FONT = "LiberationSans";
export const FONT_BOLD = "LiberationSans-Bold";
export const FONT_ITALIC = "LiberationSans-Italic";

// Helvetica's AFM metrics as pdfkit computes them (Ascender, Descender,
// lineGap = FontBBox height − (Ascender − Descender)); the bold cut has a
// taller bounding box and therefore a larger gap. pdfgranskning.test.ts compares
// these with pdfkit's own standard fonts.
const FACES = [
  { name: FONT, file: "LiberationSans-Regular.ttf", metrics: { ascender: 718, descender: -207, lineGap: 231 } },
  { name: FONT_BOLD, file: "LiberationSans-Bold.ttf", metrics: { ascender: 718, descender: -207, lineGap: 265 } },
  { name: FONT_ITALIC, file: "LiberationSans-Italic.ttf", metrics: { ascender: 718, descender: -207, lineGap: 231 } },
] as const;

// Where the files are, relative to this module: the source tree (dev, the
// tests — src/modules/mail/service/) or the esbuild bundle (dist/server.js,
// in the image /app/apps/api/dist with the fonts COPY:d to
// /app/apps/api/assets — apps/api/Dockerfile). Both resolve to
// apps/api/assets/fonts.
const FONT_DIR_CANDIDATES = ["../../../../assets/fonts/", "../assets/fonts/"];

export function documentFontDir(): string {
  for (const candidate of FONT_DIR_CANDIDATES) {
    const dir = fileURLToPath(new URL(candidate, import.meta.url));
    if (existsSync(`${dir}${FACES[0].file}`)) return dir;
  }
  throw new Error(
    `Typsnitten för PDF-dokumenten saknas (${FACES[0].file}); letade i ${FONT_DIR_CANDIDATES.map((c) =>
      fileURLToPath(new URL(c, import.meta.url))
    ).join(", ")}`
  );
}

// Ordertexter (0254): the typefaces a formatted order text can choose — the
// rest of the Liberation family from the SAME release (2.1.5): Sans Bold
// Italic, Serif ×4 and Mono ×4. Sans keeps Helvetica's vertical metrics as
// above; Serif and Mono get Times' and Courier's AFM metrics the same way
// (Liberation Serif/Mono are metric-compatible with Times New Roman/Courier
// New, and the fonts' own hhea values — 891/−216 and 833/−300 per 1000 —
// include the line spacing: mixed on one line with Sans' 718 they would
// push the baseline ~0.2 em down and open every line they appear on).
// With the AFM values the three families share a baseline and a line of
// Serif or Mono is as tall as one of Sans.
//
// These faces are opened LAZILY (documentFont): a document without formatted
// texts never parses or embeds them, so every other PDF is byte for byte
// what it was.
export type RichFontFamily = "sans" | "serif" | "mono";
const TIMES = { ascender: 683, descender: -217 };
const COURIER = { ascender: 629, descender: -157 };
const RICH_FACES = [
  { name: "LiberationSans-BoldItalic", file: "LiberationSans-BoldItalic.ttf", metrics: { ascender: 718, descender: -207, lineGap: 265 } },
  { name: "LiberationSerif", file: "LiberationSerif-Regular.ttf", metrics: { ...TIMES, lineGap: 216 } },
  { name: "LiberationSerif-Bold", file: "LiberationSerif-Bold.ttf", metrics: { ...TIMES, lineGap: 253 } },
  { name: "LiberationSerif-Italic", file: "LiberationSerif-Italic.ttf", metrics: { ...TIMES, lineGap: 200 } },
  { name: "LiberationSerif-BoldItalic", file: "LiberationSerif-BoldItalic.ttf", metrics: { ...TIMES, lineGap: 239 } },
  { name: "LiberationMono", file: "LiberationMono-Regular.ttf", metrics: { ...COURIER, lineGap: 269 } },
  { name: "LiberationMono-Bold", file: "LiberationMono-Bold.ttf", metrics: { ...COURIER, lineGap: 265 } },
  { name: "LiberationMono-Italic", file: "LiberationMono-Italic.ttf", metrics: { ...COURIER, lineGap: 269 } },
  { name: "LiberationMono-BoldItalic", file: "LiberationMono-BoldItalic.ttf", metrics: { ...COURIER, lineGap: 265 } },
] as const;
type FaceName = (typeof FACES)[number]["name"] | (typeof RICH_FACES)[number]["name"];
const ALL_FACES: readonly { name: FaceName; file: string; metrics: { ascender: number; descender: number; lineGap: number } }[] = [
  ...FACES,
  ...RICH_FACES,
];

// The face of a family in a style — the name documentFont takes.
const FAMILY_FACES: Record<RichFontFamily, readonly [FaceName, FaceName, FaceName, FaceName]> = {
  // regular, bold, italic, bold italic
  sans: [FONT, FONT_BOLD, FONT_ITALIC, "LiberationSans-BoldItalic"],
  serif: ["LiberationSerif", "LiberationSerif-Bold", "LiberationSerif-Italic", "LiberationSerif-BoldItalic"],
  mono: ["LiberationMono", "LiberationMono-Bold", "LiberationMono-Italic", "LiberationMono-BoldItalic"],
};
export function richFontName(family: RichFontFamily, bold: boolean, italic: boolean): FaceName {
  return FAMILY_FACES[family][(bold ? 1 : 0) + (italic ? 2 : 0)]!;
}

// Read once per process, each file when first needed — every document
// parses its own copy (pdfkit embeds a per-document subset), but the bytes
// come from here.
const fontFiles = new Map<string, Buffer>();
function fontFile(face: { name: string; file: string }): Buffer {
  let bytes = fontFiles.get(face.name);
  if (!bytes) {
    bytes = readFileSync(`${documentFontDir()}${face.file}`);
    fontFiles.set(face.name, bytes);
  }
  return bytes;
}

// The part of pdfkit's EmbeddedFont the patch touches (pdfkit 0.19; not in
// @types/pdfkit). pdfgranskning.test.ts fails if a pdfkit upgrade renames them.
interface PdfkitEmbeddedFont {
  ascender: number;
  descender: number;
  lineGap: number;
  layout(text: string, features?: unknown, onlyWidth?: boolean): unknown;
}

// Control characters (C0 and DEL) have no glyph in the TrueType font, so
// they would measure and draw as its .notdef box — 1536/2048 em wide. The
// line wrapper measures a word WITH its "\n" (only drawing strips it), so a
// multi-line text broke earlier than with Helvetica, and a "\r" from a
// pasted CRLF text or a tab printed a box. Helvetica (AFM) gave them no
// width and no mark; so does this.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g;

// Opens a face in the document and gives it its metrics and the control
// character filter. pdfkit caches the opened font object per document, so
// the patch holds for every later doc.font(name).
const patched = new WeakSet<object>();
function openFace(doc: PDFKit.PDFDocument, face: (typeof ALL_FACES)[number]): void {
  doc.font(face.name);
  const font = (doc as unknown as { _font: PdfkitEmbeddedFont })._font;
  if (patched.has(font)) return;
  patched.add(font);
  Object.assign(font, face.metrics);
  // layout() is the one path behind both widthOfString and encode.
  const layout = font.layout.bind(font);
  font.layout = (text, features, onlyWidth) => layout(text.replace(CONTROL_CHARACTERS, ""), features, onlyWidth);
}

export function registerDocumentFonts(doc: PDFKit.PDFDocument): void {
  for (const face of FACES) {
    doc.registerFont(face.name, fontFile(face));
    openFace(doc, face);
  }
  doc.font(FONT);
}

// Selects a face by name — one of the three above or a formatted text's
// (richFontName) — registering and patching it on first use in this
// document, and answers its ascender per 1000 (where pdfkit puts the
// baseline under the y it is given).
export function documentFont(doc: PDFKit.PDFDocument, name: FaceName): { ascender: number; descender: number } {
  const face = ALL_FACES.find((f) => f.name === name)!;
  const registered = (doc as unknown as { _registeredFonts: Record<string, unknown> })._registeredFonts;
  if (!registered[face.name]) doc.registerFont(face.name, fontFile(face));
  openFace(doc, face);
  return { ascender: face.metrics.ascender, descender: face.metrics.descender };
}

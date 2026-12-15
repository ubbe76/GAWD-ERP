// Ordertexter (0254): the pure translation between the editor's (TipTap /
// ProseMirror) JSON and the stored document format, and the normalisation of
// pasted content. No React, no TipTap imports — it is tested on its own
// (web-order-text-editor.test.ts) and the server's strict schema
// (orderTextDocumentSchema) must accept whatever editorJsonToDocument returns.
//
// The editor schema is built to hold exactly the stored format, so the
// translation is mostly cleaning up: the editor writes `level` on headings and
// `null` for unset attributes, a pasted document may carry anything, and the
// stored format wants every obligatory attribute filled in. Whatever the
// editor cannot express is dropped here, never sent.
import { hexToOklch } from "./themeCore";
import {
  ORDER_TEXT_ALIGNMENTS,
  ORDER_TEXT_COLOR_KEYS,
  ORDER_TEXT_CONTENT_MAX_BYTES,
  ORDER_TEXT_DEFAULT_COLOR,
  ORDER_TEXT_DEFAULT_FONT,
  ORDER_TEXT_DEFAULT_SIZE,
  ORDER_TEXT_FONTS,
  ORDER_TEXT_LIST_START_MAX,
  ORDER_TEXT_MAX_LENGTH,
  ORDER_TEXT_MAX_LIST_DEPTH,
  ORDER_TEXT_SIZE_KEYS,
  orderTextPlainText,
  sanitizeOrderTextNodeText,
  type OrderTextAlign,
  type OrderTextBlock,
  type OrderTextColor,
  type OrderTextDocument,
  type OrderTextFont,
  type OrderTextInline,
  type OrderTextList,
  type OrderTextListItem,
  type OrderTextMark,
  type OrderTextParagraph,
  type OrderTextSize,
} from "./orderTextCatalog";

// --- Pasted values: colour, typeface and size ------------------------------

const NAMED_COLORS: Record<string, [number, number, number]> = {
  black: [0, 0, 0],
  white: [255, 255, 255],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  silver: [192, 192, 192],
  red: [255, 0, 0],
  maroon: [128, 0, 0],
  orange: [255, 165, 0],
  yellow: [255, 255, 0],
  olive: [128, 128, 0],
  lime: [0, 255, 0],
  green: [0, 128, 0],
  teal: [0, 128, 128],
  aqua: [0, 255, 255],
  cyan: [0, 255, 255],
  blue: [0, 0, 255],
  navy: [0, 0, 128],
  purple: [128, 0, 128],
  fuchsia: [255, 0, 255],
  magenta: [255, 0, 255],
  brown: [165, 42, 42],
};

// A CSS colour (#rgb, #rrggbb, rgb()/rgba(), a basic name) as [r, g, b], or
// null when it is none of those (inherit, var(…), hsl …).
export function parseCssColor(value: string): [number, number, number] | null {
  const text = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text);
  if (hex) {
    const digits = hex[1]!.length === 3 ? [...hex[1]!].map((d) => d + d).join("") : hex[1]!;
    return [parseInt(digits.slice(0, 2), 16), parseInt(digits.slice(2, 4), 16), parseInt(digits.slice(4, 6), 16)];
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/.exec(text);
  if (rgb) return [Math.min(255, Number(rgb[1])), Math.min(255, Number(rgb[2])), Math.min(255, Number(rgb[3]))];
  return NAMED_COLORS[text] ?? null;
}

// A pasted colour ⇒ a palette colour by what it looks like, not by RGB
// distance — that made white, light grey, pink and light blue purple (found
// 2026-12-15). In OKLCH:
// - a grey (chroma under 0.04): white and light grey (lightness over 0.75)
//   are the normal text colour — on paper they would not show, and they
//   mostly come from a page with a dark background; mid and dark grey are
//   Grå, near-black Svart;
// - a colour by its hue, light or dark alike: pink is red, light blue blue,
//   yellow orange, and the orange/yellow band under lightness 0.5 brown.
// null when the value is no colour.
export function nearestPaletteColor(value: string): OrderTextColor | null {
  const rgb = parseCssColor(value);
  if (!rgb) return null;
  const { l, c, h } = hexToOklch(`#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`);
  if (c < 0.04) {
    if (l > 0.75) return ORDER_TEXT_DEFAULT_COLOR;
    return l < 0.3 ? "black" : "gray";
  }
  if (h >= 345 || h < 40) return "red";
  if (h < 115) return l < 0.5 ? "brown" : "orange";
  if (h < 200) return "green";
  if (h < 285) return "blue";
  return "purple";
}

// A pasted font-family list ⇒ the family it belongs to: fixed width,
// serif or sans (the unknown ones read as sans, the documents' own).
export function fontFromFamily(value: string): OrderTextFont {
  const family = value.toLowerCase();
  if (/mono|courier|consolas|menlo|monaco|lucida console|typewriter/.test(family)) return "mono";
  // The first named family decides ("Georgia, serif" is serif, "Arial, serif" sans).
  const first = family.split(",")[0]!.replace(/["']/g, "").trim();
  if (/sans|arial|helvetica|calibri|verdana|tahoma|segoe|roboto|inter|open sans|trebuchet/.test(first)) return "sans";
  if (/serif|times|georgia|garamond|cambria|palatino|book antiqua|minion|baskerville|didot/.test(first)) return "serif";
  if (first === "") return "sans";
  return /\bserif\b/.test(family) && !/sans/.test(family) ? "serif" : "sans";
}

// A pasted font-size ⇒ one of the three print sizes, by points. The bands
// follow what the source means, not the nearest print size: Word's body
// text is 10–12 pt and a web page's 16 px (12 pt) — both are Normal here
// (9 pt in the PDF), otherwise an ordinary Word paste came out Stor. Under
// 9 pt is Liten, 13,5 pt (18 px) and up Stor. Nav's own copied text carries
// its keys in data-* attributes and never comes this way (orderTextExtensions).
// null when it says nothing usable (inherit, a percentage …).
export function sizeFromCss(value: string): OrderTextSize | null {
  const text = value.trim().toLowerCase();
  const keyword: Record<string, OrderTextSize> = {
    "xx-small": "small",
    "x-small": "small",
    small: "small",
    smaller: "small",
    medium: "normal",
    large: "large",
    "x-large": "large",
    "xx-large": "large",
    larger: "large",
  };
  if (keyword[text]) return keyword[text]!;
  const match = /^(\d+(?:\.\d+)?)\s*(pt|px|em|rem)$/.exec(text);
  if (!match) return null;
  const amount = Number(match[1]);
  const points = match[2] === "pt" ? amount : match[2] === "px" ? amount * 0.75 : amount * 9;
  if (points < 9) return "small";
  if (points < 13.5) return "normal";
  return "large";
}

export interface TextStyleAttrs {
  color?: OrderTextColor;
  font?: OrderTextFont;
  size?: OrderTextSize;
}

// What a stored/pasted/edited `textStyle` carries, as the format wants it:
// keys only, the defaults (black, sans, normal) left out. The inputs may be
// keys already or CSS values (`fontFamily`/`fontSize` are the names a
// pasted style gives). null when nothing is left.
export function normalizeTextStyle(attrs: unknown): TextStyleAttrs | null {
  if (attrs === null || typeof attrs !== "object") return null;
  const record = attrs as Record<string, unknown>;
  const out: TextStyleAttrs = {};
  const color = record.color;
  if (typeof color === "string" && color !== "") {
    const key = (ORDER_TEXT_COLOR_KEYS as readonly string[]).includes(color) ? (color as OrderTextColor) : nearestPaletteColor(color);
    if (key && key !== ORDER_TEXT_DEFAULT_COLOR) out.color = key;
  }
  const fontValue = record.font ?? record.fontFamily;
  if (typeof fontValue === "string" && fontValue !== "") {
    const font = (ORDER_TEXT_FONTS as readonly string[]).includes(fontValue) ? (fontValue as OrderTextFont) : fontFromFamily(fontValue);
    if (font !== ORDER_TEXT_DEFAULT_FONT) out.font = font;
  }
  const sizeValue = record.size ?? record.fontSize;
  if (typeof sizeValue === "string" && sizeValue !== "") {
    const size = (ORDER_TEXT_SIZE_KEYS as readonly string[]).includes(sizeValue) ? (sizeValue as OrderTextSize) : sizeFromCss(sizeValue);
    if (size && size !== ORDER_TEXT_DEFAULT_SIZE) out.size = size;
  }
  return Object.keys(out).length === 0 ? null : out;
}

// A pasted element's inline style ⇒ text style attributes (the editor's
// `textStyle` mark reads this for span/font elements).
export function textStyleFromCss(style: { color?: string; fontFamily?: string; fontSize?: string }): TextStyleAttrs | null {
  return normalizeTextStyle({ color: style.color, fontFamily: style.fontFamily, fontSize: style.fontSize });
}

// A pasted alignment ⇒ one of ours (start/justify/… read as left).
export function alignFromCss(value: string | null | undefined): OrderTextAlign {
  const text = (value ?? "").trim().toLowerCase();
  return text === "center" ? "center" : text === "right" || text === "end" ? "right" : "left";
}

// --- The editor's JSON ⇒ the stored document ------------------------------

export interface EditorNode {
  type?: string;
  attrs?: Record<string, unknown> | null;
  content?: EditorNode[];
  text?: string;
  marks?: { type?: string; attrs?: Record<string, unknown> | null }[];
}

const MARK_ORDER = ["bold", "italic", "underline", "strike", "textStyle"] as const;

function cleanMarks(marks: EditorNode["marks"]): OrderTextMark[] {
  const seen = new Set<string>();
  const style: TextStyleAttrs = {};
  for (const mark of marks ?? []) {
    if (!mark?.type) continue;
    if (mark.type === "textStyle") {
      Object.assign(style, normalizeTextStyle(mark.attrs) ?? {});
      seen.add("textStyle");
    } else if (mark.type === "bold" || mark.type === "italic" || mark.type === "underline" || mark.type === "strike") {
      seen.add(mark.type);
    }
  }
  const out: OrderTextMark[] = [];
  for (const type of MARK_ORDER) {
    if (!seen.has(type)) continue;
    if (type === "textStyle") {
      if (Object.keys(style).length > 0) out.push({ type, attrs: style });
    } else out.push({ type });
  }
  return out;
}

function sameMarks(a: OrderTextMark[], b: OrderTextMark[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function inlineOf(nodes: EditorNode[] | undefined): OrderTextInline[] {
  const out: OrderTextInline[] = [];
  const push = (text: string, marks: OrderTextMark[]) => {
    for (let i = 0; i < text.length; ) {
      // Never split a surrogate pair (an emoji): a lone half is not a valid
      // string for the server (400) or Postgres' jsonb.
      let end = Math.min(i + ORDER_TEXT_MAX_LENGTH, text.length);
      const before = text.charCodeAt(end - 1);
      if (end < text.length && before >= 0xd800 && before <= 0xdbff) end -= 1;
      const piece = text.slice(i, end);
      i = end;
      const last = out[out.length - 1];
      // Neighbouring runs with the same marks are one node.
      if (last?.type === "text" && sameMarks(last.marks ?? [], marks) && last.text.length + piece.length <= ORDER_TEXT_MAX_LENGTH) {
        last.text += piece;
      } else {
        out.push(marks.length > 0 ? { type: "text", text: piece, marks } : { type: "text", text: piece });
      }
    }
  };
  for (const node of nodes ?? []) {
    if (node.type === "hardBreak") out.push({ type: "hardBreak" });
    else if (node.type === "text" && typeof node.text === "string") {
      // A line break inside a text run (pasted plain text) is a space.
      const text = sanitizeOrderTextNodeText(node.text);
      if (text !== "") push(text, cleanMarks(node.marks));
    } else if (node.content) out.push(...inlineOf(node.content));
  }
  return out;
}

function alignOf(attrs: EditorNode["attrs"]): OrderTextAlign {
  const value = attrs?.align ?? attrs?.textAlign;
  return (ORDER_TEXT_ALIGNMENTS as readonly unknown[]).includes(value) ? (value as OrderTextAlign) : "left";
}

function paragraphOf(node: EditorNode): OrderTextParagraph {
  return { type: "paragraph", attrs: { align: alignOf(node.attrs) }, content: inlineOf(node.content) };
}

function startOf(attrs: EditorNode["attrs"]): number {
  const start = Number(attrs?.start);
  return Number.isInteger(start) ? Math.min(ORDER_TEXT_LIST_START_MAX, Math.max(1, start)) : 1;
}

// A list item's paragraph(s) and nested lists. A heading in an item is a
// paragraph (the format has no heading in a list); a list nested deeper than
// ORDER_TEXT_MAX_LIST_DEPTH is lifted into the level-3 list as items of their
// own. `lifted` collects those.
function itemOf(node: EditorNode, level: number, lifted: OrderTextListItem[]): OrderTextListItem {
  const content: OrderTextListItem["content"] = [];
  const nested: EditorNode[] = [];
  for (const child of node.content ?? []) {
    if (child.type === "bulletList" || child.type === "orderedList") nested.push(child);
    else if (child.type === "paragraph" || child.type === "heading") {
      content.push(paragraphOf(child));
    } else if (child.content) {
      // Anything else (a blockquote in a pasted item …): its text blocks.
      for (const block of blocksOf(child, level)) {
        if (block.type === "paragraph" || block.type === "heading") content.push({ ...block, type: "paragraph" });
      }
    }
  }
  if (content.length === 0) content.push({ type: "paragraph", attrs: { align: "left" }, content: [] });
  for (const list of nested) {
    if (level < ORDER_TEXT_MAX_LIST_DEPTH) {
      const converted = listOf(list, level + 1);
      if (converted) content.push(converted);
    } else {
      lifted.push(...itemsOf(list, level, lifted));
    }
  }
  return { type: "listItem", content };
}

function itemsOf(node: EditorNode, level: number, lifted: OrderTextListItem[]): OrderTextListItem[] {
  const items: OrderTextListItem[] = [];
  for (const child of node.content ?? []) {
    if (child.type === "listItem") items.push(itemOf(child, level, lifted));
    else if (child.type === "paragraph" || child.type === "heading") {
      items.push({ type: "listItem", content: [paragraphOf(child)] });
    }
  }
  return items;
}

function listOf(node: EditorNode, level: number): OrderTextList | null {
  const lifted: OrderTextListItem[] = [];
  const items = itemsOf(node, level, lifted);
  items.push(...lifted);
  if (items.length === 0) return null;
  return node.type === "orderedList"
    ? { type: "orderedList", attrs: { start: startOf(node.attrs) }, content: items }
    : { type: "bulletList", content: items };
}

function blocksOf(node: EditorNode, level = 1): OrderTextBlock[] {
  switch (node.type) {
    case "paragraph":
      return [paragraphOf(node)];
    case "heading":
      return [{ type: "heading", attrs: { align: alignOf(node.attrs) }, content: inlineOf(node.content) }];
    case "bulletList":
    case "orderedList": {
      const list = listOf(node, level);
      return list ? [list] : [];
    }
    case "text":
    case "hardBreak":
      return [{ type: "paragraph", attrs: { align: "left" }, content: inlineOf([node]) }];
    case "horizontalRule":
    case "image":
      return [];
    default:
      // doc, blockquote, codeBlock … : their blocks / text lines.
      if (node.type === "codeBlock") return [{ type: "paragraph", attrs: { align: "left" }, content: inlineOf(node.content) }];
      return (node.content ?? []).flatMap((child) => blocksOf(child, level));
  }
}

// The editor's JSON as the stored document: every obligatory attribute and
// content filled in, unknown nodes unwrapped, marks cleaned. Never empty (an
// empty editor is one empty paragraph — orderTextDocumentProblem says no).
export function editorJsonToDocument(json: unknown): OrderTextDocument {
  const root = (json !== null && typeof json === "object" ? json : {}) as EditorNode;
  const blocks = blocksOf(root);
  return {
    type: "doc",
    content: blocks.length > 0 ? blocks : [{ type: "paragraph", attrs: { align: "left" }, content: [] }],
  };
}

// --- The stored document ⇒ the editor's JSON ------------------------------

function editorInline(content: readonly OrderTextInline[]): EditorNode[] | undefined {
  if (content.length === 0) return undefined;
  return content.map((node) =>
    node.type === "hardBreak"
      ? { type: "hardBreak" }
      : { type: "text", text: node.text, ...(node.marks && node.marks.length > 0 ? { marks: node.marks.map((m) => ({ ...m })) } : {}) }
  );
}

function editorBlock(block: OrderTextBlock | OrderTextParagraph): EditorNode {
  switch (block.type) {
    case "paragraph":
      return { type: "paragraph", attrs: { align: block.attrs.align }, content: editorInline(block.content) };
    case "heading":
      return { type: "heading", attrs: { level: 2, align: block.attrs.align }, content: editorInline(block.content) };
    case "bulletList":
      return { type: "bulletList", content: block.content.map(editorItem) };
    case "orderedList":
      return { type: "orderedList", attrs: { start: block.attrs.start }, content: block.content.map(editorItem) };
  }
}

function editorItem(item: OrderTextListItem): EditorNode {
  return { type: "listItem", content: item.content.map(editorBlock) };
}

export function documentToEditorJson(doc: OrderTextDocument): EditorNode {
  return { type: "doc", content: doc.content.map(editorBlock) };
}

// --- The limits the server also enforces (orderTextDocumentSchema) ---------

// Swedish message when the document cannot be saved, null when it can: the
// server refuses an empty text, a text over 2 000 characters and a document
// over 20 kB.
export function orderTextDocumentProblem(doc: OrderTextDocument): string | null {
  const length = orderTextPlainText(doc).length;
  if (length < 1) return "Skriv en text.";
  if (length > ORDER_TEXT_MAX_LENGTH) return `Texten är för lång (${length} av högst ${ORDER_TEXT_MAX_LENGTH} tecken).`;
  if (new TextEncoder().encode(JSON.stringify(doc)).length > ORDER_TEXT_CONTENT_MAX_BYTES) return "Texten har för mycket formatering.";
  return null;
}

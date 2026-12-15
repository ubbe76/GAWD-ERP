import {
  ORDER_TEXT_COLORS,
  ORDER_TEXT_DEFAULT_COLOR,
  ORDER_TEXT_DEFAULT_FONT,
  ORDER_TEXT_DEFAULT_SIZE,
  ORDER_TEXT_HEADING_SIZE_PT,
  ORDER_TEXT_SIZES,
  type OrderTextAlign,
  type OrderTextBlock,
  type OrderTextDocument,
  type OrderTextFont,
  type OrderTextInline,
  type OrderTextList,
  type OrderTextMark,
  type OrderTextParagraph,
} from "@navet/shared";

// Ordertexter (0254): the line layout of a formatted order text. Pure — no
// pdfkit, no DB: everything it needs to know about the typefaces comes
// through RichTextMetrics, so the PDF renderer (document-pdf.ts,
// drawRichTexts) and the tests hand it their own measurer.
//
// It turns a document into LINES: each with its exact height, the space
// above it, where its baseline sits and the segments to draw (x, text,
// style). The renderer only walks the lines — so the height it reserves is
// the height it draws, a page break can fall between any two lines, and a
// long text simply continues on the next page.

export interface RichTextStyle {
  family: OrderTextFont;
  bold: boolean;
  italic: boolean;
  // Points.
  size: number;
  // Hex, from the palette.
  color: string;
  underline: boolean;
  strike: boolean;
}

export interface RichTextMetrics {
  // The advance width of `text` set in `style`, in points.
  width(text: string, style: RichTextStyle): number;
  // How far the style reaches above and below its baseline, in points
  // (both positive).
  ascent(style: RichTextStyle): number;
  descent(style: RichTextStyle): number;
}

export interface RichTextSegment {
  // From the left edge of the text's box.
  x: number;
  width: number;
  text: string;
  style: RichTextStyle;
}

export interface RichTextLine {
  // Air above the line (between blocks and list items); 0 on the first line
  // of the text. The renderer drops it at the top of a new page.
  spaceBefore: number;
  height: number;
  // The baseline's distance below the line's top.
  baseline: number;
  segments: RichTextSegment[];
}

// A line is its tallest ascent + deepest descent, opened by this factor —
// 9 pt Sans gives 10.4 pt, the documents' own line height.
export const RICH_TEXT_LEADING = 1.25;
// Air between two blocks, above a heading that is not first, and between
// two list items.
export const RICH_TEXT_BLOCK_GAP = 3;
export const RICH_TEXT_HEADING_GAP = 6;
export const RICH_TEXT_ITEM_GAP = 1;
// A list level's indent: at least this, more when its widest marker needs it.
export const RICH_TEXT_LIST_INDENT = 14;
export const RICH_TEXT_MARKER_GAP = 4;
// A list nested into a very narrow column still gets this much text width.
const MIN_TEXT_WIDTH = 24;

const BASE_STYLE: RichTextStyle = {
  family: ORDER_TEXT_DEFAULT_FONT,
  bold: false,
  italic: false,
  size: ORDER_TEXT_SIZES[ORDER_TEXT_DEFAULT_SIZE],
  color: ORDER_TEXT_COLORS[ORDER_TEXT_DEFAULT_COLOR],
  underline: false,
  strike: false,
};

function styleOf(marks: readonly OrderTextMark[] | undefined, heading: boolean): RichTextStyle {
  const style = { ...BASE_STYLE };
  for (const mark of marks ?? []) {
    if (mark.type === "bold") style.bold = true;
    else if (mark.type === "italic") style.italic = true;
    else if (mark.type === "underline") style.underline = true;
    else if (mark.type === "strike") style.strike = true;
    else {
      if (mark.attrs.color) style.color = ORDER_TEXT_COLORS[mark.attrs.color];
      if (mark.attrs.font) style.family = mark.attrs.font;
      if (mark.attrs.size) style.size = ORDER_TEXT_SIZES[mark.attrs.size];
    }
  }
  // A heading is 13 pt bold whatever its marks say; typeface, colour and the
  // other marks are the text's own.
  if (heading) {
    style.size = ORDER_TEXT_HEADING_SIZE_PT;
    style.bold = true;
  }
  return style;
}

function sameStyle(a: RichTextStyle, b: RichTextStyle): boolean {
  return (
    a.family === b.family &&
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.size === b.size &&
    a.color === b.color &&
    a.underline === b.underline &&
    a.strike === b.strike
  );
}

interface Piece {
  text: string;
  style: RichTextStyle;
}
// What a paragraph breaks into: a word is unbreakable and may span several
// styles ("for" + bold "mat"), a space is where a line may end.
type Item = { kind: "word"; parts: Piece[] } | { kind: "space"; piece: Piece } | { kind: "break"; style: RichTextStyle };

function itemsOf(content: readonly OrderTextInline[], heading: boolean): Item[] {
  const items: Item[] = [];
  let lastStyle = styleOf(undefined, heading);
  for (const node of content) {
    if (node.type === "hardBreak") {
      items.push({ kind: "break", style: lastStyle });
      continue;
    }
    const style = styleOf(node.marks, heading);
    lastStyle = style;
    for (const chunk of node.text.split(/( +)/)) {
      if (chunk === "") continue;
      if (chunk[0] === " ") {
        items.push({ kind: "space", piece: { text: chunk, style } });
        continue;
      }
      const last = items[items.length - 1];
      if (last?.kind === "word") last.parts.push({ text: chunk, style });
      else items.push({ kind: "word", parts: [{ text: chunk, style }] });
    }
  }
  return items;
}

function lineBox(styles: readonly RichTextStyle[], metrics: RichTextMetrics): { height: number; baseline: number } {
  const ascent = Math.max(...styles.map((s) => metrics.ascent(s)));
  const descent = Math.max(...styles.map((s) => metrics.descent(s)));
  const height = (ascent + descent) * RICH_TEXT_LEADING;
  return { height, baseline: (height - (ascent + descent)) / 2 + ascent };
}

// One paragraph (or heading) into lines within [x, x + width].
function layoutParagraph(
  block: { attrs: { align: OrderTextAlign }; content: readonly OrderTextInline[] },
  heading: boolean,
  x: number,
  width: number,
  metrics: RichTextMetrics
): RichTextLine[] {
  const lines: RichTextLine[] = [];
  let pieces: Piece[] = [];
  let lineWidth = 0;
  let pending: Piece[] = [];
  let pendingWidth = 0;
  // Spaces that open a paragraph (or follow a line break) are the writer's
  // indent and stay; those where a line was wrapped are dropped.
  let wrapped = false;
  let emptyStyle = styleOf(undefined, heading);

  const flush = () => {
    // Adjacent pieces of one style become one segment, measured as drawn.
    const merged: Piece[] = [];
    for (const piece of pieces) {
      const last = merged[merged.length - 1];
      if (last && sameStyle(last.style, piece.style)) last.text += piece.text;
      else merged.push({ ...piece });
    }
    const widths = merged.map((piece) => metrics.width(piece.text, piece.style));
    const total = widths.reduce((sum, w) => sum + w, 0);
    const free = Math.max(0, width - total);
    let cursor = x + (block.attrs.align === "center" ? free / 2 : block.attrs.align === "right" ? free : 0);
    const segments = merged.map((piece, i) => {
      const segment = { x: cursor, width: widths[i]!, text: piece.text, style: piece.style };
      cursor += widths[i]!;
      return segment;
    });
    const box = lineBox(merged.length > 0 ? merged.map((piece) => piece.style) : [emptyStyle], metrics);
    lines.push({ spaceBefore: 0, ...box, segments });
    pieces = [];
    lineWidth = 0;
    pending = [];
    pendingWidth = 0;
  };
  const add = (piece: Piece, pieceWidth: number) => {
    pieces.push(piece);
    lineWidth += pieceWidth;
  };
  const takePending = () => {
    for (const space of pending) add(space, metrics.width(space.text, space.style));
    pending = [];
    pendingWidth = 0;
  };

  for (const item of itemsOf(block.content, heading)) {
    if (item.kind === "break") {
      emptyStyle = item.style;
      flush();
      wrapped = false;
      continue;
    }
    if (item.kind === "space") {
      if (pieces.length === 0 && wrapped) continue;
      let space = item.piece;
      let spaceWidth = metrics.width(space.text, space.style);
      if (pieces.length === 0 && pendingWidth + spaceWidth > width) {
        // An indent wider than the line stops at the line's edge — the
        // spaces beyond it would be drawn (underlined, struck through)
        // outside the text's box and off the page.
        const room = Math.max(0, width - pendingWidth);
        let count = Math.min(space.text.length, Math.floor(room / (spaceWidth / space.text.length)));
        while (count > 0 && metrics.width(" ".repeat(count), space.style) > room) count--;
        if (count === 0) continue;
        space = { text: " ".repeat(count), style: space.style };
        spaceWidth = metrics.width(space.text, space.style);
      }
      pending.push(space);
      pendingWidth += spaceWidth;
      continue;
    }
    const partWidths = item.parts.map((part) => metrics.width(part.text, part.style));
    const wordWidth = partWidths.reduce((sum, w) => sum + w, 0);
    emptyStyle = item.parts[item.parts.length - 1]!.style;
    if (pieces.length > 0 && lineWidth + pendingWidth + wordWidth > width) {
      flush();
      wrapped = true;
    }
    takePending();
    if (lineWidth + wordWidth <= width) {
      item.parts.forEach((part, i) => add(part, partWidths[i]!));
      continue;
    }
    // A word wider than the line (an URL, a long number): broken wherever
    // the line is full, at least one character per line.
    for (const part of item.parts) {
      let run = "";
      for (const char of Array.from(part.text)) {
        const next = run + char;
        if (lineWidth + metrics.width(next, part.style) > width && (run !== "" || pieces.length > 0)) {
          if (run !== "") add({ text: run, style: part.style }, metrics.width(run, part.style));
          flush();
          wrapped = true;
          run = char;
        } else {
          run = next;
        }
      }
      if (run !== "") add({ text: run, style: part.style }, metrics.width(run, part.style));
    }
  }
  // Trailing spaces are never drawn; an empty paragraph is one empty line.
  flush();
  return lines;
}

function withGap(lines: RichTextLine[], gap: number): RichTextLine[] {
  if (lines[0]) lines[0].spaceBefore = gap;
  return lines;
}

function layoutList(list: OrderTextList, x: number, width: number, gap: number, metrics: RichTextMetrics): RichTextLine[] {
  const markers = list.content.map((_, index) => (list.type === "bulletList" ? "•" : `${list.attrs.start + index}.`));
  const markerWidths = markers.map((marker) => metrics.width(marker, BASE_STYLE));
  const indent = Math.max(RICH_TEXT_LIST_INDENT, Math.max(...markerWidths) + RICH_TEXT_MARKER_GAP);
  const textX = x + indent;
  const textWidth = Math.max(MIN_TEXT_WIDTH, width - indent);
  const lines: RichTextLine[] = [];
  list.content.forEach((item, index) => {
    let first = true;
    for (const child of item.content) {
      const childGap = lines.length === 0 ? gap : first ? RICH_TEXT_ITEM_GAP : RICH_TEXT_BLOCK_GAP;
      if (child.type !== "paragraph") {
        lines.push(...layoutList(child, textX, textWidth, childGap, metrics));
        first = false;
        continue;
      }
      const paragraph = withGap(layoutParagraph(child as OrderTextParagraph, false, textX, textWidth, metrics), childGap);
      if (first) {
        // The marker ends just left of the item's text, on its first line —
        // which is at least as tall as the marker.
        const line = paragraph[0]!;
        line.segments.unshift({
          x: textX - RICH_TEXT_MARKER_GAP - markerWidths[index]!,
          width: markerWidths[index]!,
          text: markers[index]!,
          style: BASE_STYLE,
        });
        Object.assign(line, lineBox(line.segments.map((segment) => segment.style), metrics));
      }
      lines.push(...paragraph);
      first = false;
    }
  });
  return lines;
}

function layoutBlock(block: OrderTextBlock, width: number, gap: number, metrics: RichTextMetrics): RichTextLine[] {
  if (block.type === "paragraph") return withGap(layoutParagraph(block, false, 0, width, metrics), gap);
  if (block.type === "heading") return withGap(layoutParagraph(block, true, 0, width, metrics), gap);
  return layoutList(block, 0, width, gap, metrics);
}

export function layoutRichText(doc: OrderTextDocument, width: number, metrics: RichTextMetrics): RichTextLine[] {
  const lines: RichTextLine[] = [];
  for (const block of doc.content) {
    const gap = lines.length === 0 ? 0 : block.type === "heading" ? RICH_TEXT_HEADING_GAP : RICH_TEXT_BLOCK_GAP;
    lines.push(...layoutBlock(block, width, gap, metrics));
  }
  return lines;
}

// The exact height the lines take when drawn in one piece.
export function richTextHeight(lines: readonly RichTextLine[]): number {
  return lines.reduce((sum, line) => sum + line.spaceBefore + line.height, 0);
}

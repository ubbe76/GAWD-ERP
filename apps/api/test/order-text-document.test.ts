import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createSalesOrderTextSchema,
  ORDER_TEXT_COLORS,
  ORDER_TEXT_CONTENT_MAX_BYTES,
  ORDER_TEXT_MAX_LENGTH,
  orderTextChangesOrderDocument,
  orderTextDocumentFromPlainText,
  orderTextDocumentSchema,
  orderTextDocumentsEqual,
  orderTextPlainText,
  sanitizeOrderTextNodeText,
  updatePurchaseOrderTextSchema,
  updateSalesOrderTextSchema,
  type OrderTextDocument,
  type OrderTextInline,
  type OrderTextList,
  type OrderTextMark,
} from "@navet/shared";
import {
  layoutRichText,
  RICH_TEXT_BLOCK_GAP,
  RICH_TEXT_HEADING_GAP,
  RICH_TEXT_LEADING,
  RICH_TEXT_LIST_INDENT,
  RICH_TEXT_MARKER_GAP,
  richTextHeight,
  type RichTextMetrics,
} from "../src/modules/mail/service/rich-text-layout.js";
import { orderTextPreview, prefixOrderTextDocument } from "../src/modules/system/service/order-texts.js";
import { pdfPagesText, pdfText, pdfTextRuns } from "./helpers/pdf.js";
import { testDocumentPdfService } from "./helpers/services.js";

// Ordertexter (0254): the formatted document — the one rule
// (orderTextDocumentSchema), its plain text, the revision rule — the pure
// line layout behind the PDFs (rich-text-layout.ts, measured here with a
// fixed-width stand-in) and the renderer drawing a formatted text so that it
// can be read back out of the PDF, on one page and across a page break.

const text = (value: string, marks?: OrderTextMark[]): OrderTextInline => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
const p = (content: OrderTextInline[] | string, align: "left" | "center" | "right" = "left") => ({
  type: "paragraph" as const,
  attrs: { align },
  content: typeof content === "string" ? [text(content)] : content,
});
const h = (value: string, align: "left" | "center" | "right" = "left") => ({
  type: "heading" as const,
  attrs: { align },
  content: [text(value)],
});
const doc = (...content: OrderTextDocument["content"]): OrderTextDocument => ({ type: "doc", content });
const bullets = (...items: (string | OrderTextList)[][]): OrderTextList => ({
  type: "bulletList",
  content: items.map((item) => ({ type: "listItem", content: item.map((child) => (typeof child === "string" ? p(child) : child)) })),
});
const numbered = (start: number, ...items: string[]): OrderTextList => ({
  type: "orderedList",
  attrs: { start },
  content: items.map((item) => ({ type: "listItem", content: [p(item)] })),
});
const style = (attrs: { color?: string; font?: string; size?: string }) => ({ type: "textStyle", attrs }) as OrderTextMark;

const valid = (value: unknown) => orderTextDocumentSchema.safeParse(value).success;

describe("orderTextDocumentSchema", () => {
  it("takes every node, mark and key of the format", () => {
    const full = doc(
      h("Leveransvillkor", "center"),
      p([
        text("Fet", [{ type: "bold" }]),
        text(" kursiv", [{ type: "italic" }, { type: "underline" }, { type: "strike" }]),
        { type: "hardBreak" },
        text("färg", [style({ color: "red", font: "serif", size: "large" })]),
        text(" allt", [{ type: "bold" }, { type: "italic" }, style({ font: "mono", size: "small", color: "brown" })]),
      ], "right"),
      bullets(["Första", bullets(["Andra nivån", numbered(3, "Tredje nivån")])], ["Sista"]),
      numbered(1, "Ett", "Två"),
      p([])
    );
    const parsed = orderTextDocumentSchema.parse(full);
    expect(parsed).toEqual(full);
  });

  it("refuses an unknown node, mark, attribute, colour, typeface or size", () => {
    expect(valid(doc(p("ok")))).toBe(true);
    expect(valid({ type: "doc", content: [{ type: "table", content: [] }] })).toBe(false);
    expect(valid({ type: "doc", content: [{ type: "paragraph", attrs: { align: "left" }, content: [{ type: "image", src: "x" }] }] })).toBe(false);
    expect(valid(doc(p([text("x", [{ type: "code" } as never])])))).toBe(false);
    expect(valid(doc(p([text("x", [style({ color: "#ff0000" })])])))).toBe(false);
    expect(valid(doc(p([text("x", [style({ color: "pink" })])])))).toBe(false);
    expect(valid(doc(p([text("x", [style({ font: "comic" })])])))).toBe(false);
    expect(valid(doc(p([text("x", [style({ size: "huge" })])])))).toBe(false);
    // Never CSS, never an extra key — strict at every level.
    expect(valid(doc(p([text("x", [{ type: "textStyle", attrs: { color: "red", style: "color:red" } } as never])])))).toBe(false);
    expect(valid({ ...doc(p("x")), meta: 1 })).toBe(false);
    expect(valid({ type: "doc", content: [{ ...p("x"), attrs: { align: "justify" } }] })).toBe(false);
    expect(valid({ type: "doc", content: [{ type: "paragraph", content: [text("x")] }] })).toBe(false);
    expect(valid(doc(p([text("x", [{ type: "bold" }, { type: "bold" }])])))).toBe(false);
    // A text node is never empty and holds no control characters.
    expect(valid(doc(p([text("")])))).toBe(false);
    expect(valid(doc(p([text("rad ett\nrad två")])))).toBe(false);
    expect(valid(doc(p([text("tabb\there")])))).toBe(false);
    expect(sanitizeOrderTextNodeText("tabb\there\r\nrad\u0007")).toBe("tabb here rad");
    // Nor half a surrogate pair (Postgres refuses it in jsonb); a whole
    // pair is a character like any other.
    expect(valid(doc(p([text("abc\ud83d")])))).toBe(false);
    expect(valid(doc(p([text("\ude00abc")])))).toBe(false);
    expect(valid(doc(p([text("abc\ud83d\ude00")])))).toBe(true);
    expect(sanitizeOrderTextNodeText("abc\ud83d")).toBe("abc");
    expect(sanitizeOrderTextNodeText("\ude00a\ud83d\ude00b\ud83d")).toBe("a\ud83d\ude00b");
    // A list item starts with a paragraph; a list is never empty.
    expect(valid(doc({ type: "bulletList", content: [] }))).toBe(false);
    expect(valid(doc({ type: "bulletList", content: [{ type: "listItem", content: [bullets(["x"])] }] } as never))).toBe(false);
    expect(valid(doc({ type: "orderedList", attrs: { start: 0 }, content: [{ type: "listItem", content: [p("x")] }] }))).toBe(false);
    // A heading is a block of the document, not of a list item.
    expect(valid(doc({ type: "bulletList", content: [{ type: "listItem", content: [p("x"), h("y")] }] } as never))).toBe(false);
  });

  it("nests lists three levels and no deeper", () => {
    const three = bullets(["1", bullets(["2", bullets(["3"])])]);
    const four = bullets(["1", bullets(["2", bullets(["3", bullets(["4"])])])]);
    expect(valid(doc(three))).toBe(true);
    expect(valid(doc(four))).toBe(false);
  });

  it("refuses an empty document, a too long text and a too large document", () => {
    expect(valid({ type: "doc", content: [] })).toBe(false);
    expect(valid(doc(p([])))).toBe(false);
    expect(valid(doc(p("   "), p([{ type: "hardBreak" }])))).toBe(false);
    expect(valid(doc(p("x".repeat(ORDER_TEXT_MAX_LENGTH))))).toBe(true);
    expect(valid(doc(p("x".repeat(ORDER_TEXT_MAX_LENGTH)), p("y")))).toBe(false);
    // Under the text limit but over the JSON limit: a mark on every letter.
    const heavy = doc(
      p(Array.from({ length: 400 }, (_, i) => text("a", [{ type: "bold" }, { type: "italic" }, style({ color: i % 2 ? "red" : "blue", font: "serif", size: "large" })])))
    );
    expect(orderTextPlainText(heavy).length).toBeLessThan(ORDER_TEXT_MAX_LENGTH);
    expect(JSON.stringify(heavy).length).toBeGreaterThan(ORDER_TEXT_CONTENT_MAX_BYTES);
    expect(valid(heavy)).toBe(false);
  });

  it("the bodies: rowId exactly when the placement is row, at least one field on a PATCH", () => {
    const content = doc(p("Hej"));
    const rowId = "11111111-1111-4111-8111-111111111111";
    expect(createSalesOrderTextSchema.safeParse({ content, placement: "before_rows" }).success).toBe(true);
    expect(createSalesOrderTextSchema.safeParse({ content, placement: "row", rowId }).success).toBe(true);
    expect(createSalesOrderTextSchema.safeParse({ content, placement: "row" }).success).toBe(false);
    expect(createSalesOrderTextSchema.safeParse({ content, placement: "after_rows", rowId }).success).toBe(false);
    expect(createSalesOrderTextSchema.safeParse({ content, placement: "after_rows", text: "Hej" }).success).toBe(false);
    expect(createSalesOrderTextSchema.safeParse({ placement: "after_rows" }).success).toBe(false);
    expect(updateSalesOrderTextSchema.safeParse({ onInvoice: true }).success).toBe(true);
    expect(updateSalesOrderTextSchema.safeParse({ rowId }).success).toBe(false);
    expect(updateSalesOrderTextSchema.safeParse({ placement: "row", rowId }).success).toBe(true);
    expect(updateSalesOrderTextSchema.safeParse({}).success).toBe(false);
    expect(updateSalesOrderTextSchema.safeParse({ bumpRevision: false }).success).toBe(false);
    // The purchase side has one document.
    expect(updatePurchaseOrderTextSchema.safeParse({ onOrderDocument: false }).success).toBe(true);
    expect(updatePurchaseOrderTextSchema.safeParse({ onInvoice: true }).success).toBe(false);
  });
});

describe("orderTextPlainText", () => {
  it("puts blocks on their own lines and writes list items with their markers", () => {
    const value = doc(
      h("Villkor"),
      p([text("Rad ett", [{ type: "bold" }]), { type: "hardBreak" }, text("rad två")]),
      bullets(["Punkt", bullets(["Under"])], ["Nästa"]),
      numbered(3, "Tre", "Fyra")
    );
    expect(orderTextPlainText(value)).toBe(["Villkor", "Rad ett", "rad två", "• Punkt", "  • Under", "• Nästa", "3. Tre", "4. Fyra"].join("\n"));
    expect(orderTextPlainText(doc(p("  inramad  "), p([])))).toBe("inramad");
    expect(orderTextPlainText(orderTextDocumentFromPlainText("En\n\nTvå"))).toBe("En\n\nTvå");
  });

  it("the händelselogg's excerpt is one line of at most 80 characters", () => {
    expect(orderTextPreview("Kort\ntext")).toBe("Kort text");
    expect(orderTextPreview("x".repeat(200))).toBe(`${"x".repeat(80)}…`);
  });

  it("a samlingsfaktura's prefix goes in front of the first line, or on its own before a list", () => {
    expect(orderTextPlainText(prefixOrderTextDocument(doc(p("Hälsning"), p("Mer")), "KO-1001"))).toBe("KO-1001: Hälsning\nMer");
    expect(orderTextPlainText(prefixOrderTextDocument(doc(bullets(["Punkt"])), "KO-1001"))).toBe("KO-1001:\n• Punkt");
  });
});

describe("orderTextChangesOrderDocument (the revision rule)", () => {
  const state = (over: Partial<Parameters<typeof orderTextChangesOrderDocument>[0] & object> = {}) => ({
    placement: "before_rows" as const,
    rowId: null,
    content: doc(p("Hej")),
    onOrderDocument: true,
    ...over,
  });
  it("only a change of what the order's own document prints counts", () => {
    expect(orderTextChangesOrderDocument(null, state())).toBe(true);
    expect(orderTextChangesOrderDocument(state(), null)).toBe(true);
    expect(orderTextChangesOrderDocument(null, state({ onOrderDocument: false }))).toBe(false);
    expect(orderTextChangesOrderDocument(state({ onOrderDocument: false }), null)).toBe(false);
    expect(orderTextChangesOrderDocument(state(), state())).toBe(false);
    expect(orderTextChangesOrderDocument(state(), state({ onOrderDocument: false }))).toBe(true);
    expect(orderTextChangesOrderDocument(state({ onOrderDocument: false }), state())).toBe(true);
    expect(orderTextChangesOrderDocument(state(), state({ placement: "after_rows" }))).toBe(true);
    expect(orderTextChangesOrderDocument(state(), state({ content: doc(p([text("Hej", [{ type: "bold" }])])) }))).toBe(true);
    expect(
      orderTextChangesOrderDocument(state({ onOrderDocument: false }), state({ onOrderDocument: false, content: doc(p("Annat")) }))
    ).toBe(false);
  });
  it("compares documents whatever the key order (jsonb reorders them)", () => {
    const a = doc(p([text("x", [style({ color: "red", size: "large" })])]));
    const b = JSON.parse('{"content":[{"content":[{"marks":[{"attrs":{"size":"large","color":"red"},"type":"textStyle"}],"text":"x","type":"text"}],"attrs":{"align":"left"},"type":"paragraph"}],"type":"doc"}');
    expect(orderTextDocumentsEqual(a, b)).toBe(true);
    expect(orderTextDocumentsEqual(a, doc(p("x")))).toBe(false);
  });
});

// A stand-in measurer: every character is half its size wide (bold 0.6),
// ascent 0.7 and descent 0.2 of the size — so the expected numbers below can
// be worked out by hand.
const fixed: RichTextMetrics = {
  width: (value, s) => Array.from(value).length * s.size * (s.bold ? 0.6 : 0.5),
  ascent: (s) => s.size * 0.7,
  descent: (s) => s.size * 0.2,
};
const lineText = (line: { segments: { text: string }[] }) => line.segments.map((segment) => segment.text).join("");

describe("layoutRichText", () => {
  it("wraps at spaces, drops the space at the break and gives each line its exact height", () => {
    // 9 pt: 4.5 pt per character, so 45 pt holds ten characters.
    const lines = layoutRichText(doc(p("aaaa bbbb cccc dd")), 45, fixed);
    expect(lines.map(lineText)).toEqual(["aaaa bbbb", "cccc dd"]);
    const height = 9 * 0.9 * RICH_TEXT_LEADING;
    expect(lines.map((line) => line.height)).toEqual([height, height]);
    expect(lines[0]!.baseline).toBeCloseTo((height - 8.1) / 2 + 6.3, 6);
    expect(richTextHeight(lines)).toBeCloseTo(2 * height, 6);
    expect(lines[0]!.segments[0]).toMatchObject({ x: 0, width: 40.5 });
  });

  it("breaks a line with mixed sizes and typefaces by their own widths, on one baseline", () => {
    // "stor" 11 pt bold (6.6/char = 26.4) + " " 9 pt (4.5) + "liten" 8 pt
    // (4/char = 20) = 50.9: fits 51, not 50.
    const mixed = doc(
      p([text("stor", [{ type: "bold" }, style({ size: "large", color: "red" })]), text(" "), text("liten", [style({ size: "small", font: "mono" })])])
    );
    const fits = layoutRichText(mixed, 51, fixed);
    expect(fits).toHaveLength(1);
    expect(fits[0]!.segments.map((s) => [s.text, s.style.size, s.style.family, s.style.bold, s.style.color, s.x])).toEqual([
      ["stor", 11, "sans", true, ORDER_TEXT_COLORS.red, 0],
      [" ", 9, "sans", false, ORDER_TEXT_COLORS.black, 26.4],
      ["liten", 8, "mono", false, ORDER_TEXT_COLORS.black, 30.9],
    ]);
    // The line is as tall as its largest style needs.
    expect(fits[0]!.height).toBeCloseTo(11 * 0.9 * RICH_TEXT_LEADING, 6);
    const wrapped = layoutRichText(mixed, 50, fixed);
    expect(wrapped.map(lineText)).toEqual(["stor", "liten"]);
    expect(wrapped[1]!.height).toBeCloseTo(8 * 0.9 * RICH_TEXT_LEADING, 6);
  });

  it("keeps a word that changes style together, and breaks one that is wider than the line", () => {
    const joined = doc(p([text("aaaa for"), text("mat", [{ type: "italic" }]), text(" b")]));
    expect(layoutRichText(joined, 45, fixed).map(lineText)).toEqual(["aaaa", "format b"]);
    expect(layoutRichText(doc(p("abcdefghijklmnopqrstuvwxy")), 45, fixed).map(lineText)).toEqual(["abcdefghij", "klmnopqrst", "uvwxy"]);
  });

  it("honours a line break, an empty paragraph and the writer's leading spaces", () => {
    const lines = layoutRichText(doc(p([text("  ett"), { type: "hardBreak" }, text("två")]), p([]), p("tre")), 200, fixed);
    expect(lines.map(lineText)).toEqual(["  ett", "två", "", "tre"]);
    expect(lines.map((line) => line.spaceBefore)).toEqual([0, 0, RICH_TEXT_BLOCK_GAP, RICH_TEXT_BLOCK_GAP]);
    expect(lines[2]!.height).toBeCloseTo(9 * 0.9 * RICH_TEXT_LEADING, 6);
  });

  it("an indent wider than the line stops at the line's edge", () => {
    // 45 pt holds ten 9 pt characters; the underlined indent is thirty.
    const wide = doc(p([text(" ".repeat(30), [{ type: "underline" }, { type: "strike" }]), text("ord")]));
    const lines = layoutRichText(wide, 45, fixed);
    expect(lines.map(lineText)).toEqual([" ".repeat(10), "ord"]);
    for (const line of lines) for (const segment of line.segments) expect(segment.x + segment.width).toBeLessThanOrEqual(45);
    // Several runs of spaces share the line; what is over is dropped.
    const runs = doc(p([text("      ", [{ type: "underline" }]), text("      ", [{ type: "bold" }, { type: "underline" }]), text("x")]));
    const [first] = layoutRichText(runs, 45, fixed);
    // Six plain (27 pt) + three bold (16.2 pt) = 43.2; a fourth bold is over.
    expect(first!.segments.map((s) => s.text.length)).toEqual([6, 3]);
    expect(first!.segments[1]!.x + first!.segments[1]!.width).toBeLessThanOrEqual(45);
    // After a line break too, and an indent that fits is left alone.
    const broken = layoutRichText(doc(p([text("a"), { type: "hardBreak" }, text(" ".repeat(40)), text("b")])), 45, fixed);
    expect(broken.map(lineText)).toEqual(["a", " ".repeat(10), "b"]);
    expect(layoutRichText(doc(p("    ett")), 45, fixed).map(lineText)).toEqual(["    ett"]);
  });

  it("aligns each line left, centred or right", () => {
    // "abcd" = 18 pt in a 100 pt box.
    const x = (align: "left" | "center" | "right") => layoutRichText(doc(p("abcd", align)), 100, fixed)[0]!.segments[0]!.x;
    expect([x("left"), x("center"), x("right")]).toEqual([0, 41, 82]);
    const heading = layoutRichText(doc(p("x"), h("Rubrik", "right")), 100, fixed);
    // 13 pt bold whatever the marks: 6 × 7.8 = 46.8.
    expect(heading[1]).toMatchObject({ spaceBefore: RICH_TEXT_HEADING_GAP });
    expect(heading[1]!.segments[0]).toMatchObject({ x: 100 - 46.8, style: { size: 13, bold: true } });
  });

  it("indents lists per level, hangs wrapped lines under the text and numbers from the start", () => {
    const lines = layoutRichText(doc(bullets(["aaaa bbbb cccc", bullets(["dd"])], ["ee"]), numbered(9, "nio", "tio")), 59, fixed);
    expect(lines.map(lineText)).toEqual(["•aaaa bbbb", "cccc", "•dd", "•ee", "9.nio", "10.tio"]);
    const indent = RICH_TEXT_LIST_INDENT;
    // The bullet ends a gap left of the text; the text starts at the indent.
    expect(lines[0]!.segments.map((s) => s.x)).toEqual([indent - RICH_TEXT_MARKER_GAP - 4.5, indent]);
    expect(lines[1]!.segments[0]!.x).toBe(indent);
    expect(lines[2]!.segments.map((s) => s.x)).toEqual([2 * indent - RICH_TEXT_MARKER_GAP - 4.5, 2 * indent]);
    // "10." is 13.5 wide: the numbered list's indent grows to hold it.
    const numberedIndent = 13.5 + RICH_TEXT_MARKER_GAP;
    expect(lines[4]!.segments.map((s) => s.x)).toEqual([numberedIndent - RICH_TEXT_MARKER_GAP - 9, numberedIndent]);
    expect(lines[5]!.segments.map((s) => s.x)).toEqual([0, numberedIndent]);
  });
});

describe("the PDF", () => {
  const base = {
    language: "sv" as const,
    title: "Orderbekräftelse",
    documentNumber: "KO-9001",
    date: new Date("2031-03-14T10:00:00Z"),
    partnerLabel: "Kund",
    partner: { name: "Exempelkunden AB", address: "Storgatan 1", postalCode: "111 22", city: "Stockholm", country: "SE" },
    currency: "SEK",
    showTotal: true,
  };
  const row = { articleNumber: "A-1", articleName: "Diskbänk", quantity: "2", unit: "st", unitPrice: "100" };

  it("prints a formatted text so it can be read back, in every typeface and style", async () => {
    const formatted = doc(
      h("Viktigt om leveransen", "center"),
      p([
        text("Fet", [{ type: "bold" }]),
        text(" och "),
        text("kursiv serif", [{ type: "italic" }, style({ font: "serif", color: "blue" })]),
        text(" samt "),
        text("fet kursiv mono", [{ type: "bold" }, { type: "italic" }, { type: "underline" }, { type: "strike" }, style({ font: "mono", size: "large" })]),
      ]),
      bullets(["Lossas vid port 3"], ["Ring före ankomst"]),
      numbered(1, "Första steget", "Åäö ŁÓDŹ ≤ 5 mm")
    );
    const pdf = await testDocumentPdfService.render({
      ...base,
      rows: [{ ...row, texts: [doc(p("Radens egen text"))] }],
      textsBefore: [formatted],
      textsAfter: [doc(p("Tack för ordern", "right"))],
    });
    if (process.env.PDF_DUMP_DIR) writeFileSync(`${process.env.PDF_DUMP_DIR}/ordertext.pdf`, pdf);
    const printed = pdfText(pdf);
    for (const piece of ["Viktigt om leveransen", "Fet", " och ", "kursiv serif", "fet kursiv mono", "•", "Lossas vid port 3", "Ring före ankomst", "1.", "2.", "Åäö ŁÓDŹ ≤ 5 mm"]) {
      expect(printed, piece).toContain(piece);
    }
    // Before the rows, under its row, after the totals — in that order.
    const at = (piece: string) => printed.indexOf(piece);
    expect(at("Viktigt om leveransen")).toBeGreaterThan(-1);
    expect(at("Viktigt om leveransen")).toBeLessThan(at("Diskbänk"));
    expect(at("Diskbänk")).toBeLessThan(at("Radens egen text"));
    // (The last "Summa" is the totals' — the first is the column heading.)
    expect(at("Radens egen text")).toBeLessThan(printed.lastIndexOf("Summa"));
    expect(printed.lastIndexOf("Summa")).toBeLessThan(at("Tack för ordern"));
    // The chosen faces are embedded — and only those.
    const raw = pdf.toString("latin1");
    for (const face of ["LiberationSerif-Italic", "LiberationMono-BoldItalic", "LiberationSans-Bold"]) expect(raw, face).toContain(face);
    expect(raw).not.toContain("LiberationSerif-Bold");
  });

  it("a document without texts embeds none of the extra typefaces", async () => {
    const pdf = await testDocumentPdfService.render({ ...base, rows: [row] });
    const raw = pdf.toString("latin1");
    expect(raw).not.toContain("LiberationSerif");
    expect(raw).not.toContain("LiberationMono");
    expect(raw).not.toContain("BoldItalic");
  });

  it("a long text continues on the next page, above the footer, and the rows follow it", async () => {
    const long = doc(...Array.from({ length: 120 }, (_, i) => p(`Rad nummer ${i + 1} i en lång text`)));
    const pdf = await testDocumentPdfService.render({
      ...base,
      rows: [{ ...row, texts: [long] }, { ...row, articleNumber: "A-2", articleName: "Blandare" }],
      textsAfter: [doc(p("Sist av allt"))],
    });
    const pages = pdfPagesText(pdf);
    expect(pages.length).toBeGreaterThanOrEqual(2);
    expect(pages[0]).toContain("Rad nummer 1 i en lång text");
    expect(pages[0]).not.toContain("Rad nummer 120 i");
    const all = pages.join("");
    for (let i = 1; i <= 120; i++) expect(all, String(i)).toContain(`Rad nummer ${i} i en lång text`);
    // The table header is repeated on the page the text continues on, and
    // the next row and the totals come after the text.
    expect(pages[1]).toContain("Benämning");
    expect(all.indexOf("Rad nummer 120 i")).toBeLessThan(all.indexOf("Blandare"));
    expect(all.indexOf("Blandare")).toBeLessThan(all.indexOf("Sist av allt"));
    // No line of the text is drawn in the footer's zone (below y = 780 from
    // the top, i.e. under 61.89 from the bottom).
    for (const run of pdfTextRuns(pdf).filter((r) => r.text.startsWith("Rad nummer"))) expect(run.y).toBeGreaterThan(61.89);
  });

  // Granskning 2026-12-15: a table header drawn below the page's bottom
  // margin made pdfkit add one page per column heading (a 62-line text
  // before three rows gave eight pages). The header now follows the first
  // row, so growing the text a line at a time moves the table to the next
  // page exactly once.
  it("a text before the rows never leaves the table header alone or adds stray pages", async () => {
    const before = (lines: number) => [
      doc(p(Array.from({ length: lines }, (_, i): OrderTextInline[] => [...(i > 0 ? [{ type: "hardBreak" as const }] : []), text(`Rad ${i + 1}`)]).flat())),
    ];
    const rows = ["Diskbänk", "Blandare", "Bottenventil"].map((articleName, i) => ({ ...row, articleNumber: `A-${i + 1}`, articleName }));
    const documents: Record<string, (lines: number) => Promise<Buffer>> = {
      orderbekräftelse: (lines) => testDocumentPdfService.render({ ...base, rows, textsBefore: before(lines) }),
      faktura: (lines) =>
        testDocumentPdfService.render({
          ...base,
          title: "Faktura",
          documentNumber: "9001",
          rows,
          textsBefore: before(lines),
          payment: { ocrNumber: "90010", dueDate: new Date("2031-04-13T10:00:00Z") },
        }),
      följesedel: (lines) =>
        testDocumentPdfService.renderDeliveryNote({
          language: "sv",
          documentNumber: "FS-1",
          orderNumber: "KO-9001",
          deliveredAt: new Date("2031-03-14T10:00:00Z"),
          customerName: "Exempelkunden AB",
          rows: rows.map((r) => ({ articleNumber: r.articleNumber, articleName: r.articleName, quantity: 2, unit: "st", priorDelivered: 0 })),
          textsBefore: before(lines),
        }),
    };
    for (const [name, render] of Object.entries(documents)) {
      let previous = 0;
      let most = 0;
      for (let lines = 30; lines <= 75; lines++) {
        const pages = pdfPagesText(await render(lines));
        const where = `${name}, ${lines} rader`;
        if (previous > 0) {
          expect(pages.length, where).toBeGreaterThanOrEqual(previous);
          expect(pages.length, where).toBeLessThanOrEqual(previous + 1);
        }
        previous = pages.length;
        most = Math.max(most, pages.length);
        // The column headings stand only where a row follows them — first
        // on the page of the first row — and once per page.
        const withHeader = pages.filter((page) => page.includes("Benämning"));
        expect(withHeader.length, where).toBeGreaterThanOrEqual(1);
        expect(withHeader[0], where).toContain("Diskbänk");
        for (const page of withHeader) {
          expect(/Diskbänk|Blandare|Bottenventil/.test(page), where).toBe(true);
          expect(page.split("Benämning"), where).toHaveLength(2);
        }
        // Every page carries a line of the text or a row — none is a
        // leftover with a heading (or nothing) on it.
        for (const page of pages) expect(/Rad \d+|Diskbänk|Blandare|Bottenventil|Summa|OCR/.test(page), where).toBe(true);
        const all = pages.join("");
        expect(all.indexOf(`Rad ${lines}`), where).toBeLessThan(all.indexOf("Diskbänk"));
      }
      // The sweep crossed the page break.
      expect(most, name).toBe(2);
    }
  });

  it("a document without rows still prints its column headings, once", async () => {
    const pdf = await testDocumentPdfService.render({ ...base, rows: [], textsBefore: [doc(p("Bara text"))] });
    const pages = pdfPagesText(pdf);
    expect(pages).toHaveLength(1);
    expect(pages[0]!.split("Benämning")).toHaveLength(2);
  });

  it("the delivery note takes the three kinds of texts too", async () => {
    const pdf = await testDocumentPdfService.renderDeliveryNote({
      language: "sv",
      documentNumber: "FS-1",
      orderNumber: "KO-9001",
      deliveredAt: new Date("2031-03-14T10:00:00Z"),
      customerName: "Exempelkunden AB",
      rows: [{ articleNumber: "A-1", articleName: "Diskbänk", quantity: 2, unit: "st", priorDelivered: 0, texts: [doc(p("Under raden"))] }],
      textsBefore: [doc(p("Före raderna"))],
      textsAfter: [doc(bullets(["Efter raderna"]))],
    });
    const printed = pdfText(pdf);
    expect(printed.indexOf("Före raderna")).toBeLessThan(printed.indexOf("Diskbänk"));
    expect(printed.indexOf("Diskbänk")).toBeLessThan(printed.indexOf("Under raden"));
    expect(printed.indexOf("Under raden")).toBeLessThan(printed.indexOf("Efter raderna"));
  });
});

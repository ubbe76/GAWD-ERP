import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as shared from "@navet/shared";
import {
  ORDER_TEXT_COLORS,
  ORDER_TEXT_COLOR_KEYS,
  orderTextDocumentSchema,
  orderTextPlainText,
  PURCHASE_ORDER_OPEN_STATUSES,
  SALES_ORDER_TEXT_EDITABLE_STATUSES,
} from "@navet/shared";
import {
  alignFromCss,
  documentToEditorJson,
  editorJsonToDocument,
  fontFromFamily,
  nearestPaletteColor,
  normalizeTextStyle,
  orderTextDocumentProblem,
  sizeFromCss,
  textStyleFromCss,
  type EditorNode,
} from "../../web/lib/orderTextEditor.js";
import * as webCatalog from "../../web/lib/orderTextCatalog.js";
import { markDataAttributes } from "../../web/components/orderTexts/orderTextStyle.js";
import {
  PURCHASE_ORDER_TEXT_EDITABLE_STATUSES,
  SALES_ORDER_TEXT_EDITABLE_STATUSES as WEB_SALES_STATUSES,
  orderTextPrintLabel,
  parsePlacementValue,
  placementOptions,
  placementValue,
  rowTextsWarning,
} from "../../web/lib/orderTextLabels.js";

// Ordertexter (0254): the web's copy of the catalog, the translator between
// the editor's JSON and the stored document, and the normalisation of pasted
// content. The server's strict schema is the judge of every document built.
const SHARED = fileURLToPath(new URL("../../../packages/shared/src/order-text-catalog.ts", import.meta.url));
const WEB = fileURLToPath(new URL("../../web/lib/orderTextCatalog.ts", import.meta.url));

describe("order-text-catalog's web copy", () => {
  it("is identical to packages/shared/src/order-text-catalog.ts (cp it after every change)", () => {
    expect(readFileSync(WEB, "utf8")).toBe(readFileSync(SHARED, "utf8"));
  });
  it("has no imports, so the copy stays self-contained", () => {
    expect(readFileSync(SHARED, "utf8")).not.toMatch(/^\s*(import|export\s+[^;]*\sfrom)\s/m);
  });
  it("behaves like the shared one", () => {
    const doc = webCatalog.orderTextDocumentFromPlainText("a\nb");
    expect(webCatalog.orderTextPlainText(doc)).toBe(shared.orderTextPlainText(doc));
  });
});

describe("the status lists the card hides its buttons by", () => {
  it("mirror the shared ones", () => {
    expect([...WEB_SALES_STATUSES]).toEqual([...SALES_ORDER_TEXT_EDITABLE_STATUSES]);
    expect([...PURCHASE_ORDER_TEXT_EDITABLE_STATUSES]).toEqual([...PURCHASE_ORDER_OPEN_STATUSES]);
  });
});

const text = (value: string, marks?: NonNullable<EditorNode["marks"]>): EditorNode => ({ type: "text", text: value, ...(marks ? { marks } : {}) });
const para = (content: EditorNode[], attrs: Record<string, unknown> = {}): EditorNode => ({ type: "paragraph", attrs, content });

function accepted(doc: unknown) {
  const parsed = orderTextDocumentSchema.safeParse(doc);
  expect(parsed.success, JSON.stringify(parsed.success ? null : parsed.error.issues)).toBe(true);
}

describe("editorJsonToDocument", () => {
  it("fills in the obligatory attributes and content of a bare editor document", () => {
    const doc = editorJsonToDocument({
      type: "doc",
      content: [
        { type: "paragraph", content: [text("Hej")] },
        { type: "paragraph" },
        { type: "heading", attrs: { level: 2 }, content: [text("Rubrik")] },
      ],
    });
    expect(doc.content[0]).toEqual({ type: "paragraph", attrs: { align: "left" }, content: [{ type: "text", text: "Hej" }] });
    expect(doc.content[1]).toEqual({ type: "paragraph", attrs: { align: "left" }, content: [] });
    expect(doc.content[2]).toEqual({ type: "heading", attrs: { align: "left" }, content: [{ type: "text", text: "Rubrik" }] });
    accepted(doc);
  });

  it("keeps the marks of the format, once each, in one order, and drops the rest", () => {
    const doc = editorJsonToDocument({
      type: "doc",
      content: [
        para([
          text("x", [
            { type: "italic" },
            { type: "bold" },
            { type: "bold" },
            { type: "link", attrs: { href: "https://example.com" } },
            { type: "textStyle", attrs: { color: "red", font: "serif", size: "large" } },
            { type: "strike" },
            { type: "underline" },
          ]),
        ]),
      ],
    });
    const node = (doc.content[0] as { content: { marks: { type: string }[] }[] }).content[0]!;
    expect(node.marks.map((m) => m.type)).toEqual(["bold", "italic", "underline", "strike", "textStyle"]);
    accepted(doc);
  });

  it("drops a textStyle that says only defaults and null attributes", () => {
    const doc = editorJsonToDocument({
      type: "doc",
      content: [para([text("a", [{ type: "textStyle", attrs: { color: "black", font: "sans", size: "normal" } }]), text("b", [{ type: "textStyle", attrs: { color: null, font: null, size: null } }])])],
    });
    // Both runs are plain, so they are one node.
    expect(doc.content[0]).toEqual({ type: "paragraph", attrs: { align: "left" }, content: [{ type: "text", text: "ab" }] });
  });

  it("merges neighbouring runs with the same marks and keeps hard breaks", () => {
    const doc = editorJsonToDocument({
      type: "doc",
      content: [para([text("a", [{ type: "bold" }]), text("b", [{ type: "bold" }]), { type: "hardBreak" }, text("c")])],
    });
    expect((doc.content[0] as { content: unknown[] }).content).toEqual([
      { type: "text", text: "ab", marks: [{ type: "bold" }] },
      { type: "hardBreak" },
      { type: "text", text: "c" },
    ]);
    accepted(doc);
  });

  it("turns control characters in a text run into spaces and never sends an empty node", () => {
    const doc = editorJsonToDocument({ type: "doc", content: [para([text("a\tb\nc"), text(""), text("\u0007")])] });
    expect((doc.content[0] as { content: { text: string }[] }).content).toEqual([{ type: "text", text: "a b c" }]);
    accepted(doc);
  });

  it("reads alignment from align or textAlign and refuses the rest", () => {
    const doc = editorJsonToDocument({
      type: "doc",
      content: [para([text("a")], { align: "center" }), para([text("b")], { textAlign: "right" }), para([text("c")], { align: "justify" })],
    });
    expect(doc.content.map((b) => (b as { attrs: { align: string } }).attrs.align)).toEqual(["center", "right", "left"]);
  });

  it("builds lists: an item starts with a paragraph, a heading in an item is a paragraph", () => {
    const doc = editorJsonToDocument({
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            { type: "listItem", content: [{ type: "heading", attrs: { level: 2 }, content: [text("Punkt")] }, { type: "orderedList", attrs: { start: 3 }, content: [{ type: "listItem", content: [para([text("under")])] }] }] },
            { type: "listItem" },
          ],
        },
      ],
    });
    accepted(doc);
    expect(orderTextPlainText(doc)).toBe("• Punkt\n  3. under\n•");
  });

  it("lifts a list nested deeper than three levels into the third, and the result passes", () => {
    const item = (content: EditorNode[]): EditorNode => ({ type: "listItem", content });
    const list = (items: EditorNode[]): EditorNode => ({ type: "bulletList", content: items });
    const deep = list([item([para([text("1")]), list([item([para([text("2")]), list([item([para([text("3")]), list([item([para([text("4")]), list([item([para([text("5")])])])])])])])])])])]);
    const doc = editorJsonToDocument({ type: "doc", content: [deep] });
    accepted(doc);
    expect(orderTextPlainText(doc)).toContain("5");
    // An ordered list's start is clamped to the format's range.
    const start = editorJsonToDocument({ type: "doc", content: [{ type: "orderedList", attrs: { start: 0 }, content: [item([para([text("a")])])] }] });
    expect((start.content[0] as { attrs: { start: number } }).attrs.start).toBe(1);
  });

  it("unwraps what the format has no node for (quotes, code, rules, images)", () => {
    const doc = editorJsonToDocument({
      type: "doc",
      content: [
        { type: "blockquote", content: [para([text("citat")])] },
        { type: "codeBlock", content: [text("kod")] },
        { type: "horizontalRule" },
        { type: "image", attrs: { src: "x" } },
      ],
    });
    accepted(doc);
    expect(orderTextPlainText(doc)).toBe("citat\nkod");
  });

  it("makes an empty editor one empty paragraph — which the limits then refuse", () => {
    const doc = editorJsonToDocument({ type: "doc" });
    expect(doc.content).toHaveLength(1);
    expect(orderTextDocumentProblem(doc)).toBe("Skriv en text.");
    expect(editorJsonToDocument(null).content).toHaveLength(1);
  });
});

describe("documentToEditorJson", () => {
  it("round-trips a stored document", () => {
    const stored = orderTextDocumentSchema.parse({
      type: "doc",
      content: [
        { type: "heading", attrs: { align: "center" }, content: [{ type: "text", text: "Villkor" }] },
        {
          type: "paragraph",
          attrs: { align: "right" },
          content: [
            { type: "text", text: "Fet ", marks: [{ type: "bold" }] },
            { type: "text", text: "grön serif", marks: [{ type: "italic" }, { type: "textStyle", attrs: { color: "green", font: "serif", size: "large" } }] },
            { type: "hardBreak" },
            { type: "text", text: "rad två" },
          ],
        },
        { type: "paragraph", attrs: { align: "left" }, content: [] },
        {
          type: "orderedList",
          attrs: { start: 2 },
          content: [{ type: "listItem", content: [{ type: "paragraph", attrs: { align: "left" }, content: [{ type: "text", text: "två" }] }, { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", attrs: { align: "left" }, content: [{ type: "text", text: "under" }] }] }] }] }],
        },
      ],
    });
    expect(editorJsonToDocument(documentToEditorJson(stored))).toEqual(stored);
  });
});

describe("pasted values", () => {
  it("maps a colour to the nearest in the palette", () => {
    for (const key of ORDER_TEXT_COLOR_KEYS) expect(nearestPaletteColor(ORDER_TEXT_COLORS[key])).toBe(key);
    expect(nearestPaletteColor("rgb(200, 30, 30)")).toBe("red");
    expect(nearestPaletteColor("#0000ff")).toBe("blue");
    expect(nearestPaletteColor("#1e90ff")).toBe("blue");
    expect(nearestPaletteColor("#f60")).toBe("orange");
    expect(nearestPaletteColor("rgba(10, 10, 10, 0.9)")).toBe("black");
    expect(nearestPaletteColor("green")).toBe("green");
    expect(nearestPaletteColor("inherit")).toBeNull();
    // White and light grey are the normal text colour (they would not show on
    // paper); RGB distance made them — and pink and light blue — purple.
    expect(nearestPaletteColor("#ffffff")).toBe("black");
    expect(nearestPaletteColor("#f2f2f2")).toBe("black");
    expect(nearestPaletteColor("#cccccc")).toBe("black");
    expect(nearestPaletteColor("#999999")).toBe("gray");
    expect(nearestPaletteColor("#333333")).toBe("gray");
    expect(nearestPaletteColor("#111111")).toBe("black");
    expect(nearestPaletteColor("#ffc0cb")).toBe("red");
    expect(nearestPaletteColor("#add8e6")).toBe("blue");
    expect(nearestPaletteColor("#ffff00")).toBe("orange");
    expect(nearestPaletteColor("#5a3a10")).toBe("brown");
    expect(nearestPaletteColor("magenta")).toBe("purple");
    expect(nearestPaletteColor("hsl(10 50% 50%)")).toBeNull();
  });

  it("maps a font family to sans, serif or fixed width", () => {
    expect(fontFromFamily("Courier New, monospace")).toBe("mono");
    expect(fontFromFamily("Consolas")).toBe("mono");
    expect(fontFromFamily("Georgia, serif")).toBe("serif");
    expect(fontFromFamily('"Times New Roman", Times, serif')).toBe("serif");
    expect(fontFromFamily("Arial, serif")).toBe("sans");
    expect(fontFromFamily("Calibri, sans-serif")).toBe("sans");
    expect(fontFromFamily("Comic Sans MS")).toBe("sans");
    expect(fontFromFamily("Some Unknown")).toBe("sans");
  });

  it("maps a pasted size by what the source means: Word's and a web page's body text is Normal", () => {
    expect(sizeFromCss("8pt")).toBe("small");
    expect(sizeFromCss("8.5pt")).toBe("small");
    expect(sizeFromCss("9pt")).toBe("normal");
    expect(sizeFromCss("12px")).toBe("normal");
    // Word's body text (Calibri 11, Times 12) and a web page's 16 px.
    expect(sizeFromCss("11pt")).toBe("normal");
    expect(sizeFromCss("12pt")).toBe("normal");
    expect(sizeFromCss("16px")).toBe("normal");
    expect(sizeFromCss("13pt")).toBe("normal");
    expect(sizeFromCss("14pt")).toBe("large");
    expect(sizeFromCss("18px")).toBe("large");
    expect(sizeFromCss("24px")).toBe("large");
    expect(sizeFromCss("x-small")).toBe("small");
    expect(sizeFromCss("medium")).toBe("normal");
    expect(sizeFromCss("150%")).toBeNull();
  });

  it("builds text style attributes from CSS and leaves the defaults out", () => {
    expect(textStyleFromCss({ color: "rgb(192, 57, 43)", fontFamily: "Georgia, serif", fontSize: "14pt" })).toEqual({ color: "red", font: "serif", size: "large" });
    // Word's 11 pt body text is the default size, which the format leaves out.
    expect(textStyleFromCss({ color: "rgb(192, 57, 43)", fontFamily: "Georgia, serif", fontSize: "11pt" })).toEqual({ color: "red", font: "serif" });
    expect(textStyleFromCss({ color: "#000", fontFamily: "Arial", fontSize: "9pt" })).toBeNull();
    expect(textStyleFromCss({})).toBeNull();
    expect(normalizeTextStyle({ color: "purple", font: "mono" })).toEqual({ color: "purple", font: "mono" });
    expect(normalizeTextStyle(null)).toBeNull();
  });

  it("reads an alignment, anything else is left", () => {
    expect(alignFromCss("center")).toBe("center");
    expect(alignFromCss("RIGHT")).toBe("right");
    expect(alignFromCss("justify")).toBe("left");
    expect(alignFromCss("")).toBe("left");
    expect(alignFromCss(null)).toBe("left");
  });

  it("an editor document with pasted CSS values comes out valid", () => {
    const doc = editorJsonToDocument({
      type: "doc",
      content: [para([text("Word", [{ type: "textStyle", attrs: { color: "rgb(31, 78, 121)", fontFamily: "Cambria", fontSize: "14pt" } }, { type: "bold" }])])],
    });
    accepted(doc);
    expect((doc.content[0] as { content: { marks: unknown[] }[] }).content[0]!.marks).toEqual([
      { type: "bold" },
      { type: "textStyle", attrs: { color: "blue", font: "serif", size: "large" } },
    ]);
  });
});

describe("splitting long runs and Nav's own copied text", () => {
  it("never splits a surrogate pair when a run is cut at the node limit", () => {
    const doc = editorJsonToDocument({ type: "doc", content: [para([text("x".repeat(1999) + "😀" + "y".repeat(10))])] });
    const nodes = (doc.content[0] as { content: { type: string; text?: string }[] }).content;
    expect(nodes.length).toBeGreaterThan(1);
    for (const node of nodes) if (node.type === "text") expect(webCatalog.ORDER_TEXT_LONE_SURROGATE.test(node.text!)).toBe(false);
    expect(nodes.map((n) => n.text ?? "").join("")).toBe("x".repeat(1999) + "😀" + "y".repeat(10));
  });

  it("puts the exact keys on Nav's own spans, so a copy pasted back keeps Stor", () => {
    expect(markDataAttributes([{ type: "bold" }, { type: "textStyle", attrs: { color: "red", font: "serif", size: "large" } }])).toEqual({
      "data-color": "red",
      "data-font": "serif",
      "data-size": "large",
    });
    // A heading is always 13 pt: its size key is not carried.
    expect(markDataAttributes([{ type: "textStyle", attrs: { size: "small" } }], true)).toEqual({});
    expect(markDataAttributes(undefined)).toEqual({});
    // Read back, the keys win over the CSS bands (Stor is 16,5 px, which the bands call Normal).
    expect(normalizeTextStyle({ color: "red", font: "serif", size: "large" })).toEqual({ color: "red", font: "serif", size: "large" });
    expect(sizeFromCss("16.5px")).toBe("normal");
  });
});

describe("orderTextDocumentProblem", () => {
  it("refuses an empty, too long and too heavy document", () => {
    expect(orderTextDocumentProblem(editorJsonToDocument({ type: "doc", content: [para([text("ok")])] }))).toBeNull();
    expect(orderTextDocumentProblem(editorJsonToDocument({ type: "doc", content: [para([text("x".repeat(2001))])] }))).toMatch(/för lång/);
    const heavy = editorJsonToDocument({
      type: "doc",
      content: Array.from({ length: 400 }, (_, i) => para([text(String(i % 10), [{ type: "bold" }, { type: "textStyle", attrs: { color: "red", font: "mono", size: "large" } }])])),
    });
    expect(orderTextDocumentProblem(heavy)).toMatch(/formatering|lång/);
  });
});

describe("labels on the card and in the dialog", () => {
  it("says where a text is printed", () => {
    expect(orderTextPrintLabel({ onOrderDocument: true }, "sales", "order")).toBe("Orderbekräftelse");
    expect(orderTextPrintLabel({ onOrderDocument: true }, "sales", "quote")).toBe("Offert");
    expect(orderTextPrintLabel({ onOrderDocument: true, onDeliveryNote: false, onInvoice: true }, "sales", "order")).toBe("Orderbekräftelse · Faktura");
    expect(orderTextPrintLabel({ onOrderDocument: false, onDeliveryNote: true, onInvoice: true }, "sales", "order")).toBe("Följesedel · Faktura");
    expect(orderTextPrintLabel({ onOrderDocument: false, onDeliveryNote: false, onInvoice: false }, "sales", "order")).toBe("Intern");
    expect(orderTextPrintLabel({ onOrderDocument: true }, "purchase", "order")).toBe("Inköpsorder");
    expect(orderTextPrintLabel({ onOrderDocument: false }, "purchase", "order")).toBe("Intern");
  });

  it("round-trips the placement choice and numbers the rows", () => {
    expect(parsePlacementValue("before_rows")).toEqual({ placement: "before_rows", rowId: null });
    expect(parsePlacementValue("after_rows")).toEqual({ placement: "after_rows", rowId: null });
    expect(parsePlacementValue("row:abc")).toEqual({ placement: "row", rowId: "abc" });
    expect(placementValue("row", "abc")).toBe("row:abc");
    expect(placementValue("before_rows", null)).toBe("before_rows");
    expect(placementOptions([{ id: "r1", articleNumber: "A-1", articleName: "Skiva" }, { id: "r2", articleNumber: "A-2", articleName: "" }]).map((o) => o.label)).toEqual([
      "Före raderna",
      "Efter raderna",
      "Under rad 1: A-1 Skiva",
      "Under rad 2: A-2",
    ]);
  });

  it("warns that a row's texts go with it", () => {
    expect(rowTextsWarning(0)).toBe("");
    expect(rowTextsWarning(1)).toBe("Raden har 1 text som också tas bort.");
    expect(rowTextsWarning(3)).toBe("Raden har 3 texter som också tas bort.");
  });
});

describe("the text components", () => {
  const dir = fileURLToPath(new URL("../../web/components/orderTexts/", import.meta.url));
  const files = ["OrderTextView.tsx", "OrderTextEditor.tsx", "OrderTextDialog.tsx", "OrderTexts.tsx", "orderTextStyle.ts", "orderTextExtensions.ts"];
  it("never render HTML strings and hold no raw colours", () => {
    for (const file of files) {
      const source = readFileSync(dir + file, "utf8");
      expect(source, file).not.toMatch(/dangerouslySetInnerHTML/);
      expect(source, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
    expect(readFileSync(dir + "OrderTexts.module.css", "utf8")).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|var\(--[a-z-]+,/);
  });
  it("paint the paper with the paper tokens only", () => {
    const css = readFileSync(dir + "OrderTexts.module.css", "utf8");
    const paper = /\.paper \{[^}]*\}/.exec(css)![0];
    expect(paper).toContain("var(--paper-bg)");
    expect(paper).toContain("var(--paper-text)");
    expect(paper).toContain("var(--paper-edge)");
  });
});

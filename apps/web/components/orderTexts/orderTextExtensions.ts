// Ordertexter (0254): the editor's schema — exactly what the stored format
// can hold and nothing else (no links, quotes, code, rules, images), with
// the format's own attribute names so editor JSON and stored JSON are the
// same shape (lib/orderTextEditor.ts cleans up the rest). What is pasted is
// normalised on the way in: a colour becomes the nearest palette key, a
// typeface its family, a size the nearest print size.
import { Extension, Mark, type Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { ListItem } from "@tiptap/extension-list";
import Heading from "@tiptap/extension-heading";
import { ORDER_TEXT_MAX_LIST_DEPTH, type OrderTextColor, type OrderTextFont, type OrderTextSize } from "../../lib/orderTextCatalog";
import { alignFromCss, normalizeTextStyle, textStyleFromCss } from "../../lib/orderTextEditor";
import { ORDER_TEXT_COLOR_VARS, ORDER_TEXT_FONT_STACKS, orderTextSizePx } from "./orderTextStyle";

// The colour, typeface and size of a run — one mark, three optional keys.
const OrderTextStyleMark = Mark.create({
  name: "textStyle",
  addAttributes() {
    return {
      color: { default: null },
      font: { default: null },
      size: { default: null },
    };
  },
  parseHTML() {
    return [
      {
        tag: "span",
        getAttrs: (element) => {
          const el = element as HTMLElement;
          // Copied out of Nav: the exact keys (markDataAttributes), never the
          // CSS read back through the paste bands.
          if (el.hasAttribute("data-color") || el.hasAttribute("data-font") || el.hasAttribute("data-size")) {
            return normalizeTextStyle({ color: el.dataset.color, font: el.dataset.font, size: el.dataset.size }) ?? false;
          }
          const style = el.style;
          const attrs = textStyleFromCss({ color: style.color, fontFamily: style.fontFamily, fontSize: style.fontSize });
          return attrs ?? false;
        },
      },
      {
        tag: "font",
        getAttrs: (element) => {
          const el = element as HTMLElement;
          const attrs = textStyleFromCss({
            color: el.getAttribute("color") ?? el.style.color,
            fontFamily: el.getAttribute("face") ?? el.style.fontFamily,
            fontSize: el.style.fontSize,
          });
          return attrs ?? false;
        },
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    const attrs = normalizeTextStyle(HTMLAttributes) ?? {};
    const css: string[] = [];
    const data: Record<string, string> = {};
    if (attrs.color) {
      css.push(`color:${ORDER_TEXT_COLOR_VARS[attrs.color as OrderTextColor]}`);
      data["data-color"] = attrs.color;
    }
    if (attrs.font) {
      css.push(`font-family:${ORDER_TEXT_FONT_STACKS[attrs.font as OrderTextFont]}`);
      data["data-font"] = attrs.font;
    }
    if (attrs.size) {
      css.push(`font-size:${orderTextSizePx(attrs.size as OrderTextSize)}px`);
      data["data-size"] = attrs.size;
    }
    return ["span", css.length > 0 ? { style: css.join(";"), ...data } : {}, 0];
  },
});

// left/center/right on paragraphs and headings.
const OrderTextAlignment = Extension.create({
  name: "orderTextAlign",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          align: {
            default: "left",
            parseHTML: (element: HTMLElement) => alignFromCss(element.style.textAlign || element.getAttribute("align")),
            renderHTML: (attributes: Record<string, unknown>) => (attributes.align && attributes.align !== "left" ? { style: `text-align:${String(attributes.align)}` } : {}),
          },
        },
      },
    ];
  },
});

function listDepth(editor: { state: { selection: { $from: { depth: number; node: (depth: number) => { type: { name: string } } } } } }): number {
  const { $from } = editor.state.selection;
  let depth = 0;
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (name === "bulletList" || name === "orderedList") depth++;
  }
  return depth;
}

// A list item is a paragraph and then nested lists — no heading in a list —
// and Tab stops sinking at the third level.
const OrderTextListItem = ListItem.extend({
  content: "paragraph (bulletList | orderedList)*",
  addKeyboardShortcuts() {
    const parent = this.parent?.() ?? {};
    return {
      ...parent,
      Tab: () => (listDepth(this.editor) >= ORDER_TEXT_MAX_LIST_DEPTH ? true : this.editor.commands.sinkListItem(this.name)),
    };
  },
});

// Pasted h1–h6 are all the one heading.
const OrderTextHeading = Heading.extend({
  parseHTML() {
    return [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level: 2 } }));
  },
}).configure({ levels: [2] });

const OrderTextKit = StarterKit.configure({
  blockquote: false,
  code: false,
  codeBlock: false,
  horizontalRule: false,
  link: false,
  listItem: false,
  trailingNode: false,
  dropcursor: false,
  heading: false,
});

export function orderTextExtensions(): Extensions {
  return [OrderTextKit, OrderTextHeading, OrderTextListItem, OrderTextStyleMark, OrderTextAlignment];
}

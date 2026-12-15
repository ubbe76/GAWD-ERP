// Ordertexter (0254): how the stored format's keys look on screen — the
// palette's colours, the typefaces as CSS stacks (the PDF's Liberation fonts
// first, their metric twins after) and the print sizes in proportion to the
// PDF (1 pt = 1.5 px, so the 9 pt body text is 13.5 px). Pure data and one
// function, shared by the viewer and the editor's mark rendering.
import type { CSSProperties } from "react";
import {
  ORDER_TEXT_DEFAULT_COLOR,
  ORDER_TEXT_DEFAULT_FONT,
  ORDER_TEXT_DEFAULT_SIZE,
  ORDER_TEXT_HEADING_SIZE_PT,
  ORDER_TEXT_SIZES,
  type OrderTextColor,
  type OrderTextFont,
  type OrderTextMark,
  type OrderTextSize,
} from "../../lib/orderTextCatalog";

export const ORDER_TEXT_FONT_STACKS: Record<OrderTextFont, string> = {
  sans: '"Liberation Sans", Arial, Helvetica, sans-serif',
  serif: '"Liberation Serif", "Times New Roman", Times, serif',
  mono: '"Liberation Mono", "Courier New", Courier, monospace',
};

// The palette as the paper shows it: theme tokens (paper-<key>, black =
// paper-text), so a dark theme gets lighter versions of the same hues. The
// PDF prints ORDER_TEXT_COLORS; only the screen goes through these.
export const ORDER_TEXT_COLOR_VARS: Record<OrderTextColor, string> = {
  black: "var(--paper-text)",
  gray: "var(--paper-gray)",
  red: "var(--paper-red)",
  orange: "var(--paper-orange)",
  green: "var(--paper-green)",
  blue: "var(--paper-blue)",
  purple: "var(--paper-purple)",
  brown: "var(--paper-brown)",
};

export const PX_PER_PT = 1.5;
export const orderTextSizePx = (size: OrderTextSize): number => ORDER_TEXT_SIZES[size] * PX_PER_PT;
export const ORDER_TEXT_HEADING_PX = ORDER_TEXT_HEADING_SIZE_PT * PX_PER_PT;

// The run's colour/typeface/size keys as data-* attributes, beside the CSS:
// text copied out of Nav (the editor or a text on a card) and pasted back
// keeps its exact keys — the CSS read back through the paste bands would
// turn Stor (16,5 px) into Normal. Defaults are left out, as in the format.
export function markDataAttributes(marks: readonly OrderTextMark[] | undefined, heading = false): Record<string, string> {
  const out: Record<string, string> = {};
  for (const mark of marks ?? []) {
    if (mark.type !== "textStyle") continue;
    if (mark.attrs.color && mark.attrs.color !== ORDER_TEXT_DEFAULT_COLOR) out["data-color"] = mark.attrs.color;
    if (mark.attrs.font && mark.attrs.font !== ORDER_TEXT_DEFAULT_FONT) out["data-font"] = mark.attrs.font;
    if (!heading && mark.attrs.size && mark.attrs.size !== ORDER_TEXT_DEFAULT_SIZE) out["data-size"] = mark.attrs.size;
  }
  return out;
}

// The CSS of a text run's marks. Only what the marks say: the rest is the
// paper's own (sans, 9 pt, black).
export function markStyle(marks: readonly OrderTextMark[] | undefined, heading = false): CSSProperties {
  const style: CSSProperties = {};
  const lines: string[] = [];
  let color: OrderTextColor = ORDER_TEXT_DEFAULT_COLOR;
  let font: OrderTextFont = ORDER_TEXT_DEFAULT_FONT;
  let size: OrderTextSize = ORDER_TEXT_DEFAULT_SIZE;
  for (const mark of marks ?? []) {
    if (mark.type === "bold") style.fontWeight = 700;
    else if (mark.type === "italic") style.fontStyle = "italic";
    else if (mark.type === "underline") lines.push("underline");
    else if (mark.type === "strike") lines.push("line-through");
    else {
      color = mark.attrs.color ?? color;
      font = mark.attrs.font ?? font;
      size = mark.attrs.size ?? size;
    }
  }
  if (lines.length > 0) style.textDecoration = lines.join(" ");
  if (color !== ORDER_TEXT_DEFAULT_COLOR) style.color = ORDER_TEXT_COLOR_VARS[color];
  if (font !== ORDER_TEXT_DEFAULT_FONT) style.fontFamily = ORDER_TEXT_FONT_STACKS[font];
  // A heading is always 13 pt bold, whatever its marks say about size.
  if (!heading && size !== ORDER_TEXT_DEFAULT_SIZE) style.fontSize = `${orderTextSizePx(size)}px`;
  return style;
}

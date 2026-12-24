import type { DrawingText, DrawingView, Ruling } from "./page-content.js";
import { bomLabel, isHeadingWord, type BomField, type BomLabel } from "./labels.js";
import { cellText, parseBomQuantity, parseBomUnit, parseLengthMm } from "./values.js";

// Stycklistan på ritningen — finds the parts list on a drawing page and
// reads its rows. Pure: text pieces and ruled lines in, rows out.
//
// The heading row is what tells a parts list from the drawing's other
// tables: a quantity column beside a number or a name. The rows are on
// either side of it — a list above the title block grows upwards, with its
// heading at the bottom. Where the table is ruled the lines decide columns
// and rows (a wrapped name stays one cell); without lines the columns are
// split where the fewest texts are cut.

export interface BomTableRow {
  position: string | null;
  articleNumber: string | null;
  // The row's other numbers (Ritningsnr beside Artikelnr).
  otherNumbers: string[];
  name: string | null;
  // null = not printed, or not a number (AR, "-"): left for the user.
  quantity: number | null;
  unit: string | null;
  lengthMm: number | null;
  material: string | null;
}

const MAX_ROWS = 1_000;

interface Heading {
  label: BomLabel;
  x0: number;
  x1: number;
  y: number;
}
interface Column {
  label: BomLabel | null;
  x0: number;
  x1: number;
}

const center = (c: { x0: number; x1: number }) => (c.x0 + c.x1) / 2;

// --- Texts as cells ---

// Strokes on the same line, end to end (one per cell), are one ruling; a
// box's two sides or a doubled line are too.
export function mergeRulings(rulings: Ruling[]): Ruling[] {
  const sorted = [...rulings].sort((a, b) => a.at - b.at || a.from - b.from);
  const groups: Ruling[][] = [];
  for (const ruling of sorted) {
    const group = groups[groups.length - 1];
    if (group && ruling.at - group[0]!.at <= 1.5) group.push(ruling);
    else groups.push([ruling]);
  }
  return groups.flatMap((group) => {
    const out: Ruling[] = [];
    for (const ruling of [...group].sort((a, b) => a.from - b.from)) {
      const last = out[out.length - 1];
      if (last && ruling.from <= last.to + 2) last.to = Math.max(last.to, ruling.to);
      else out.push({ ...ruling });
    }
    return out;
  });
}

// A text drawn as one piece across a ruling ("1   3002-01") is cut at the
// space nearest to it; without a space it only overflows its cell.
function splitAtRulings(text: DrawingText, vertical: Ruling[]): DrawingText[] {
  const width = text.x1 - text.x0;
  const crossing = vertical.find((v) => v.from <= text.y && v.to >= text.y && v.at > text.x0 + 0.05 * width && v.at < text.x1 - 0.05 * width);
  if (!crossing || width <= 0) return [text];
  const perChar = width / text.text.length;
  const wanted = (crossing.at - text.x0) / perChar;
  let best = -1;
  for (let i = 0; i < text.text.length; i++) {
    if (text.text[i] === " " && (best < 0 || Math.abs(i - wanted) < Math.abs(best - wanted))) best = i;
  }
  if (best <= 0 || Math.abs(best - wanted) > 2.5) return [text];
  const left = { ...text, text: text.text.slice(0, best).trim(), x1: Math.min(text.x0 + best * perChar, crossing.at) };
  const right = { ...text, text: text.text.slice(best + 1).trim(), x0: Math.max(text.x0 + (best + 1) * perChar, crossing.at) };
  return [left, ...splitAtRulings(right, vertical)];
}

// The pieces joined to cells: neighbours on the same line closer than a word
// space, unless a ruling stands between them. In lines, from the top.
export function buildCells(view: Pick<DrawingView, "texts" | "vertical">): DrawingText[][] {
  const texts = view.texts.flatMap((t) => splitAtRulings(t, view.vertical)).filter((t) => t.text !== "");
  const lines: DrawingText[][] = [];
  for (const text of texts.sort((a, b) => a.y - b.y || a.x0 - b.x0)) {
    const line = lines[lines.length - 1];
    if (line && text.y - line[0]!.y <= 0.35 * Math.min(line[0]!.h, text.h)) line.push(text);
    else lines.push([text]);
  }
  return lines.map((line) => {
    const cells: DrawingText[] = [];
    for (const text of line.sort((a, b) => a.x0 - b.x0)) {
      const last = cells[cells.length - 1];
      const gap = last ? text.x0 - last.x1 : Infinity;
      const ruled = last && view.vertical.some((v) => v.from <= text.y && v.to >= text.y && v.at >= last.x1 - 1 && v.at <= text.x0 + 1);
      if (last && !ruled && gap <= 0.6 * Math.max(last.h, text.h)) {
        last.text += `${gap > 0.12 * text.h ? " " : ""}${text.text}`;
        last.x1 = Math.max(last.x1, text.x1);
      } else cells.push({ ...text });
    }
    return cells;
  });
}

// --- The heading row ---

// Whether a page's text may hold a parts list at all: it has a quantity
// heading. Cheap — decides if the page's lines are read.
export function mayHoldPartsList(texts: DrawingText[]): boolean {
  // The pieces as they stand, and joined to cells (a glyph at a time).
  const cells = [...texts, ...buildCells({ texts, vertical: [] }).flat()];
  return cells.some((c) => bomLabel(c.text)?.field === "quantity");
}

// Pieces of headings over each other ("ITEM" / "NO.") as one heading.
function stackLabel(stack: DrawingText[]): BomLabel | null {
  const sorted = [...stack].sort((a, b) => a.y - b.y);
  for (let length = sorted.length; length >= 1; length--) {
    for (let start = 0; start + length <= sorted.length; start++) {
      const label = bomLabel(sorted.slice(start, start + length).map((c) => c.text).join(" "));
      if (label) return label;
    }
  }
  return null;
}

// One table's headings, and where the next table on either side begins.
interface HeadingRow {
  headings: Heading[];
  from: number;
  to: number;
}

// A heading row cut where a heading comes again: another table beside this
// one, or the same list in two halves. Read from one end; `order` holds the
// headings in that direction.
function cutAtRepeats(order: Heading[]): Heading[][] {
  const parts: Heading[][] = [];
  let seen = new Set<string>();
  for (const heading of order) {
    const key = `${heading.label.field}:${heading.label.rank}`;
    const repeated = heading.label.field !== "other" && seen.has(key);
    if (parts.length === 0 || repeated) {
      parts.push([]);
      seen = new Set();
    }
    seen.add(key);
    parts[parts.length - 1]!.push(heading);
  }
  return parts;
}

// The headings of the table the quantity heading `anchor` belongs to, from
// left to right. Cut from both ends, since the other table may stand on
// either side; the cut that leaves this table the most headings is right —
// the other one took some of its columns.
function headingsAround(anchor: DrawingText, cells: DrawingText[]): HeadingRow | null {
  const near = cells.filter((c) => Math.abs(c.y - anchor.y) <= 1.7 * anchor.h && c.h >= 0.5 * anchor.h && c.h <= 2 * anchor.h && isHeadingWord(c.text));
  const stacks: DrawingText[][] = [];
  for (const cell of [...near].sort((a, b) => a.x0 - b.x0)) {
    const stack = stacks.find((s) => s.some((c) => Math.min(c.x1, cell.x1) - Math.max(c.x0, cell.x0) > 0.3 * Math.min(c.x1 - c.x0, cell.x1 - cell.x0)));
    if (stack) stack.push(cell);
    else stacks.push([cell]);
  }
  const headings = stacks.flatMap((stack): Heading[] => {
    // The anchor is what it is, whatever stands above or below it.
    const label = stack.includes(anchor) ? bomLabel(anchor.text) : stackLabel(stack);
    if (!label) return [];
    return [{ label, x0: Math.min(...stack.map((c) => c.x0)), x1: Math.max(...stack.map((c) => c.x1)), y: anchor.y }];
  });
  headings.sort((a, b) => a.x0 - b.x0);
  const own = headings.find((h) => h.x0 <= anchor.x0 && h.x1 >= anchor.x1 - 0.1 && h.label.field === "quantity");
  if (!own) return null;
  const partWith = (parts: Heading[][]) => parts.find((part) => part.includes(own))!;
  const fromLeft = partWith(cutAtRepeats(headings));
  const fromRight = partWith(cutAtRepeats([...headings].reverse())).slice().reverse();
  const taken = fromRight.length > fromLeft.length ? fromRight : fromLeft;
  if (!taken.some((h) => h.label.field === "name" || h.label.field === "articleNumber")) return null;
  const before = headings[headings.indexOf(taken[0]!) - 1];
  const after = headings[headings.indexOf(taken[taken.length - 1]!) + 1];
  return {
    headings: taken,
    from: before ? (before.x1 + taken[0]!.x0) / 2 : -Infinity,
    to: after ? (taken[taken.length - 1]!.x1 + after.x0) / 2 : Infinity,
  };
}

// --- Cells to rows ---

function toRow(columns: Column[], cellsOf: (column: number) => DrawingText[]): BomTableRow {
  const textOf = (index: number, max: number) =>
    cellText(
      cellsOf(index)
        .sort((a, b) => a.y - b.y || a.x0 - b.x0)
        .map((c) => c.text)
        .join(" "),
      max
    );
  const indexOf = (field: BomField) => columns.findIndex((c) => c.label?.field === field);
  const read = (field: BomField, max: number) => (indexOf(field) < 0 ? null : textOf(indexOf(field), max));
  const numbers = columns
    .map((column, index) => ({ column, index }))
    .filter(({ column }) => column.label?.field === "articleNumber")
    .sort((a, b) => a.column.label!.rank - b.column.label!.rank)
    .flatMap(({ index }) => textOf(index, 50) ?? []);
  const quantity = parseBomQuantity(read("quantity", 40) ?? "");
  const unit = read("unit", 20);
  return {
    position: read("position", 20),
    articleNumber: numbers[0] ?? null,
    otherNumbers: numbers.slice(1),
    name: read("name", 255),
    quantity: quantity?.quantity ?? null,
    unit: quantity?.unit ?? (unit === null ? null : parseBomUnit(unit)),
    lengthMm: parseLengthMm(read("length", 40) ?? ""),
    material: read("material", 100),
  };
}

const SUM_ROW = /^(summa|total|totalt|sum)\b/i;
const says = (row: BomTableRow) => row.articleNumber !== null || (row.name !== null && !SUM_ROW.test(row.name));
// A row of the list: something to buy or make, and how many or which
// position. The second lets a quantity that is not a number through.
const isRow = (row: BomTableRow) => says(row) && (row.quantity !== null || row.position !== null);

// The cells of `region` gathered around the lines that carry a quantity (or
// a position): a wrapped name joins the row it stands nearest to.
function rowsByAnchor(region: DrawingText[], columns: Column[]): { row: BomTableRow; y: number }[] {
  const inColumn = (cell: DrawingText) => columns.findIndex((c) => center(cell) >= c.x0 && center(cell) < c.x1);
  const placed = region.map((cell) => ({ cell, column: inColumn(cell) })).filter((p) => p.column >= 0);
  const field = (p: { column: number }) => columns[p.column]!.label?.field;
  const anchors: number[] = [];
  const quantities = placed.filter((p) => field(p) === "quantity" && parseBomQuantity(p.cell.text) !== null);
  const positions = placed.filter((p) => field(p) === "position");
  for (const { cell } of [...quantities, ...positions]) if (!anchors.some((y) => Math.abs(y - cell.y) <= 0.7 * cell.h)) anchors.push(cell.y);
  if (anchors.length === 0) return [];
  anchors.sort((a, b) => a - b);
  const rows = anchors.map(() => new Map<number, DrawingText[]>());
  for (const { cell, column } of placed) {
    let nearest = 0;
    for (let i = 1; i < anchors.length; i++) if (Math.abs(anchors[i]! - cell.y) < Math.abs(anchors[nearest]! - cell.y)) nearest = i;
    const cells = rows[nearest]!;
    cells.set(column, [...(cells.get(column) ?? []), cell]);
  }
  return rows.map((cells, i) => ({ row: toRow(columns, (c) => cells.get(c) ?? []), y: anchors[i]! }));
}

// --- A ruled table ---

function ruledRows(headings: Heading[], cells: DrawingText[], vertical: Ruling[], horizontal: Ruling[]): BomTableRow[] | null {
  const y = headings[0]!.y;
  const h = Math.max(4, ...cells.filter((c) => Math.abs(c.y - y) < 1).map((c) => c.h));
  const lines = vertical.filter((v) => v.from <= y && v.to >= y).sort((a, b) => a.at - b.at);
  for (let i = 1; i < headings.length; i++) {
    if (!lines.some((v) => v.at > center(headings[i - 1]!) && v.at < center(headings[i]!))) return null;
  }
  const first = headings[0]!;
  const last = headings[headings.length - 1]!;
  const leftmost = [...lines].reverse().find((v) => v.at <= first.x0 + 1);
  const rightmost = lines.find((v) => v.at >= last.x1 - 1);
  const x0 = leftmost?.at ?? first.x0 - 2 * h;
  const x1 = rightmost?.at ?? last.x1 + 20 * h;
  const edges = [x0, ...lines.filter((v) => v.at > x0 + 1 && v.at < x1 - 1).map((v) => v.at), x1];
  const columns: Column[] = [];
  for (let i = 1; i < edges.length; i++) {
    const column = { x0: edges[i - 1]!, x1: edges[i]! };
    columns.push({ ...column, label: headings.find((head) => center(head) >= column.x0 && center(head) < column.x1)?.label ?? null });
  }
  if (columns.filter((c) => c.label).length !== headings.length) return null;

  // How far the table reaches: as far as the lines round the quantity column.
  const quantity = columns.find((c) => c.label?.field === "quantity")!;
  const sides = lines.filter((v) => Math.abs(v.at - quantity.x0) < 1 || Math.abs(v.at - quantity.x1) < 1);
  if (sides.length === 0) return null;
  const top = Math.max(...sides.map((v) => v.from));
  const bottom = Math.min(...sides.map((v) => v.to));
  const middle = center(quantity);
  const cuts = [top, bottom];
  for (const line of horizontal) {
    if (line.from <= middle && line.to >= middle && line.at > top + 1 && line.at < bottom - 1 && !cuts.some((c) => Math.abs(c - line.at) <= 1.5)) cuts.push(line.at);
  }
  cuts.sort((a, b) => a - b);

  const above: BomTableRow[] = [];
  const below: BomTableRow[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const [from, to] = [cuts[i - 1]!, cuts[i]!];
    const region = cells.filter((c) => c.y > from && c.y < to && center(c) > x0 && center(c) < x1);
    if (y > from && y < to) {
      // The heading's own box: rows without lines between them share it.
      const edge = 1.7 * h;
      const free = region.filter((c) => !isHeadingWord(c.text) || Math.abs(c.y - y) > edge);
      above.push(...rowsByAnchor(free.filter((c) => c.y < y - 0.7 * h), columns).map((r) => r.row));
      below.push(...rowsByAnchor(free.filter((c) => c.y > y + 0.7 * h), columns).map((r) => r.row));
      continue;
    }
    const side = to <= y ? above : below;
    const lineCount = new Set(region.filter((c) => center(c) >= quantity.x0 && center(c) < quantity.x1 && parseBomQuantity(c.text)).map((c) => Math.round(c.y / (0.7 * h)))).size;
    if (lineCount > 1) side.push(...rowsByAnchor(region, columns).map((r) => r.row));
    else side.push(toRow(columns, (index) => region.filter((c) => center(c) >= columns[index]!.x0 && center(c) < columns[index]!.x1)));
  }
  return better(above.filter(isRow).reverse(), below.filter(isRow));
}

const better = (above: BomTableRow[], below: BomTableRow[]) => (above.length > below.length ? above : below);

// --- A table without lines ---

// Where the columns part: between two headings, at the gap that cuts the
// fewest texts and leaves no line with two texts in one column; the widest
// such gap.
function splitColumns(headings: Heading[], lines: DrawingText[][]): Column[] {
  const h = Math.max(...lines.flat().map((c) => c.h), 4);
  const edges = [headings[0]!.x0 - 3 * h];
  for (let i = 1; i < headings.length; i++) {
    const left = headings[i - 1]!;
    const right = headings[i]!;
    const from = Math.max(center(left), edges[i - 1]!);
    const to = center(right);
    const spans = [...lines.flat(), left, right].filter((c) => c.x1 > from && c.x0 < to).sort((a, b) => a.x0 - b.x0);
    const gaps: { at: number; width: number }[] = [];
    let reach = from;
    for (const span of spans) {
      if (span.x0 > reach) gaps.push({ at: (reach + span.x0) / 2, width: span.x0 - reach });
      reach = Math.max(reach, span.x1);
    }
    if (gaps.length === 0) gaps.push({ at: (left.x1 + right.x0) / 2, width: 0 });
    const previous = edges[i - 1]!;
    const cost = (at: number) =>
      lines.reduce((sum, line) => {
        const cut = line.filter((c) => c.x0 < at - 0.5 && c.x1 > at + 0.5).length;
        const inside = line.filter((c) => center(c) >= previous && center(c) < at).length;
        return sum + 3 * cut + Math.max(0, inside - 1);
      }, 0);
    const best = gaps.map((g) => ({ ...g, cost: cost(g.at) })).sort((a, b) => a.cost - b.cost || b.width - a.width)[0]!;
    edges.push(best.at);
  }
  return headings.map((head, i) => ({ label: head.label, x0: edges[i]!, x1: edges[i + 1] ?? Infinity }));
}

function unruledRows({ headings, from, to }: HeadingRow, lines: DrawingText[][]): BomTableRow[] {
  const y = headings[0]!.y;
  const first = headings[0]!;
  const last = headings[headings.length - 1]!;
  const h = Math.max(4, ...lines.flat().filter((c) => Math.abs(c.y - y) < 1).map((c) => c.h));
  const inside = lines
    .map((line) => line.filter((c) => c.x1 > Math.max(from, first.x0 - 3 * h) && c.x0 < Math.min(to, last.x1 + 3 * h)))
    .filter((line) => line.length > 0);

  function side(direction: 1 | -1): BomTableRow[] {
    const ordered = inside
      .filter((line) => (line[0]!.y - y) * direction > 0.7 * h && !line.every((c) => isHeadingWord(c.text) && Math.abs(c.y - y) <= 1.7 * h))
      .sort((a, b) => (a[0]!.y - b[0]!.y) * direction);
    const near: DrawingText[][] = [];
    let previous = y;
    for (const line of ordered) {
      if (Math.abs(line[0]!.y - previous) > 5 * h) break;
      if (line.filter((c) => bomLabel(c.text)).length >= 2) break;
      near.push(line);
      previous = line[0]!.y;
    }
    if (near.length === 0) return [];
    const columns = splitColumns(headings, near);
    const rows: BomTableRow[] = [];
    // Text on a line of its own belongs to the row above it.
    let waiting: DrawingText[] = [];
    let cells: DrawingText[] = [];
    const read = (texts: DrawingText[]) => toRow(columns, (i) => texts.filter((c) => center(c) >= columns[i]!.x0 && center(c) < columns[i]!.x1));
    let rowY = y;
    for (const line of near) {
      const row = read(line);
      const gap = Math.abs(line[0]!.y - rowY);
      if (isRow(row) && (row.quantity !== null || rows.length > 0)) {
        cells = direction === 1 ? line : [...line, ...waiting];
        waiting = [];
        rows.push(read(cells));
      } else if (row.quantity === null && row.position === null && gap <= 1.8 * h && (direction === -1 || rows.length > 0)) {
        if (direction === 1) {
          cells = [...cells, ...line];
          rows[rows.length - 1] = read(cells);
        } else waiting = [...line, ...waiting];
      } else break;
      rowY = line[0]!.y;
    }
    return rows;
  }
  return better(side(-1), side(1));
}

// --- The page's parts lists ---

export function partsListsOf(view: DrawingView): BomTableRow[][] {
  const vertical = mergeRulings(view.vertical);
  const horizontal = mergeRulings(view.horizontal);
  const lines = buildCells({ texts: view.texts, vertical });
  const cells = lines.flat();
  const tables: BomTableRow[][] = [];
  for (const anchor of cells.filter((c) => bomLabel(c.text)?.field === "quantity")) {
    const row = headingsAround(anchor, cells);
    if (!row) continue;
    const rows = ruledRows(row.headings, cells, vertical, horizontal) ?? unruledRows(row, lines);
    // A detail drawing's title block (Antal, Benämning, Material) is one line
    // about the part itself.
    const aboutThePart = rows.length === 1 && rows[0]!.position === null && rows[0]!.articleNumber === null;
    if (rows.length > 0 && !aboutThePart) tables.push(rows);
  }
  return tables;
}

// Every list on the drawing after each other. The same list printed on
// several sheets counts once.
export function readPartsLists(views: DrawingView[]): BomTableRow[] {
  const seen = new Set<string>();
  const rows: BomTableRow[] = [];
  for (const view of views) {
    for (const table of partsListsOf(view)) {
      const key = JSON.stringify(table);
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(...table);
    }
  }
  return rows.slice(0, MAX_ROWS);
}

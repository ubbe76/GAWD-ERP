import { DASHES, PDF_MAX_PAGES, TEXT_LAYER_MIN_CHARS, withPdfDocument } from "../../../purchase/service/invoice-scan/pdf-text.js";

// Stycklistan på ritningen — what a drawing's PDF page holds, as the table
// rules need it: the text pieces and the ruled lines, turned so the text
// reads left to right. A CAD drawing is often stored turned (a /Rotate on
// the page, or the text itself drawn sideways), so every reading direction
// (0/90/180/270) that has text is its own view; dimension texts at other
// angles are left out.
//
// The lines are only read for a page whose text may hold a parts list
// (`wantsLines`): a drawing has tens of thousands of them.

// A page with heavy geometry takes longer than an invoice's.
export const DRAWING_TIMEOUT_MS = 30_000;
// Shorter strokes are geometry or hatching, never a table's ruling.
const MIN_RULING = 4;
// How far from exactly horizontal/vertical a ruling may be (points).
const RULING_SKEW = 0.7;
// Enough for any table; the rest of a very heavy drawing is dropped.
const MAX_RULINGS = 200_000;
// Text this close to a right angle counts as that direction (radians).
const ANGLE_TOLERANCE = 0.05;

export interface DrawingText {
  text: string;
  x0: number;
  x1: number;
  // The middle of the text, downwards.
  y: number;
  // The font height.
  h: number;
}

// A vertical ruling (at = x, from/to = y) or a horizontal (at = y, from/to = x).
export interface Ruling {
  at: number;
  from: number;
  to: number;
}

export interface DrawingView {
  page: number;
  texts: DrawingText[];
  vertical: Ruling[];
  horizontal: Ruling[];
}

export interface DrawingContent {
  views: DrawingView[];
  hasText: boolean;
  pageCount: number;
}

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

// m applied after n (PDF's cm: the new matrix goes first).
function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}
const point = (m: Matrix, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function toMatrix(value: unknown): Matrix | null {
  if (value === null || typeof value !== "object") return null;
  const numbers = Array.from(value as ArrayLike<number>);
  return numbers.length >= 6 && numbers.slice(0, 6).every((n) => typeof n === "number" && Number.isFinite(n)) ? (numbers.slice(0, 6) as Matrix) : null;
}

// The reading direction as quarter turns (0–3), or null for a slanted text.
function quarterTurn(dx: number, dy: number): number | null {
  const angle = Math.atan2(dy, dx) / (Math.PI / 2);
  const nearest = Math.round(angle);
  return Math.abs(angle - nearest) * (Math.PI / 2) <= ANGLE_TOLERANCE ? (nearest + 4) % 4 : null;
}

// A point on the page (y downwards) in the view of a reading direction:
// x along the text, y downwards across it.
function turned(turn: number, x: number, y: number): [number, number] {
  switch (turn) {
    case 1:
      return [y, -x];
    case 2:
      return [-x, -y];
    case 3:
      return [-y, x];
    default:
      return [x, y];
  }
}

type Segment = [x0: number, y0: number, x1: number, y1: number];

interface OperatorList {
  fnArray: ArrayLike<number>;
  argsArray: ArrayLike<unknown>;
}

// Every straight, axis-parallel stroke on the page, in page coordinates. A
// line drawn as a thin filled box comes out as its two long sides, which the
// table rules read as one ruling.
function straightSegments(list: OperatorList, ops: Record<string, number>, viewport: Matrix): Segment[] {
  const out: Segment[] = [];
  let ctm = viewport;
  const stack: Matrix[] = [];
  const add = (ax: number, ay: number, bx: number, by: number) => {
    const [x0, y0] = point(ctm, ax, ay);
    const [x1, y1] = point(ctm, bx, by);
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    if ((dx <= RULING_SKEW && dy >= MIN_RULING) || (dy <= RULING_SKEW && dx >= MIN_RULING)) out.push([x0, y0, x1, y1]);
  };
  for (let i = 0; i < list.fnArray.length && out.length < MAX_RULINGS; i++) {
    const fn = list.fnArray[i];
    const args = list.argsArray[i] as unknown[] | null;
    if (fn === ops.save) stack.push(ctm);
    else if (fn === ops.restore) ctm = stack.pop() ?? ctm;
    else if (fn === ops.transform) ctm = multiply(ctm, toMatrix(args) ?? IDENTITY);
    else if (fn === ops.paintFormXObjectBegin) {
      stack.push(ctm);
      ctm = multiply(ctm, toMatrix(args?.[0]) ?? IDENTITY);
    } else if (fn === ops.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
    else if (fn === ops.constructPath) {
      const path = (args?.[1] as unknown[] | undefined)?.[0] as ArrayLike<number> | null | undefined;
      if (path && typeof path === "object" && typeof path.length === "number") readPath(path, add);
    }
  }
  return out;
}

// pdfjs's path encoding (DrawOPS): 0 moveTo, 1 lineTo, 2 curveTo,
// 3 quadraticCurveTo, 4 closePath. An unknown code ends the path.
function readPath(path: ArrayLike<number>, add: (ax: number, ay: number, bx: number, by: number) => void) {
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  for (let i = 0; i < path.length; ) {
    const op = path[i++];
    if (op === 0) {
      x = startX = path[i++]!;
      y = startY = path[i++]!;
    } else if (op === 1) {
      const nx = path[i++]!;
      const ny = path[i++]!;
      add(x, y, nx, ny);
      x = nx;
      y = ny;
    } else if (op === 2 || op === 3) {
      i += op === 2 ? 4 : 2;
      x = path[i++]!;
      y = path[i++]!;
    } else if (op === 4) {
      add(x, y, startX, startY);
      x = startX;
      y = startY;
    } else return;
  }
}

function rulingsOf(segments: Segment[], turn: number): { vertical: Ruling[]; horizontal: Ruling[] } {
  const vertical: Ruling[] = [];
  const horizontal: Ruling[] = [];
  for (const [ax, ay, bx, by] of segments) {
    const [x0, y0] = turned(turn, ax, ay);
    const [x1, y1] = turned(turn, bx, by);
    if (Math.abs(x1 - x0) < Math.abs(y1 - y0)) vertical.push({ at: (x0 + x1) / 2, from: Math.min(y0, y1), to: Math.max(y0, y1) });
    else horizontal.push({ at: (y0 + y1) / 2, from: Math.min(x0, x1), to: Math.max(x0, x1) });
  }
  return { vertical, horizontal };
}

export async function readDrawingContent(
  data: Buffer,
  wantsLines: (texts: DrawingText[]) => boolean,
  opts: { maxPages?: number; timeoutMs?: number } = {}
): Promise<DrawingContent> {
  const maxPages = opts.maxPages ?? PDF_MAX_PAGES;
  return withPdfDocument(data, opts.timeoutMs ?? DRAWING_TIMEOUT_MS, async (doc, pdfjs) => {
    const views: DrawingView[] = [];
    let charCount = 0;
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const viewport = toMatrix(page.getViewport({ scale: 1 }).transform) ?? IDENTITY;
      const byTurn = new Map<number, DrawingText[]>();
      for (const item of (await page.getTextContent()).items) {
        if (!("str" in item)) continue;
        const text = item.str.replace(DASHES, "-").replace(/\s+/g, " ").trim();
        charCount += text.replace(/ /g, "").length;
        const matrix = toMatrix(item.transform);
        if (text === "" || !matrix) continue;
        const placed = multiply(viewport, matrix);
        const turn = quarterTurn(placed[0], placed[1]);
        const h = Math.hypot(placed[2], placed[3]);
        if (turn === null || !(h > 0)) continue;
        const [x, baseline] = turned(turn, placed[4], placed[5]);
        const list = byTurn.get(turn) ?? [];
        list.push({ text, x0: x, x1: x + item.width, y: baseline - 0.35 * h, h });
        byTurn.set(turn, list);
      }
      const wanted = [...byTurn].filter(([, texts]) => wantsLines(texts));
      if (wanted.length > 0) {
        // A page whose geometry cannot be read still has its text.
        const segments = await page.getOperatorList().then(
          (list) => straightSegments(list, pdfjs.OPS as unknown as Record<string, number>, viewport),
          () => [] as Segment[]
        );
        for (const [turn, texts] of wanted) views.push({ page: n, texts, ...rulingsOf(segments, turn) });
      }
      page.cleanup();
    }
    return { views, hasText: charCount >= TEXT_LAYER_MIN_CHARS, pageCount: doc.numPages };
  });
}

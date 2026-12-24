import PDFDocument from "pdfkit";

// Stycklistan på ritningen — made-up drawings with a parts list, drawn with
// pdfkit so both the text layer and the ruled lines are real (what pdfjs
// reads in production). ALL ARTICLES ARE INVENTED.

export interface PartsListColumn {
  heading: string | string[];
  width: number;
  align?: "left" | "center" | "right";
}

export interface DrawingPdfOptions {
  columns: PartsListColumn[];
  rows: (string | string[])[][];
  // The heading at the bottom and the rows upwards (a list on the title block).
  upwards?: boolean;
  // Without lines the columns only stand apart.
  ruled?: boolean;
  // Lines round every cell, or only between the columns.
  rowLines?: boolean;
  // Headings centred over left-aligned texts.
  centredHeadings?: boolean;
  // The page is stored turned, as many CAD programs do: /Rotate on the page,
  // or the drawing itself drawn sideways.
  rotatePage?: 90 | 180 | 270;
  drawnSideways?: boolean;
  titleBlock?: boolean;
  // The same sheet again.
  pages?: number;
  fontSize?: number;
  rowHeight?: number;
}

const LEFT = 620;

export async function drawingPdf(options: DrawingPdfOptions): Promise<Buffer> {
  const { columns, rows, upwards = false, ruled = true, rowLines = true, centredHeadings = true, titleBlock = true } = options;
  const size = options.fontSize ?? 8;
  const rowHeight = options.rowHeight ?? 18;
  const doc = new PDFDocument({ size: options.drawnSideways ? [842, 1191] : [1191, 842], margin: 0, autoFirstPage: false });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<void>((resolve) => doc.on("end", () => resolve()));

  for (let page = 0; page < (options.pages ?? 1); page++) {
    doc.addPage();
    if (options.rotatePage) (doc.page.dictionary as unknown as { data: Record<string, unknown> }).data.Rotate = options.rotatePage;
    if (options.drawnSideways) doc.transform(0, 1, -1, 0, 842, 0);
    doc.font("Helvetica").fontSize(size).lineWidth(0.5);

    // The part itself, with dimensions — also turned ones.
    doc.rect(120, 160, 380, 260).stroke();
    for (let i = 0; i < 40; i++) doc.moveTo(120 + i * 9, 160).lineTo(130 + i * 9, 200).stroke();
    put("1250", 300, 140);
    put("4x Ø11", 520, 300);
    doc.save().rotate(-90, { origin: [100, 300] });
    put("420", 100, 296);
    doc.restore();

    const width = columns.reduce((sum, c) => sum + c.width, 0);
    const lineCount = (row: (string | string[])[]) => Math.max(1, ...row.map((cell) => (Array.isArray(cell) ? cell.length : 1)));
    const headingRow = columns.map((c) => c.heading);
    const body = upwards ? [...rows].reverse() : rows;
    const ordered = upwards ? [...body, headingRow] : [headingRow, ...body];
    let y = 60;
    ordered.forEach((row) => {
      const isHeading = row === headingRow;
      const height = rowHeight + (lineCount(row) - 1) * size * 1.2;
      let x = LEFT;
      row.forEach((cell, i) => {
        const column = columns[i]!;
        const cellLines = Array.isArray(cell) ? cell : [cell];
        const blockHeight = cellLines.length * size * 1.2;
        cellLines.forEach((text, n) => {
          const textWidth = doc.widthOfString(text);
          const align = isHeading && centredHeadings ? "center" : (column.align ?? "left");
          const tx = align === "center" ? x + (column.width - textWidth) / 2 : align === "right" ? x + column.width - textWidth - 3 : x + 3;
          put(text, tx, y + (height - blockHeight) / 2 + n * size * 1.2);
        });
        if (ruled) doc.moveTo(x, y).lineTo(x, y + height).stroke();
        x += column.width;
      });
      if (ruled) {
        doc.moveTo(x, y).lineTo(x, y + height).stroke();
        if (rowLines || isHeading) {
          doc.moveTo(LEFT, y).lineTo(LEFT + width, y).stroke();
          doc.moveTo(LEFT, y + height).lineTo(LEFT + width, y + height).stroke();
        }
      }
      y += height;
    });
    if (ruled) doc.rect(LEFT, 60, width, y - 60).stroke();

    if (titleBlock) {
      // Directly under the list, with its own words.
      const top = upwards ? y : 700;
      doc.rect(LEFT, top, width, 80).stroke();
      doc.moveTo(LEFT + width / 2, top).lineTo(LEFT + width / 2, top + 80).stroke();
      put("Benämning", LEFT + 4, top + 6);
      put("Provstativ 900", LEFT + 4, top + 24);
      put("Ritningsnr", LEFT + width / 2 + 4, top + 6);
      put("R-7000", LEFT + width / 2 + 4, top + 24);
      put("Skala 1:5", LEFT + 4, top + 50);
      put("Rev A", LEFT + width / 2 + 4, top + 50);
    }
  }
  doc.end();
  await done;
  return Buffer.concat(chunks);

  function put(text: string, x: number, y: number) {
    doc.text(text, x, y, { lineBreak: false });
  }
}

export const STANDARD_COLUMNS: PartsListColumn[] = [
  { heading: "Pos.", width: 30, align: "center" },
  { heading: "Artikelnr", width: 90 },
  { heading: "Benämning", width: 200 },
  { heading: "Antal", width: 45, align: "center" },
];

export const STANDARD_ROWS = [
  ["1", "7001", "Benram svetsad", "2"],
  ["2", "7002-B", "Hyllplan 900x400", "3"],
  ["3", "7003", "Ställfot M10", "4 st"],
  ["4", "", "Skruv MC6S M8x20", "12"],
];

// Texts at given places on a blank sheet (points from the top left corner).
// `boxes` draws lines round each cell; `glyphs` draws one character at a time.
export async function textPdf(rows: { x: number; y: number; text: string; width?: number }[], options: { boxes?: number; glyphs?: boolean } = {}): Promise<Buffer> {
  const doc = new PDFDocument({ size: [1191, 842], margin: 0 });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<void>((resolve) => doc.on("end", () => resolve()));
  doc.font("Helvetica").fontSize(8).lineWidth(0.5);
  for (const { x, y, text, width } of rows) {
    if (options.boxes && width) doc.rect(x - 2, y - 5, width, options.boxes).stroke();
    let at = x;
    for (const part of options.glyphs ? [...text] : [text]) {
      if (part !== "") doc.text(part, at, y, { lineBreak: false });
      at += doc.widthOfString(part);
    }
  }
  doc.end();
  await done;
  return Buffer.concat(chunks);
}

// A table's texts for textPdf: the columns' left edges and the rows.
export function gridTexts(xs: number[], rows: string[][], options: { y?: number; rowHeight?: number } = {}) {
  const { y = 60, rowHeight = 16 } = options;
  return rows.flatMap((row, r) => row.map((text, c) => ({ x: xs[c]!, y: y + r * rowHeight, text, width: xs[c + 1] === undefined ? 40 : xs[c + 1]! - xs[c]! })));
}

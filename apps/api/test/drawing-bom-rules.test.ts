import { describe, expect, it } from "vitest";
import { readDrawingContent } from "../src/modules/article/service/drawing-bom/page-content.js";
import { mayHoldPartsList, readPartsLists } from "../src/modules/article/service/drawing-bom/table-rules.js";
import { parseBomQuantity, parseLengthMm } from "../src/modules/article/service/drawing-bom/values.js";
import { drawingPdf, gridTexts, STANDARD_COLUMNS, STANDARD_ROWS, textPdf, type DrawingPdfOptions } from "./helpers/drawing-pdf.js";

async function read(pdf: Buffer) {
  const content = await readDrawingContent(pdf, mayHoldPartsList);
  return readPartsLists(content.views).map((r) => [r.position, r.articleNumber, r.name, r.quantity]);
}
const rowsOf = async (options: DrawingPdfOptions) => read(await drawingPdf(options));

const EXPECTED = [
  ["1", "7001", "Benram svetsad", 2],
  ["2", "7002-B", "Hyllplan 900x400", 3],
  ["3", "7003", "Ställfot M10", 4],
  ["4", null, "Skruv MC6S M8x20", 12],
];

describe("the parts list on a drawing", () => {
  const standard = { columns: STANDARD_COLUMNS, rows: STANDARD_ROWS };
  const layouts: [string, Partial<DrawingPdfOptions>][] = [
    ["ruled, downwards", {}],
    ["ruled, upwards from the title block", { upwards: true }],
    ["ruled only between the columns", { rowLines: false }],
    ["ruled only between the columns, upwards", { rowLines: false, upwards: true }],
    ["without lines", { ruled: false }],
    ["without lines, upwards", { ruled: false, upwards: true }],
    ["without lines, tight", { ruled: false, rowHeight: 11 }],
    ["a page turned 90°", { rotatePage: 90 }],
    ["a page turned 180°", { rotatePage: 180 }],
    ["a page turned 270°", { rotatePage: 270 }],
    ["drawn sideways", { drawnSideways: true }],
    ["drawn sideways, upwards, page turned back", { drawnSideways: true, rotatePage: 270, upwards: true }],
    ["the same list on every sheet", { pages: 3 }],
    ["large text", { fontSize: 11, rowHeight: 22 }],
    ["small text", { fontSize: 5, rowHeight: 10 }],
    ["left-aligned headings", { centredHeadings: false, ruled: false }],
  ];
  it.each(layouts)("%s", async (_name, layout) => {
    expect(await rowsOf({ ...standard, ...layout })).toEqual(EXPECTED);
  });

  it("reads broken headings and wrapped names", async () => {
    const options: DrawingPdfOptions = {
      columns: [
        { heading: ["ITEM", "NO."], width: 34, align: "center" },
        { heading: "PART NUMBER", width: 90 },
        { heading: "DESCRIPTION", width: 120 },
        { heading: "QTY.", width: 34, align: "center" },
      ],
      rows: [
        ["1", "7001", ["Benram svetsad,", "pulverlackad svart"], "2"],
        ["2", "7002-B", "Hyllplan", "3"],
        ["3", "7003", ["Ställfot med", "gummiplatta"], "4"],
      ],
    };
    const expected = [
      ["1", "7001", "Benram svetsad, pulverlackad svart", 2],
      ["2", "7002-B", "Hyllplan", 3],
      ["3", "7003", "Ställfot med gummiplatta", 4],
    ];
    expect(await rowsOf(options)).toEqual(expected);
    expect(await rowsOf({ ...options, rowLines: false })).toEqual(expected);
    expect(await rowsOf({ ...options, upwards: true })).toEqual(expected);
  });

  it("reads the other columns, and keeps a row whose quantity is not a number", async () => {
    const content = await readDrawingContent(
      await drawingPdf({
        columns: [
          { heading: "Ant.", width: 34, align: "center" },
          { heading: "Benämning", width: 130 },
          { heading: "Ritn.nr", width: 70 },
          { heading: "Art.nr", width: 70 },
          { heading: "Längd", width: 50, align: "right" },
          { heading: "Material", width: 70 },
          { heading: "Vikt (kg)", width: 50, align: "right" },
          { heading: "Pos", width: 30, align: "center" },
        ],
        rows: [
          ["4", "Rör 40x40x2", "R-7010", "7010", "1 250", "S235", "2,95", "1"],
          ["EB", "Loctite 243", "-", "7011", "", "", "", "2"],
        ],
      }),
      mayHoldPartsList
    );
    expect(readPartsLists(content.views)).toEqual([
      { position: "1", articleNumber: "7010", otherNumbers: ["R-7010"], name: "Rör 40x40x2", quantity: 4, unit: null, lengthMm: 1250, material: "S235" },
      { position: "2", articleNumber: "7011", otherNumbers: [], name: "Loctite 243", quantity: null, unit: null, lengthMm: null, material: null },
    ]);
  });

  // The left half's quantities must never land on the right half's articles.
  const halves = [
    ["POS", "ART NR", "BENÄMNING", "ANT", "POS", "ART NR", "BENÄMNING", "ANT"],
    ["1", "7001", "Benram svetsad", "2", "3", "7003", "Ställfot", "4"],
    ["2", "7002-B", "Hyllplan 900x400", "3", "4", "7004", "Skruv", "12"],
  ];
  it.each([
    ["without lines", {}],
    ["ruled", { boxes: 16 }],
  ])("reads a list in two halves beside each other, %s", async (_name, options) => {
    const texts = gridTexts([300, 330, 400, 560, 600, 630, 700, 860], halves);
    expect(await read(await textPdf(texts, options))).toEqual([
      ["1", "7001", "Benram svetsad", 2],
      ["2", "7002-B", "Hyllplan 900x400", 3],
      ["3", "7003", "Ställfot", 4],
      ["4", "7004", "Skruv", 12],
    ]);
  });

  it.each([[300], [980]])("keeps to its own columns beside a revision table at x = %s", async (x) => {
    const list = gridTexts([600, 630, 700, 860], [["POS", "ART NR", "BENÄMNING", "ANT"], ["1", "7001", "Benram svetsad", "2"], ["2", "7002-B", "Hyllplan", "3"]]);
    const revisions = gridTexts([x, x + 40], [["REV", "BESKRIVNING"], ["A", "Första utgåva"], ["B", "Ny fot"]]);
    expect(await read(await textPdf([...list, ...revisions]))).toEqual([
      ["1", "7001", "Benram svetsad", 2],
      ["2", "7002-B", "Hyllplan", 3],
    ]);
  });

  it("reads a drawing whose text is drawn a character at a time", async () => {
    const texts = gridTexts([600, 630, 700, 900], [["POS", "ART NR", "BENÄMNING", "ANT"], ["1", "7001", "Benram svetsad", "2"], ["2", "7002-B", "Hyllplan 900x400", "3"]]);
    expect(await read(await textPdf(texts, { glyphs: true }))).toEqual([
      ["1", "7001", "Benram svetsad", 2],
      ["2", "7002-B", "Hyllplan 900x400", 3],
    ]);
  });

  it("a detail drawing's title block is no parts list", async () => {
    const texts = gridTexts([600, 660, 800, 900], [["ANTAL", "BENÄMNING", "MATERIAL", "VIKT"], ["1", "Konsol", "S355", "2,5"]], { y: 760 });
    expect(await read(await textPdf(texts))).toEqual([]);
  });

  it("finds nothing on a drawing without a parts list", async () => {
    expect(
      await rowsOf({
        columns: [
          { heading: "Rev", width: 30 },
          { heading: "Beskrivning", width: 160 },
          { heading: "Datum", width: 70 },
        ],
        rows: [["A", "Första utgåva", "2026-01-10"]],
      })
    ).toEqual([]);
  });
});

describe("the values in the cells", () => {
  it.each([
    ["2", 2, null],
    ["2 st", 2, "st"],
    ["4x", 4, "st"],
    ["x 4", 4, null],
    ["1,5 m", 1.5, "m"],
    ["1 250", 1250, null],
    ["12 PCS.", 12, "st"],
  ])("quantity %s", (text, quantity, unit) => {
    expect(parseBomQuantity(text)).toEqual({ quantity, unit });
  });
  it.each(["", "-", "0", "EB", "A/R", "2-4", "M8x20"])("no quantity in %j", (text) => {
    expect(parseBomQuantity(text)).toBeNull();
  });
  it("lengths in millimetres", () => {
    expect(["1250", "1 250 mm", "L=1250", "1,25 m", "-", "ca 3"].map(parseLengthMm)).toEqual([1250, 1250, 1250, 1250, null, null]);
  });
});

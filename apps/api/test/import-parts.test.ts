import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { IMPORT_COMMIT_ORDER, IMPORT_MAX_ROWS, MAX_IMPORT_BATCH_FILES, type ImportEntity } from "@navet/shared";
import { MAX_XLSX_UNPACKED_BYTES, UnreadableImportFileError, ZipImportFileError } from "../src/modules/import/service/csv.js";
import { detectImportEntity } from "../src/modules/import/service/detect.js";
import { IMPORT_FIELD_HELP } from "../src/modules/import/service/field-help.js";
import { NOT_RECOGNISED, assertImportPartsFit, limitedName, readImportParts, sheetPartName } from "../src/modules/import/service/import-parts.js";
import {
  INSTRUCTIONS_SHEET,
  buildImportTemplate,
  buildImportTemplateBookWorkbook,
  importSheetName,
  renderImportTemplates,
} from "../src/modules/import/service/import-template.js";
import { createImportService } from "../src/modules/import/service/import.service.js";
import type { ImportRepository } from "../src/modules/import/repository/import.repository.js";
import { buildZip, writeXlsx, type XlsxSheet } from "../src/modules/system/service/xlsx-writer.js";

// What an upload holds (steg 3): a workbook's sheets, a .zip's files, the
// template workbook — and what is left out, with the reason.

// Only reads the file: no repository behind it.
const imports = createImportService({} as ImportRepository);

const book = (sheets: Record<string, string[][]>) =>
  writeXlsx({ commentAuthor: "gawd", sheets: Object.entries(sheets).map(([name, rows]): XlsxSheet => ({ name, columnWidths: [], rows })) });
const csv = (text: string) => Buffer.from(text, "utf8");
const CUSTOMERS = "Kundnummer;Namn;Organisationsnummer\n5001;Verkstadskunden;556000-0000\n";
const UNITS = [["Enhetskod", "Benämning"], ["st", "Styck"]];

interface RawEntry {
  name: Buffer;
  data: Buffer;
  flags?: number;
  method?: number;
  /** What the directory claims, when it lies. */
  size?: number;
}
// A zip as other programs write it: flags, code page and sizes by hand.
function rawZip(entries: RawEntry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const { name, data, flags = 0, method = 8, size = data.length } of entries) {
    const packed = method === 8 ? deflateRawSync(data) : data;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, packed);
    centrals.push(central, name);
    offset += 30 + name.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

describe("a workbook", () => {
  it("is one file per filled sheet, whatever the order; Instruktioner and empty sheets are passed over", async () => {
    const upload = await imports.detect(
      book({ [INSTRUCTIONS_SHEET]: [["Så gör du"], ["Rad"]], Kunder: [["Kundnummer", "Namn"], ["5001", "Verkstadskunden"]], Speditörer: [["Speditörskod", "Benämning"]], Enheter: UNITS }),
      "grunddata.xlsx"
    );
    expect(upload.files.map((file) => [file.name, file.detectedEntity, file.rows.length])).toEqual([
      ["grunddata – Kunder.xlsx", "customers", 1],
      ["grunddata – Enheter.xlsx", "units", 1],
    ]);
    expect(upload.ignored).toEqual([]);
  });

  it("with one filled sheet keeps the file's own name", async () => {
    const upload = await imports.detect(book({ Enheter: UNITS, Speditörer: [["Speditörskod", "Benämning"]] }), "enheter.xlsx");
    expect(upload.files.map((file) => [file.name, file.detectedEntity])).toEqual([["enheter.xlsx", "units"]]);
  });

  it("keeps a first sheet nobody knows (its type is chosen by hand) and names the others that are left out", async () => {
    const upload = await imports.detect(book({ Blad1: [["Datum", "Belopp"], ["2026-01-01", "1"]], Blad2: [["Datum"], ["2026-01-01"]], Blad3: UNITS }), "bok.xlsx");
    expect(upload.files.map((file) => [file.name, file.detectedEntity])).toEqual([
      ["bok – Blad1.xlsx", null],
      ["bok – Blad3.xlsx", "units"],
    ]);
    expect(upload.ignored).toEqual([{ name: "bok – Blad2.xlsx", reason: NOT_RECOGNISED }]);
  });

  it("a sheet with too many rows is left out with the reason, the others are read", async () => {
    const many = [["Speditörskod", "Benämning"], ...Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, i) => [`S${i}`, "x"])];
    const upload = await imports.detect(book({ Enheter: UNITS, Speditörer: many }), "bok.xlsx");
    expect(upload.files.map((file) => file.detectedEntity)).toEqual(["units"]);
    expect(upload.ignored).toEqual([{ name: "bok – Speditörer.xlsx", reason: expect.stringMatching(/200\s000 rader/) }]);
  });

  it("the sheet's name tells apart what the headings cannot, and never overrules them", async () => {
    // "Kod; Namn; Beskrivning" is how a produktionsgrupp is known.
    const plain = [["Kod", "Benämning"], ["ZX1", "Ett"]];
    const upload = await imports.detect(book({ Leveransvillkor: plain, Speditörer: plain, "Speditörer (2)": plain, Kunder: UNITS }), "bok.xlsx");
    expect(upload.files.map((file) => file.detectedEntity)).toEqual(["deliveryTerms", "carriers", "carriers", "units"]);
  });
});

describe("the template workbook", () => {
  const entities = [...IMPORT_COMMIT_ORDER];

  it("has the instructions and one sheet per type, named within Excel's 31 characters and all different", () => {
    const names = buildImportTemplateBookWorkbook(entities).sheets.map((sheet) => sheet.name);
    expect(names).toEqual([INSTRUCTIONS_SHEET, ...entities.map((entity) => importSheetName(entity))]);
    expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(names.length);
    for (const entity of entities) expect(importSheetName(entity, 99).length, entity).toBeLessThanOrEqual(31);
  });

  it("filled in on three sheets gives those three files, each with every column", async () => {
    const chosen: ImportEntity[] = ["units", "customers", "articles"];
    const workbook = buildImportTemplateBookWorkbook(entities);
    for (const entity of chosen) {
      workbook.sheets.find((sheet) => sheet.name === importSheetName(entity))!.rows[1] = IMPORT_FIELD_HELP[entity].map((help) => help.example);
    }
    const upload = await imports.detect(writeXlsx(workbook, { deflate: true }), "importmallar.xlsx");
    expect(upload.ignored).toEqual([]);
    expect(upload.files.map((file) => file.detectedEntity)).toEqual(entities.filter((entity) => chosen.includes(entity)));
    for (const file of upload.files) {
      expect(Object.values(file.suggestedMapping)).toEqual(IMPORT_FIELD_HELP[file.detectedEntity!].map((help) => help.field));
    }
  });

  it("is one type's own template when only one is asked for", () => {
    const one = renderImportTemplates(["units"]);
    expect(one.filename).toBe("importmall-enhetsregister.xlsx");
    expect(one.content.equals(buildImportTemplate("units"))).toBe(true);
    expect(renderImportTemplates(["units", "carriers"]).filename).toBe("importmallar.xlsx");
  });
});

describe("a .zip", () => {
  it("is every file in it, under its own name", async () => {
    const upload = await imports.detect(
      buildZip([
        { name: "export/kunder.csv", data: csv(CUSTOMERS) },
        { name: "export/bok.xlsx", data: book({ Enheter: UNITS, Speditörer: [["Speditörskod", "Benämning"], ["ZX", "ZX"]] }) },
        { name: "läs mig.pdf", data: csv("%PDF") },
        { name: "inuti.zip", data: buildZip([{ name: "a.csv", data: csv(CUSTOMERS) }]) },
        { name: "__MACOSX/export/._kunder.csv", data: csv("x") },
        { name: "export/tom.csv", data: csv("") },
        // Headings alone: an export of an empty register.
        { name: "export/leverantorer.csv", data: csv("Leverantörsnummer;Namn\n") },
      ]),
      "allt.zip"
    );
    expect(upload.files.map((file) => [file.name, file.detectedEntity])).toEqual([
      ["kunder.csv", "customers"],
      ["bok – Enheter.xlsx", "units"],
      ["bok – Speditörer.xlsx", "carriers"],
    ]);
    expect(upload.ignored.map((part) => part.name)).toEqual(["läs mig.pdf", "inuti.zip", "tom.csv"]);
    expect(upload.ignored[1]!.reason).toContain("packa upp den först");
  });

  it("shows the folder when two files have the same name", async () => {
    const { parts } = await readImportParts(
      buildZip([
        { name: "kund/Övrigt.csv", data: csv(CUSTOMERS) },
        { name: "leverantör/Övrigt.csv", data: csv("Leverantörsnummer;Namn\n9001;Stål AB\n") },
      ]),
      "allt.zip"
    );
    expect(parts.map((part) => part.name)).toEqual(["kund/Övrigt.csv", "leverantör/Övrigt.csv"]);
  });

  it("reads Swedish names from Windows' code page, from unflagged UTF-8 and from flagged", async () => {
    const zip = rawZip([
      { name: Buffer.from([0x99, 0x76, 0x72, 0x69, 0x67, 0x74, 0x20, 0x86, 0x84, 0x94, 0x2e, 0x63, 0x73, 0x76]), data: csv(CUSTOMERS) },
      { name: Buffer.from("åäö.csv", "utf8"), data: csv(CUSTOMERS) },
      { name: Buffer.from("ÅÄÖ.csv", "utf8"), data: csv(CUSTOMERS), flags: 0x0800 },
    ]);
    expect((await readImportParts(zip, "a.zip")).parts.map((part) => part.name)).toEqual(["Övrigt åäö.csv", "åäö.csv", "ÅÄÖ.csv"]);
  });

  it("names a file with a password, one packed in another way and one that is damaged", async () => {
    const zip = rawZip([
      { name: csv("kunder.csv"), data: csv(CUSTOMERS) },
      { name: csv("hemlig.csv"), data: csv(CUSTOMERS), flags: 1 },
      { name: csv("bzip.csv"), data: csv(CUSTOMERS), method: 12 },
      // The directory says less than it unpacks to: how a bomb hides.
      { name: csv("bomb.csv"), data: Buffer.alloc(5_000_000), size: 100 },
    ]);
    const upload = await imports.detect(zip, "a.zip");
    expect(upload.files.map((file) => file.name)).toEqual(["kunder.csv"]);
    expect(upload.ignored).toEqual([
      { name: "hemlig.csv", reason: "Filen är skyddad med lösenord" },
      { name: "bzip.csv", reason: "Filen gick inte att packa upp" },
      { name: "bomb.csv", reason: "Filen gick inte att packa upp" },
    ]);
  });

  it("is refused when it holds nothing to read, too many files or too much", async () => {
    const refused = (zip: Buffer) => expect(imports.detect(zip, "a.zip")).rejects;
    await refused(buildZip([{ name: "a.pdf", data: csv("x") }])).toThrow(ZipImportFileError);
    await refused(rawZip([{ name: csv("a.csv"), data: csv(CUSTOMERS), flags: 1 }])).toThrow("Ingen fil i zip-filen gick att läsa — a.csv: Filen är skyddad med lösenord");
    const many = Array.from({ length: MAX_IMPORT_BATCH_FILES + 1 }, (_, i) => ({ name: `${i}.csv`, data: csv(CUSTOMERS) }));
    await refused(buildZip(many)).toThrow(`innehåller ${MAX_IMPORT_BATCH_FILES + 1} filer`);
    expect((await imports.detect(buildZip(many.slice(1)), "a.zip")).files.length).toBe(MAX_IMPORT_BATCH_FILES);
    await refused(rawZip([{ name: csv("a.csv"), data: csv(CUSTOMERS), size: MAX_XLSX_UNPACKED_BYTES + 1 }])).toThrow("för stor uppackad");
    // An OpenDocument sheet is a zip too, and no zip of import files.
    await refused(buildZip([{ name: "mimetype", data: csv("application/vnd.oasis") }, { name: "content.xml", data: csv("<x/>") }])).toThrow(UnreadableImportFileError);
  });
});

describe("what one upload may hold", () => {
  const table = (rows: number, cell = "x") => ({ headers: ["A"], rows: Array.from({ length: rows }, () => [cell]) });
  it("is bounded in tables and in text, also for a workbook, with what to do about it", async () => {
    expect(() => assertImportPartsFit(Array.from({ length: MAX_IMPORT_BATCH_FILES }, () => table(1)))).not.toThrow();
    expect(() => assertImportPartsFit([table(10, "å".repeat(10))], 280)).not.toThrow();
    expect(() => assertImportPartsFit([table(10, "å".repeat(10)), table(10, "å".repeat(10))], 280)).toThrow(/dela upp den/);
    const many = book(Object.fromEntries(Array.from({ length: MAX_IMPORT_BATCH_FILES + 1 }, (_, i) => [`Blad ${i + 1}`, UNITS])));
    await expect(imports.detect(many, "stor.xlsx")).rejects.toThrow(/61 blad .* högst 60 .* Dela upp den/);
  });
});

describe("the names shown", () => {
  it("are cut before the extension, within what the log holds", () => {
    const long = `${"å".repeat(300)}.xlsx`;
    expect(limitedName(long)).toHaveLength(255);
    expect(limitedName(long).endsWith("å.xlsx")).toBe(true);
    expect(sheetPartName(long, "Kunder")).toHaveLength(255);
    expect(sheetPartName(long, "Kunder").endsWith("å – Kunder.xlsx")).toBe(true);
    expect(sheetPartName("bok", "Kunder")).toBe("bok – Kunder");
  });
});

describe("recognising the registers by their headings alone", () => {
  it("knows every template, and a file of just a register's code and name", () => {
    for (const entity of IMPORT_COMMIT_ORDER) expect(detectImportEntity(IMPORT_FIELD_HELP[entity].map((help) => help.header)), entity).toBe(entity);
    const pairs: [string[], ImportEntity][] = [
      [["Enhetskod", "Benämning"], "units"],
      [["Artikelkod", "Benämning"], "articleCodes"],
      [["Varugruppskod", "Benämning"], "articleGroups"],
      [["Speditörskod", "Benämning"], "carriers"],
      [["Anställningsnummer", "Namn"], "employees"],
      [["Projektkod", "Namn", "Kundnummer"], "projects"],
      [["Benämning", "Materialnummer"], "materials"],
    ];
    for (const [headers, entity] of pairs) expect(detectImportEntity(headers), headers.join("; ")).toBe(entity);
  });

  // A project file names a customer and a name: read as a customer file it
  // would rename the customers.
  it("never takes a project file with a column of the user's own for a customer file", async () => {
    const headers = [...IMPORT_FIELD_HELP.projects.map((help) => help.header), "Egen anteckning"];
    expect(headers).toContain("Kundnummer");
    expect(detectImportEntity(headers)).toBeNull();
    expect(detectImportEntity(["Projektkod", "Namn", "Kundnummer", "Min kolumn"])).toBeNull();
    const rows = [headers, headers.map((_, i) => `v${i}`)];
    // The export's own sheet says what it is; a .csv is asked about.
    const sheet = await imports.detect(book({ Projekt: rows, Enheter: UNITS }), "bok.xlsx");
    expect(sheet.files.map((file) => file.detectedEntity)).toEqual(["projects", "units"]);
    const alone = await imports.detect(csv(rows.map((row) => row.join(";")).join("\n")), "projekt.csv");
    expect(alone.files.map((file) => file.detectedEntity)).toEqual([null]);
    // A customer list that happens to carry a project is still that.
    expect(detectImportEntity(["Kundnummer", "Namn", "Organisationsnummer", "Adress", "Postnummer", "Projektkod"])).toBe("customers");
  });

  it("a sheet's name needs its type's required columns", async () => {
    const read = async (sheet: string, headers: string[]) =>
      (await imports.detect(book({ [sheet]: [headers, headers.map(() => "1")], Enheter: UNITS }), "bok.xlsx")).files[0]!.detectedEntity;
    expect(await read("Projekt", ["Kundnummer", "Namn"])).toBe("customers");
    expect(await read("Artiklar", ["Leverantörsnummer", "Aktiv"])).toBe("suppliers");
    expect(await read("Struktur", ["Enhetskod", "Benämning"])).toBe("units");
  });

  it("leaves what is something else alone", () => {
    // "Artikelkod" is another system's article number, "Projektkod" a column on an order list.
    expect(detectImportEntity(["Artikelkod", "Benämning", "Pris", "Saldo"])).toBeNull();
    expect(detectImportEntity(["Projektkod", "Namn", "Belopp"])).toBeNull();
    expect(detectImportEntity(["Artikelnummer", "Benämning", "Materialnummer"])).toBe("articles");
    expect(detectImportEntity(["Kundnummer", "Namn", "Postort", "Projektkod"])).toBe("customers");
    expect(detectImportEntity(["Kod", "Benämning"])).toBeNull();
  });
});

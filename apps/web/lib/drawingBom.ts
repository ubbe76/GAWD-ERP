import { formatQuantity, round4 } from "./format";
import { toUnitQuantity } from "./units";
import type { ArticleType } from "./types";

// Läs in från ritning (Beredning): the parts list read off a drawing as an
// editable list. Pure — what a row starts as, what it lacks and what is sent.
// The types mirror packages/shared/src/drawing-bom.ts. Tested from
// apps/api/test/drawing-bom-web.test.ts.

export type DrawingBomOutcome = "rows" | "no_table" | "no_text" | "unreadable" | "image";
export type DrawingBomSuggestionVia = "format" | "drawing" | "supplier" | "customer" | "name";

export interface DrawingBomUnit {
  // "" = the base unit.
  unitId: string;
  code: string;
  factor: number;
}
export interface DrawingBomArticle {
  id: string;
  articleNumber: string;
  name: string;
  type: ArticleType;
  active: boolean;
  units: DrawingBomUnit[];
}
export interface DrawingBomRow {
  position: string | null;
  articleNumber: string | null;
  name: string | null;
  quantity: number | null;
  unit: string | null;
  lengthMm: number | null;
  material: string | null;
  uncertain: boolean;
  article: DrawingBomArticle | null;
  suggestion: { article: DrawingBomArticle; via: DrawingBomSuggestionVia } | null;
  self: boolean;
  partOf: string | null;
}
export interface DrawingBomProposal {
  engine: "rules" | "ai";
  outcome: DrawingBomOutcome;
  rows: DrawingBomRow[];
  aiAvailable: boolean;
  aiError: string | null;
  aiModel: string | null;
}

export const SUGGESTION_TEXT: Record<DrawingBomSuggestionVia, string> = {
  format: "samma nummer med andra skiljetecken",
  drawing: "samma ritningsnummer",
  supplier: "en leverantörs artikelnummer",
  customer: "en kunds artikelnummer",
  name: "samma benämning",
};

// Why the rules gave no rows.
export const OUTCOME_TEXT: Record<Exclude<DrawingBomOutcome, "rows">, string> = {
  no_table: "Hittade ingen stycklista på ritningen. gawd letar efter en tabell med en kolumn för antal och en för artikelnummer eller benämning.",
  no_text: "Ritningen har ingen text att läsa. Den är inskannad, eller så är texten sparad som linjer.",
  unreadable: "PDF:en gick inte att läsa.",
  image: "Ritningen är en bild, och en bild går bara att läsa med AI-tolkning.",
};

// A row in the review list. `kind`: an article in the register, a new one, or
// not decided yet (there is a suggestion to take or leave).
export interface DraftRow {
  id: string;
  printed: DrawingBomRow;
  include: boolean;
  position: string;
  kind: "article" | "new" | "undecided";
  article: DrawingBomArticle | null;
  newNumber: string;
  newName: string;
  newType: ArticleType;
  // "" = st.
  newUnitId: string;
  quantity: string;
  // The user has typed a quantity: it is never replaced.
  quantityTouched: boolean;
  unitId: string;
}

export interface RegisterUnit {
  id: string;
  code: string;
}
interface StructureRow {
  id: string;
  componentArticleId: string;
  position: string | null;
  quantity: string;
  unitFactor: string | null;
  unitCode: string;
}

// --- Antal och enhet ---

const LENGTHS: Record<string, number> = { mm: 0.001, cm: 0.01, dm: 0.1, m: 1, meter: 1, km: 1000 };
const MASSES: Record<string, number> = { g: 0.001, gram: 0.001, hg: 0.1, kg: 1, ton: 1000 };
const PIECES = new Set(["st", "stk", "styck", "pcs", "pc"]);
const family = (code: string) => [LENGTHS, MASSES].find((units) => units[code] !== undefined) ?? null;
const sv = (value: number) => value.toLocaleString("sv-SE", { maximumFractionDigits: 4 });

export interface ProposedQuantity {
  quantity: string;
  unitId: string;
  // How the quantity was worked out, or why it should be looked at.
  note: string | null;
  warn: boolean;
}

// The printed quantity in one of the article's units: the printed unit when
// the article has it, converted between lengths and between weights, and
// pieces of a cut length as metres (4 st × 1 250 mm = 5 m). Otherwise the
// figure stands as printed in the base unit, with a warning.
export function proposedQuantity(printed: Pick<DrawingBomRow, "quantity" | "unit" | "lengthMm">, units: DrawingBomUnit[]): ProposedQuantity {
  const base = units[0]!;
  if (printed.quantity === null) return { quantity: "", unitId: base.unitId, note: null, warn: false };
  const quantity = printed.quantity;
  const as = (unit: DrawingBomUnit, value: number, note: string | null = null, warn = false) => ({ quantity: String(round4(value)), unitId: unit.unitId, note, warn });
  const code = (unit: DrawingBomUnit) => unit.code.toLowerCase();

  if (printed.unit !== null && printed.unit !== "st") {
    const same = units.find((unit) => code(unit) === printed.unit);
    if (same) return as(same, quantity);
    const measure = family(printed.unit);
    const other = measure && units.find((unit) => measure[code(unit)] !== undefined);
    if (measure && other) {
      const value = (quantity * measure[printed.unit]!) / measure[code(other)]!;
      if (round4(value) > 0) return as(other, value, `${sv(quantity)} ${printed.unit} på ritningen`);
    }
    return as(base, quantity, `Ritningen anger ${sv(quantity)} ${printed.unit}, artikelns enhet är ${base.code}. Kontrollera antalet.`, true);
  }
  const pieces = units.find((unit) => PIECES.has(code(unit)));
  if (pieces) return as(pieces, quantity);
  const length = units.find((unit) => LENGTHS[code(unit)] !== undefined);
  if (printed.lengthMm !== null && length) {
    const value = (quantity * printed.lengthMm * LENGTHS.mm!) / LENGTHS[code(length)]!;
    if (round4(value) > 0) return as(length, value, `${sv(quantity)} st × ${sv(printed.lengthMm)} mm`);
  }
  return as(base, quantity, `Ritningen anger ${sv(quantity)} st, artikelns enhet är ${base.code}. Kontrollera antalet.`, true);
}

// --- Vad en rad börjar som ---

// The structure's row that each list row already has a match in: the same
// article, first on the same Pos., then in order. One structure row answers
// for one list row, so a part on two positions is two. A suggested article
// counts only on the same Pos. — that is the same drawing read again.
export function existingRows(rows: DraftRow[], bom: StructureRow[]): Map<string, StructureRow> {
  const free = new Set(bom);
  const found = new Map<string, StructureRow>();
  for (const samePosition of [true, false]) {
    for (const row of rows) {
      const position = row.position.trim();
      const suggested = samePosition && position !== "" && row.kind === "undecided" ? row.printed.suggestion?.article : undefined;
      const article = row.kind === "article" ? row.article : suggested;
      if (!article || found.has(row.id)) continue;
      const match = [...free].find((b) => b.componentArticleId === article.id && (!samePosition || (b.position ?? "") === position));
      if (match) {
        found.set(row.id, match);
        free.delete(match);
      }
    }
  }
  return found;
}

export function draftRows(printed: DrawingBomRow[], bom: StructureRow[], registerUnits: RegisterUnit[]): DraftRow[] {
  const rows = printed.map((row, index): DraftRow => {
    const kind = row.article ? "article" : row.suggestion ? "undecided" : "new";
    const quantity = row.article ? proposedQuantity(row, row.article.units) : { quantity: row.quantity === null ? "" : String(row.quantity), unitId: "" };
    return {
      id: String(index),
      printed: row,
      include: !row.self && row.partOf === null,
      position: row.position ?? "",
      kind,
      article: row.article,
      newNumber: row.articleNumber ?? "",
      newName: row.name ?? row.articleNumber ?? "",
      newType: "purchased",
      newUnitId: newUnitFor(row, registerUnits),
      quantity: quantity.quantity,
      quantityTouched: false,
      unitId: quantity.unitId,
    };
  });
  // A part the structure already has is not added once more.
  const existing = existingRows(rows, bom);
  return rows.map((row) => (existing.has(row.id) ? { ...row, include: false } : row));
}

function newUnitFor(row: DrawingBomRow, registerUnits: RegisterUnit[]): string {
  if (row.unit === null || row.unit === "st") return "";
  return registerUnits.find((unit) => unit.code.toLowerCase() === row.unit)?.id ?? "";
}

// The row with another article: its unit, and the quantity worked out again
// unless the user has typed one.
export function withArticle(row: DraftRow, article: DrawingBomArticle): DraftRow {
  const proposed = proposedQuantity(row.printed, article.units);
  return {
    ...row,
    kind: "article",
    article,
    include: true,
    unitId: proposed.unitId,
    quantity: row.quantityTouched ? row.quantity : proposed.quantity,
  };
}

// The picked article's other units have arrived. Nothing the user has done
// in the meantime is undone.
export function withLoadedUnits(row: DraftRow, articleId: string, more: DrawingBomUnit[]): DraftRow {
  if (row.kind !== "article" || row.article?.id !== articleId || more.length === 0) return row;
  const article = { ...row.article, units: [row.article.units[0]!, ...more] };
  return row.quantityTouched ? { ...row, article } : { ...withArticle(row, article), include: row.include };
}

export function asNew(row: DraftRow): DraftRow {
  return {
    ...row,
    kind: "new",
    article: null,
    include: true,
    unitId: "",
    quantity: row.quantityTouched || row.printed.quantity === null ? row.quantity : String(row.printed.quantity),
  };
}

// Back from a new article: the drawing's own match or suggestion, else an
// article to choose.
export function asExisting(row: DraftRow): DraftRow {
  if (row.printed.article) return withArticle(row, row.printed.article);
  return { ...row, kind: row.printed.suggestion ? "undecided" : "article", article: null };
}

// --- Vad raden säger ---

// Where the row's article stands: already in the structure, in the register,
// a new one, or not chosen yet. Every row has exactly one (the user's wish
// 2026-12-24: tell them apart at a glance), as a mark in the same place, and
// the line above the list counts the same marks.
export type RowStatusKind = "structure" | "register" | "new" | "choose";
export interface RowStatus {
  kind: RowStatusKind;
  label: string;
  // StatusPill's colour: green = finns, blue = blir till, red = saknas, and
  // yellow for a part about to be added to the structure once more.
  tone: "running" | "done" | "stopped" | "delayed" | "draft";
  // A dot and plain text: nothing to look at (web-theme.md).
  quiet: boolean;
}

export function rowStatus(row: DraftRow, existing: StructureRow | undefined): RowStatus {
  if (existing) {
    const quantity = `${formatQuantity(toUnitQuantity(Number(existing.quantity), existing.unitFactor))} ${existing.unitCode}`;
    return { kind: "structure", label: `Redan i strukturen med ${quantity}`, tone: row.include ? "delayed" : "draft", quiet: !row.include };
  }
  if (row.kind === "new") return { kind: "new", label: "Ny artikel", tone: "done", quiet: !row.include };
  if (row.kind === "article" && row.article) return { kind: "register", label: "Finns i registret", tone: "running", quiet: true };
  return { kind: "choose", label: "Välj artikel", tone: row.include ? "stopped" : "draft", quiet: !row.include };
}

const SUMMARY: Record<RowStatusKind, Pick<RowStatus, "tone" | "quiet"> & { one: string; many: string }> = {
  structure: { tone: "draft", quiet: true, one: "redan i strukturen", many: "redan i strukturen" },
  register: { tone: "running", quiet: true, one: "finns i registret", many: "finns i registret" },
  new: { tone: "done", quiet: false, one: "ny artikel", many: "nya artiklar" },
  choose: { tone: "stopped", quiet: false, one: "att välja artikel för", many: "att välja artikel för" },
};

// The line above the list: how many rows of each kind, as the list stands
// now. The article's own row is none of them.
export function statusSummary(rows: DraftRow[], existing: Map<string, StructureRow>): RowStatus[] {
  const kinds = rows.filter((row) => !row.printed.self).map((row) => rowStatus(row, existing.get(row.id)).kind);
  return (Object.keys(SUMMARY) as RowStatusKind[]).flatMap((kind) => {
    const n = kinds.filter((k) => k === kind).length;
    const { one, many, tone, quiet } = SUMMARY[kind];
    return n > 0 ? [{ kind, label: `${n} ${n === 1 ? one : many}`, tone, quiet }] : [];
  });
}

export interface RowNote {
  text: string;
  warn: boolean;
}

export function rowNotes(row: DraftRow): RowNote[] {
  const notes: RowNote[] = [];
  const { printed } = row;
  if (printed.partOf !== null) notes.push({ text: `Ingår i pos. ${printed.partOf}, som redan är med på listan.`, warn: false });
  if (row.kind === "article" && row.article) {
    if (!row.article.active) notes.push({ text: "Artikeln är inaktiv.", warn: true });
    // Only while the row still shows what was worked out.
    const proposed = proposedQuantity(printed, row.article.units);
    if (proposed.note && row.quantity === proposed.quantity && row.unitId === proposed.unitId) notes.push({ text: proposed.note, warn: proposed.warn });
  }
  if (row.kind === "new" && row.newUnitId === "" && printed.unit !== null && printed.unit !== "st") {
    notes.push({ text: `Ritningen anger enheten ${printed.unit}.`, warn: true });
  }
  if (printed.uncertain) notes.push({ text: "Osäker läsning. Jämför med ritningen.", warn: true });
  return notes;
}

export interface RowProblem {
  field: "article" | "quantity";
  text: string;
}

// What the row lacks before it can be saved, or null. A row that is not
// ticked lacks nothing.
export function rowProblem(row: DraftRow): RowProblem | null {
  if (!row.include) return null;
  if (row.kind === "undecided") return { field: "article", text: "Välj artikel, eller skapa en ny." };
  if (row.kind === "article" && !row.article) return { field: "article", text: "Välj artikel." };
  if (row.kind === "new" && row.newName.trim() === "") return { field: "article", text: "Fyll i benämning." };
  if (row.quantity.trim() === "" || !(Number(row.quantity) >= 0.0001)) return { field: "quantity", text: "Fyll i antal." };
  return null;
}

export function draftSummary(rows: DraftRow[]): { rows: number; newArticles: number; problems: number } {
  const included = rows.filter((row) => row.include);
  const created = included.filter((row) => row.kind === "new");
  const numbers = new Set(created.flatMap((row) => row.newNumber.trim() || []));
  return {
    rows: included.length,
    // The same number on two rows is one article.
    newArticles: numbers.size + created.filter((row) => row.newNumber.trim() === "").length,
    problems: included.filter((row) => rowProblem(row) !== null).length,
  };
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const readText = (rows: DraftRow[]): string => `${count(rows.length, "rad läst", "rader lästa")}:`;

export function submitLabel(summary: { rows: number; newArticles: number }): string {
  if (summary.rows === 0) return "Lägg till";
  const created = summary.newArticles > 0 ? ` och skapa ${count(summary.newArticles, "ny artikel", "nya artiklar")}` : "";
  return `Lägg till ${count(summary.rows, "rad", "rader")}${created}`;
}

export function draftBody(rows: DraftRow[]) {
  return {
    rows: rows
      .filter((row) => row.include)
      .map((row) => ({
        ...(row.kind === "new"
          ? { newArticle: { articleNumber: row.newNumber.trim() || null, name: row.newName.trim(), type: row.newType, unitId: row.newUnitId || null } }
          : { componentArticleId: row.article!.id, unitId: row.unitId || null }),
        quantity: Number(row.quantity),
        position: row.position.trim(),
      })),
  };
}

export function addedText(added: number, created: string[]): string {
  const rows = added === 1 ? "1 rad lades till från ritningen." : `${added} rader lades till från ritningen.`;
  if (created.length === 0) return rows;
  return `${rows} ${created.length === 1 ? "En ny artikel skapades" : `${created.length} nya artiklar skapades`}: ${created.join(", ")}.`;
}

// --- Vilken fil ---

interface DrawingFile {
  id: string;
  contentType: string;
  drawingRevisionId?: string | null;
  revisionActive?: boolean | null;
  createdAt: string;
}

// The files a parts list can be read from, the likeliest first: the drawings'
// active revisions, then loose files, a PDF before a picture, the newest
// first. A DXF and an older revision's file are left out.
export function partsListFiles<T extends DrawingFile>(files: T[]): T[] {
  const rank = (file: T) => (file.drawingRevisionId ? 0 : 2) + (file.contentType === "application/pdf" ? 0 : 1);
  return files
    .filter((file) => ["application/pdf", "image/jpeg", "image/png"].includes(file.contentType) && !(file.drawingRevisionId && file.revisionActive === false))
    .sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt));
}

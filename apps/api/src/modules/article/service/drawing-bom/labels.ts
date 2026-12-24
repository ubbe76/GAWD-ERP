// Stycklistan på ritningen — what its column headings are called, in
// Swedish, English and the German a customer's drawing may carry. Pure.

export type BomField = "position" | "articleNumber" | "name" | "quantity" | "unit" | "length" | "material" | "other";

export interface BomLabel {
  field: BomField;
  // Several columns can hold a number (Artikelnr and Ritningsnr): the lowest
  // rank is the row's article number, the others are looked up as well.
  rank: number;
}

const LABELS: { field: BomField; rank?: number; words: string[] }[] = [
  {
    field: "position",
    words: ["pos", "pos nr", "posnr", "pos no", "position", "positionsnr", "item", "item no", "item nr", "item number", "itemno", "nr", "no", "#", "littera", "litt", "balloon", "find no"],
  },
  {
    field: "articleNumber",
    rank: 0,
    words: ["artikelnummer", "artikelnr", "artikel nr", "artikel no", "artikel", "art nr", "artnr", "art no", "art", "article number", "article no", "article", "part number", "part no", "part nr", "partnumber", "partno", "pn", "p/n", "item code", "stock number", "stock no", "artikelnummer/part no", "sachnummer", "sach nr", "teilenummer", "teile nr"],
  },
  {
    field: "articleNumber",
    rank: 1,
    words: ["detaljnummer", "detaljnr", "detalj nr", "det nr", "ritningsnummer", "ritningsnr", "ritning", "ritn nr", "ritnnr", "ritn", "drawing number", "drawing no", "drawing", "dwg no", "dwg", "dwg nr", "file name", "filnamn", "zeichnungsnummer", "zeichnungs nr", "beteckning"],
  },
  {
    field: "name",
    words: ["benämning", "benamning", "beskrivning", "namn", "name", "part name", "description", "descr", "desc", "title", "titel", "detalj", "detaljbenämning", "part", "benennung", "bezeichnung", "component", "komponent", "designation"],
  },
  {
    field: "quantity",
    words: ["antal", "ant", "antal st", "antal/st", "ant st", "st", "stk", "kvantitet", "kvant", "mängd", "qty", "quantity", "quant", "no off", "no of", "pcs", "menge", "stück", "anzahl"],
  },
  { field: "unit", words: ["enhet", "enh", "unit", "units", "uom", "einheit"] },
  { field: "length", words: ["längd", "langd", "length", "len", "kaplängd", "cut length", "länge"] },
  { field: "material", words: ["material", "mtrl", "matr", "matrl", "mat", "werkstoff", "kvalitet"] },
  {
    field: "other",
    words: ["vikt", "weight", "mass", "massa", "anm", "anmärkning", "anmärkningar", "remark", "remarks", "note", "notes", "kommentar", "dimension", "dim", "dimensioner", "standard", "norm", "finish", "ytbehandling", "rev", "revision", "tjocklek", "thickness", "leverantör", "vendor", "supplier", "gewicht", "bemerkung", "yta", "area"],
  },
];

const BY_WORD = new Map<string, BomLabel>();
for (const { field, rank, words } of LABELS) {
  for (const word of words) if (!BY_WORD.has(word)) BY_WORD.set(word, { field, rank: rank ?? 0 });
}

// A heading in one form: lower case, without "(st)", dots, colons and
// repeated spaces.
function normalized(text: string): string {
  return text
    .toLowerCase()
    .replace(/[([][^)\]]*[)\]]/g, " ")
    .replace(/[.:_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function bomLabel(text: string): BomLabel | null {
  return BY_WORD.get(normalized(text)) ?? null;
}

// The pieces of the headings above: a narrow column breaks "ITEM NO." and
// "PART NUMBER" over two lines.
const FRAGMENTS = new Set([...BY_WORD.keys()].flatMap((word) => word.split(" ")));

export function isHeadingWord(text: string): boolean {
  const words = normalized(text).split(" ");
  return words.every((word) => word !== "" && FRAGMENTS.has(word));
}

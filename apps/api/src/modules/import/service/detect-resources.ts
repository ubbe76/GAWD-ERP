// The resource page's three files in the multi-file import: resurser
// (workCenters), legoresurser (legoWorkCenters) and produktionsgrupper
// (productionGroups) — the Produktionsgruppslista exports and the three
// templates. Tried LAST by detectImportEntity (detect.ts), after the
// article, customer and supplier rules, so it only ever names a file that
// was unknown before: no file changes type because of it. Pure.
//
// A leaf beside detect.ts: it reads the header aliases of the three
// importers, never detect.ts itself.
import type { ImportEntity } from "@navet/shared";
import { LEGO_WORK_CENTER_HEADER_ALIASES } from "./lego-work-centers.js";
import { suggestWorkCenterMapping } from "./work-centers.js";

const headingsOf = (aliases: Record<string, string>, field: string): string[] =>
  Object.entries(aliases)
    .filter(([, target]) => target === field)
    .map(([heading]) => heading);

// The headings that carry a resource number (Prod.grupp, Nummer, Resurs …) —
// the lego importer's list is the work center importer's plus "Legoresurs".
const RESOURCE_CODE_HEADINGS = headingsOf(LEGO_WORK_CENTER_HEADER_ALIASES, "code");
const LEGO_SUPPLIER_HEADINGS = headingsOf(LEGO_WORK_CENTER_HEADER_ALIASES, "supplierNumber");
// What only a lego resource file has besides the number and the supplier.
const LEGO_ONLY_HEADINGS = [
  "legoresurs",
  ...headingsOf(LEGO_WORK_CENTER_HEADER_ALIASES, "leadTimeDays"),
  ...headingsOf(LEGO_WORK_CENTER_HEADER_ALIASES, "queueTimeDays"),
  ...headingsOf(LEGO_WORK_CENTER_HEADER_ALIASES, "orderLeadTimeDays"),
];
// Avdelning is the production group in the files the resource import was
// built for; the template says Kod.
const GROUP_CODE_HEADINGS = ["avdelning", "avdelningskod"];
const GROUP_NAME_HEADINGS = ["benamning", "avdelningsnamn", "namn"];
const PARTNER_KEY_HEADINGS = ["kund", "kundnummer", "kundnr", "leverantor", "leverantorsnummer", "leverantorsnr", "levnr"];

export const hasResourceNumber = (present: Set<string>): boolean => RESOURCE_CODE_HEADINGS.some((heading) => present.has(heading));

export function detectResourceFile(present: Set<string>, headers: string[]): ImportEntity | null {
  // An article, customer or supplier number makes it somebody else's file
  // (the lego operation list carries Produktionsgrupp + Leverantör, but also
  // the article).
  if (present.has("artikelnummer")) return null;
  const has = (headings: string[]) => headings.some((heading) => present.has(heading));

  if (has(RESOURCE_CODE_HEADINGS)) {
    // A resource number and a supplier: the lego list and the lego template.
    // Without the supplier column the lego-only headings (Legoresurs, Ledtid,
    // Kötid …) say the same.
    if (has(LEGO_SUPPLIER_HEADINGS)) return "legoWorkCenters";
    // A resource file is only worth reading when something besides the
    // number and the name maps (Typ, Avdelning, Timkostnad …) — "Nummer;
    // Namn" alone could be any register.
    const mapped = Object.values(suggestWorkCenterMapping(headers));
    if (mapped.some((field) => field !== null && field !== "code" && field !== "name")) return "workCenters";
    if (has(LEGO_ONLY_HEADINGS)) return "legoWorkCenters";
    return null;
  }

  // A customer or supplier file nothing else wanted (Besöksadress) stays
  // unknown.
  if (has(PARTNER_KEY_HEADINGS)) return null;
  // No resource number: the production groups on their own. Avdelning with
  // its name, or the template's three headings together — "Kod; Namn" alone
  // is too little to tell from any other register with a code and a name.
  if (has(GROUP_CODE_HEADINGS) && has(GROUP_NAME_HEADINGS)) return "productionGroups";
  if (present.has("kod") && present.has("namn") && present.has("beskrivning")) return "productionGroups";
  return null;
}

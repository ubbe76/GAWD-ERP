import type { DrawingBomSuggestionVia } from "@navet/shared";
import type { BomTableRow } from "./table-rules.js";

// Stycklistan på ritningen — which article a printed row is. An article is
// linked on its own only when its article number is the printed one (the
// user, 2026-12-24: "Befintliga artiklar kopplas om artikelnumret matchar");
// every other likeness is a suggestion. Pure: the repository loads the
// candidates for bomLookupKeys.

export interface BomLookupKeys {
  // Upper case.
  numbers: string[];
  // Upper case without spaces, dashes, dots, slashes and underscores.
  compact: string[];
  // Lower case.
  names: string[];
}

export interface BomCandidate {
  articleId: string;
  via: "number" | "compact" | Exclude<DrawingBomSuggestionVia, "format">;
  // What matched: the article's number, its drawing's, the supplier's …
  value: string;
  active: boolean;
}

const upper = (text: string) => text.trim().toUpperCase();
export const compactNumber = (text: string) => upper(text).replace(/[\s\-_./]/g, "");

// CAD file names often carry the revision: "7001 rev B", "7001_REV.B".
function withoutRevision(number: string): string | null {
  const cut = number.replace(/[\s_-]+rev[\s._-]*[a-z0-9]{1,3}$/i, "").trim();
  return cut !== "" && cut !== number ? cut : null;
}

const printedNumbers = (row: Pick<BomTableRow, "articleNumber" | "otherNumbers">): string[] =>
  [row.articleNumber, ...row.otherNumbers].filter((n): n is string => n !== null);

export function bomLookupKeys(rows: BomTableRow[]): BomLookupKeys {
  const numbers = new Set<string>();
  const compact = new Set<string>();
  const names = new Set<string>();
  for (const row of rows) {
    for (const number of printedNumbers(row)) {
      for (const form of [number, withoutRevision(number)]) {
        if (form === null) continue;
        numbers.add(upper(form));
        if (compactNumber(form) !== "") compact.add(compactNumber(form));
      }
    }
    if (row.name !== null) names.add(row.name.trim().toLowerCase());
  }
  return { numbers: [...numbers], compact: [...compact], names: [...names] };
}

// The one article among the candidates, an active one before an inactive;
// null when they point at several.
function theOne(candidates: BomCandidate[]): string | null {
  const active = candidates.filter((c) => c.active);
  const ids = new Set((active.length > 0 ? active : candidates).map((c) => c.articleId));
  return ids.size === 1 ? [...ids][0]! : null;
}

export interface BomMatch {
  articleId: string | null;
  suggestion: { articleId: string; via: DrawingBomSuggestionVia } | null;
}

export function matchBomRow(row: BomTableRow, candidates: BomCandidate[]): BomMatch {
  const numbers = printedNumbers(row);
  for (const number of numbers) {
    const same = candidates.filter((c) => c.via === "number" && upper(c.value) === upper(number));
    // Article numbers are unique as written: "a1" and "A1" can both exist.
    const exact = same.filter((c) => c.value === number);
    const id = theOne(exact.length > 0 ? exact : same);
    if (id) return { articleId: id, suggestion: null };
  }
  const suggest = (articleId: string | null, via: DrawingBomSuggestionVia): BomMatch | null =>
    articleId ? { articleId: null, suggestion: { articleId, via } } : null;
  for (const number of numbers) {
    const forms = [number, withoutRevision(number)].filter((n): n is string => n !== null);
    const isForm = (value: string) => forms.some((form) => upper(form) === upper(value));
    const written = candidates.filter((c) => (c.via === "number" || c.via === "compact") && forms.some((form) => compactNumber(form) === compactNumber(c.value)));
    const found =
      suggest(theOne(written), "format") ??
      suggest(theOne(candidates.filter((c) => c.via === "drawing" && isForm(c.value))), "drawing") ??
      suggest(theOne(candidates.filter((c) => c.via === "supplier" && isForm(c.value))), "supplier") ??
      suggest(theOne(candidates.filter((c) => c.via === "customer" && isForm(c.value))), "customer");
    if (found) return found;
  }
  const name = row.name?.trim().toLowerCase();
  return (
    (name ? suggest(theOne(candidates.filter((c) => c.via === "name" && c.value.trim().toLowerCase() === name)), "name") : null) ?? {
      articleId: null,
      suggestion: null,
    }
  );
}

// Pos. 1.2 is a part of Pos. 1 when that one is on the list: adding both
// would count the parts twice.
export function partOfPosition(position: string | null, positions: ReadonlySet<string>): string | null {
  if (position === null || !/^\d+(\.\d+)+$/.test(position)) return null;
  const steps = position.split(".");
  for (let length = steps.length - 1; length >= 1; length--) {
    const parent = steps.slice(0, length).join(".");
    if (positions.has(parent)) return parent;
  }
  return null;
}

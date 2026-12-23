// Alternativa platser (import och export samlat, steg 1): the articles'
// alternative lagerplatser as a file. The planner lives here, the database
// work in repository/stock-register.ts.
//
// One row per (article, alternative place); the rows' order in the file is
// the order of the places. The file REPLACES the whole set of each article
// it names — like PUT /articles/:id/locations — and never touches an
// article it does not name. A row with an empty place empties the article's
// set. The huvudplats is the article file's column and is not written here.
//
// The rules are the card's, asked row by row through the same pure
// functions (stock/service/article-locations.ts): at most 20, each place
// once, never the huvudplats, never "***", and an inactive or blocked place
// may stay but not be added. A place that does not exist is created like in
// every other place column (stock-place-cells.ts).
import {
  FALLBACK_NOT_ALTERNATIVE_MESSAGE,
  articleLocationInputProblem,
  articleLocationPlaceProblem,
  type ArticleLocationFacts,
} from "../../stock/service/article-locations.js";
import type { ExistingArticle } from "./articles.js";
import { createStockPlaceResolver, type ImportStockPlaces } from "./stock-place-cells.js";
import {
  resolveColumns,
  suggestMapping,
  skippedRow,
  summarize,
  type ImportRowResult,
  type ImportSummary,
} from "./import.service.js";
import { rowNumberOf, type ImportPlanInput } from "./plan-input.js";

export const ARTICLE_LOCATION_IMPORT_FIELDS = ["articleNumber", "warehouseName", "locationName"] as const;
export type ArticleLocationImportField = (typeof ARTICLE_LOCATION_IMPORT_FIELDS)[number];

export const ARTICLE_LOCATION_HEADER_ALIASES: Record<string, string> = {
  artikelnummer: "articleNumber",
  artikelnr: "articleNumber",
  artnr: "articleNumber",
  alternativplatslager: "warehouseName",
  alternativlager: "warehouseName",
  lager: "warehouseName",
  alternativlagerplats: "locationName",
  alternativplats: "locationName",
  lagerplats: "locationName",
  plats: "locationName",
};

export function suggestArticleLocationMapping(headers: string[]): Record<string, string | null> {
  return suggestMapping(headers, ARTICLE_LOCATION_HEADER_ALIASES);
}

export interface ArticleLocationImportDeps {
  articlesByNumber(numbers: string[]): Promise<Map<string, ExistingArticle>>;
  stockPlaces(): Promise<ImportStockPlaces>;
  /** Each article's alternative places in order — as the card shows them (the huvudplats left out). */
  articleAlternativeLocations(articleIds: string[]): Promise<Map<string, string[]>>;
}

export type ArticleLocationTarget = { kind: "location"; locationId: string } | { kind: "new"; warehouseName: string; locationName: string };

export interface ArticleLocationSetPlan {
  articleId: string;
  articleNumber: string;
  /** The whole new set, in order. Empty = the article gets no alternative places. */
  places: ArticleLocationTarget[];
}

export interface ArticleLocationImportPlan {
  rows: ImportRowResult[];
  summary: ImportSummary;
  willCreate: { units: string[]; articleGroups: string[]; warehouses: string[]; stockLocations: string[] };
  sets: ArticleLocationSetPlan[];
  hasErrors: boolean;
}

export async function planArticleLocationImport(input: ImportPlanInput, deps: ArticleLocationImportDeps): Promise<ArticleLocationImportPlan> {
  const columns = resolveColumns(input.mapping, [...ARTICLE_LOCATION_IMPORT_FIELDS], ["articleNumber"]);
  const records = input.rows.map((row) => {
    const record: Record<string, string> = {};
    columns.forEach((field, i) => {
      if (field) record[field] = (row[i] ?? "").trim();
    });
    return record;
  });

  const articlesByNumber = await deps.articlesByNumber(records.map((r) => r["articleNumber"] ?? "").filter((n) => n !== ""));
  const [places, currentByArticle] = await Promise.all([
    deps.stockPlaces(),
    deps.articleAlternativeLocations([...new Set([...articlesByNumber.values()].map((a) => a.id))]),
  ]);
  const resolver = createStockPlaceResolver(places, {
    locationMissing: "Alternativ lagerplats saknas — ange lagerplatsen i lagret, eller lämna båda tomma",
  });
  const facts = (locationId: string): ArticleLocationFacts | null => {
    const location = resolver.location(locationId);
    return location
      ? { id: location.id, name: location.name, warehouseName: location.warehouseName, active: location.active ?? true, blocked: location.blocked ?? false }
      : null;
  };

  interface Group {
    article: ExistingArticle;
    /** Row indexes of the article, in file order. */
    rowIndexes: number[];
    /** The set so far: the resolver's key per place, and its target. */
    keys: string[];
    targets: ArticleLocationTarget[];
    empties: number[];
    failed: boolean;
  }
  const groups = new Map<string, Group>();
  const rows: (ImportRowResult | null)[] = records.map(() => null);
  const pending: { index: number; values: Record<string, unknown>; errors: string[]; warnings: string[]; group: Group | null }[] = [];

  records.forEach((record, index) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const values: Record<string, unknown> = {};
    const articleNumber = record["articleNumber"] ?? "";
    const warehouseName = record["warehouseName"] ?? "";
    const locationName = record["locationName"] ?? "";
    values["articleNumber"] = articleNumber;
    if (warehouseName !== "") values["warehouseName"] = warehouseName;
    if (locationName !== "") values["locationName"] = locationName;

    if (articleNumber === "") {
      pending.push({ index, values, errors: ["Artikelnummer saknas"], warnings, group: null });
      return;
    }
    const article = articlesByNumber.get(articleNumber);
    if (!article) {
      pending.push({ index, values, errors: [`Artikeln ${articleNumber} finns inte i artikelregistret`], warnings, group: null });
      return;
    }
    let group = groups.get(article.id);
    if (!group) {
      group = { article, rowIndexes: [], keys: [], targets: [], empties: [], failed: false };
      groups.set(article.id, group);
    }
    group.rowIndexes.push(index);

    const resolution = resolver.resolve(warehouseName, locationName);
    errors.push(...resolution.errors);
    warnings.push(...resolution.warnings);
    const target = resolution.target;
    if (target?.kind === "none") {
      group.empties.push(index);
    } else if (target?.kind === "fallback") {
      errors.push(FALLBACK_NOT_ALTERNATIVE_MESSAGE);
    } else if (target && errors.length === 0) {
      // The card's own rules, with this row added to the set so far — the
      // refusal lands on the row that causes it.
      const primary = article.defaultLocationId ?? null;
      const problem =
        articleLocationInputProblem({ primaryLocationId: primary, alternativeLocationIds: [...group.keys, resolution.key] }) ??
        ((currentByArticle.get(article.id) ?? []).includes(resolution.key) ? null : resolution.otherWarehouse) ??
        (target.kind === "location"
          ? articleLocationPlaceProblem(
              { primaryLocationId: primary, alternativeLocationIds: [target.locationId] },
              { primaryLocationId: primary, alternativeLocationIds: currentByArticle.get(article.id) ?? [] },
              new Map(
                [target.locationId, ...(primary ? [primary] : [])].flatMap((id) => {
                  const place = facts(id);
                  return place ? [[id, place] as const] : [];
                })
              )
            )
          : null);
      if (problem) errors.push(problem);
      else {
        group.keys.push(resolution.key);
        group.targets.push(target);
      }
    }
    if (errors.length > 0) group.failed = true;
    pending.push({ index, values, errors, warnings, group });
  });

  // A row without a place empties the set — it cannot stand beside rows
  // that fill it.
  for (const group of groups.values()) {
    if (group.empties.length === 0 || group.rowIndexes.length === 1) continue;
    group.failed = true;
    for (const index of group.empties) {
      pending.find((p) => p.index === index)!.errors.push(
        `Artikeln ${group.article.articleNumber} har både en rad utan lagerplats och andra rader — en rad utan lagerplats tömmer artikelns alternativa platser och ska stå ensam`
      );
    }
  }

  const sets: ArticleLocationSetPlan[] = [];
  const writtenTargets: ArticleLocationTarget[] = [];
  const decided = new Map<Group, "write" | "skip-existing" | "unchanged" | "failed">();
  for (const group of groups.values()) {
    const current = currentByArticle.get(group.article.id) ?? [];
    if (group.failed) decided.set(group, "failed");
    else if (input.skipExisting && current.length > 0) decided.set(group, "skip-existing");
    else if (group.keys.length === current.length && group.keys.every((key, i) => key === current[i])) decided.set(group, "unchanged");
    else {
      decided.set(group, "write");
      sets.push({ articleId: group.article.id, articleNumber: group.article.articleNumber, places: group.targets });
      writtenTargets.push(...group.targets);
    }
  }

  for (const p of pending) {
    const rowNumber = rowNumberOf(input, p.index);
    const outcome = p.group ? decided.get(p.group) : "failed";
    if (p.errors.length === 0 && outcome === "skip-existing") {
      rows[p.index] = skippedRow(rowNumber, `Artikeln ${p.group!.article.articleNumber} har redan alternativa lagerplatser`, p.values);
    } else if (p.errors.length === 0 && outcome === "unchanged") {
      rows[p.index] = skippedRow(rowNumber, `Artikelns alternativa lagerplatser är oförändrade`, p.values);
    } else {
      rows[p.index] = { rowNumber, action: "update", errors: p.errors, warnings: p.warnings, values: p.values };
    }
  }
  const result = rows as ImportRowResult[];

  const willCreate = resolver.willCreate(writtenTargets);
  return {
    rows: result,
    summary: summarize(result),
    willCreate: { units: [], articleGroups: [], ...willCreate },
    sets,
    hasErrors: result.some((r) => r.errors.length > 0),
  };
}

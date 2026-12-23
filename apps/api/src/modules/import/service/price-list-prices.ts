// Prislistepriser (import och export samlat, steg 1): the price lists' rows
// as a file. Sibling of customer-prices.ts — the planner lives here, the
// database work in repository/price-list-prices.ts.
//
// One row per (price list, article, Från antal) with the price in the
// list's currency and the article's base unit. The list is found on its
// code, else on its name; one that does not exist is created (name = the
// code and currency SEK when the cells are empty). The rows of each
// (price list, article) the file names are REPLACED as a set — like the
// article card's flik Försäljning (PUT /articles/:id/price-lists/:id) — and
// articles the file does not name keep their rows.
//
// A list's currency never changes through the file (its prices are in it):
// another currency on an existing list is a row error, another name only a
// warning.
import { numericMax, numericStep, round4 } from "@navet/shared";
import { normalizeDecimal } from "./csv.js";
import type { ExistingArticle } from "./articles.js";
import {
  resolveColumns,
  suggestMapping,
  skippedRow,
  summarize,
  type ImportRowResult,
  type ImportSummary,
} from "./import.service.js";
import { rowNumberOf, type ImportPlanInput } from "./plan-input.js";

export const PRICE_LIST_PRICE_IMPORT_FIELDS = ["priceListCode", "priceListName", "currency", "articleNumber", "fromQuantity", "price"] as const;
export type PriceListPriceImportField = (typeof PRICE_LIST_PRICE_IMPORT_FIELDS)[number];

const REQUIRED_FIELDS: PriceListPriceImportField[] = ["priceListCode", "articleNumber", "price"];

// price_lists.code varchar(20), name varchar(100); price_list_rows numeric(14,4).
const CODE_MAX = 20;
const NAME_MAX = 100;
const NUMBER_MAX = numericMax(14, 4);
const QUANTITY_MIN = numericStep(4);
const CURRENCY_PATTERN = /^[A-Z]{3}$/;
// The card's limit on one pair's steps (articlePriceListRowsSchema).
export const PRICE_LIST_STEPS_MAX = 50;

export const PRICE_LIST_PRICE_HEADER_ALIASES: Record<string, string> = {
  prislista: "priceListCode",
  prislistekod: "priceListCode",
  prislistakod: "priceListCode",
  prislistansnamn: "priceListName",
  prislistenamn: "priceListName",
  valuta: "currency",
  artikelnummer: "articleNumber",
  artikelnr: "articleNumber",
  artnr: "articleNumber",
  franantal: "fromQuantity",
  staffelfranantal: "fromQuantity",
  gransvardeantal: "fromQuantity",
  pris: "price",
  apris: "price",
  forsaljningspris: "price",
};

export function suggestPriceListPriceMapping(headers: string[]): Record<string, string | null> {
  return suggestMapping(headers, PRICE_LIST_PRICE_HEADER_ALIASES);
}

export interface ExistingPriceList {
  id: string;
  code: string;
  name: string;
  currency: string;
}

export interface ExistingPriceListRow {
  priceListId: string;
  articleId: string;
  fromQuantity: string;
  unitPrice: string;
}

export interface PriceListPriceImportDeps {
  articlesByNumber(numbers: string[]): Promise<Map<string, ExistingArticle>>;
  priceListsForImport(): Promise<ExistingPriceList[]>;
  priceListRowsFor(priceListIds: string[], articleIds: string[]): Promise<ExistingPriceListRow[]>;
}

export interface PriceListPricePairPlan {
  /** An existing list … */
  priceListId?: string;
  /** … with the currency the plan read (re-checked under the lock) — or a new one, by its code. */
  expectCurrency?: string;
  priceListCode: string;
  articleId: string;
  articleNumber: string;
  /** The pair's whole new set of steps. */
  steps: { fromQuantity: number; unitPrice: number }[];
}

export interface PriceListPriceImportPlan {
  rows: ImportRowResult[];
  summary: ImportSummary;
  willCreate: { units: string[]; articleGroups: string[]; priceLists: string[] };
  newPriceLists: { code: string; name: string; currency: string }[];
  pairs: PriceListPricePairPlan[];
  hasErrors: boolean;
}

export async function planPriceListPriceImport(input: ImportPlanInput, deps: PriceListPriceImportDeps): Promise<PriceListPriceImportPlan> {
  const columns = resolveColumns(input.mapping, [...PRICE_LIST_PRICE_IMPORT_FIELDS], REQUIRED_FIELDS);
  const records = input.rows.map((row) => {
    const record: Record<string, string> = {};
    columns.forEach((field, i) => {
      if (field) record[field] = (row[i] ?? "").trim();
    });
    return record;
  });

  const [articlesByNumber, lists] = await Promise.all([
    deps.articlesByNumber(records.map((r) => r["articleNumber"] ?? "").filter((n) => n !== "")),
    deps.priceListsForImport(),
  ]);
  // The exact spelling first: "A" and "a" can be two lists.
  const listsByExactCode = new Map(lists.map((l) => [l.code, l]));
  const listsByCode = new Map(lists.map((l) => [l.code.toLowerCase(), l]));
  const listsByName = new Map(lists.map((l) => [l.name.toLowerCase(), l]));
  // Lists the file names that do not exist, by lower-cased code: the first
  // row's spelling, name and currency are the list's.
  const newLists = new Map<string, { code: string; name: string; currency: string }>();
  const newNames = new Set<string>();

  interface Pair {
    list: ExistingPriceList | { new: string; code: string };
    article: ExistingArticle;
    steps: Map<number, number>;
    rowIndexes: number[];
    failed: boolean;
  }
  const pairs = new Map<string, Pair>();
  const pending: { index: number; values: Record<string, unknown>; errors: string[]; warnings: string[]; pair: Pair | null }[] = [];

  records.forEach((record, index) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const values: Record<string, unknown> = {};
    const codeCell = record["priceListCode"] ?? "";
    const nameCell = record["priceListName"] ?? "";
    const currencyCell = (record["currency"] ?? "").toUpperCase();
    const articleNumber = record["articleNumber"] ?? "";
    values["priceListCode"] = codeCell;
    if (nameCell !== "") values["priceListName"] = nameCell;
    if (currencyCell !== "") values["currency"] = currencyCell;
    values["articleNumber"] = articleNumber;

    if (currencyCell !== "" && !CURRENCY_PATTERN.test(currencyCell)) errors.push(`Ogiltig valuta '${currencyCell}' — ange tre bokstäver, t.ex. SEK`);

    let list: Pair["list"] | null = null;
    if (codeCell === "") errors.push("Prislista saknas");
    else {
      const existing = listsByExactCode.get(codeCell) ?? listsByCode.get(codeCell.toLowerCase()) ?? listsByName.get(codeCell.toLowerCase());
      if (existing) {
        list = existing;
        if (currencyCell !== "" && CURRENCY_PATTERN.test(currencyCell) && currencyCell !== existing.currency) {
          errors.push(`Prislistan ${existing.code} har valutan ${existing.currency}, filen säger ${currencyCell} — en prislistas valuta ändras inte av importen`);
        }
        if (nameCell !== "" && nameCell.toLowerCase() !== existing.name.toLowerCase()) {
          warnings.push(`Prislistan ${existing.code} heter ${existing.name} — namnet ändras inte av importen`);
        }
      } else {
        const key = codeCell.toLowerCase();
        let created = newLists.get(key);
        if (!created) {
          const name = nameCell !== "" ? nameCell : codeCell;
          if (codeCell.length > CODE_MAX) errors.push(`Prislistans kod är för lång (max ${CODE_MAX} tecken)`);
          if (name.length > NAME_MAX) errors.push(`Prislistans namn är för långt (max ${NAME_MAX} tecken)`);
          if (listsByName.has(name.toLowerCase()) || newNames.has(name.toLowerCase())) {
            errors.push(`Det finns redan en prislista som heter ${name} — ange ett annat namn i Prislistans namn`);
          }
          if (errors.length === 0) {
            created = { code: codeCell, name, currency: currencyCell !== "" ? currencyCell : "SEK" };
            newLists.set(key, created);
            newNames.add(name.toLowerCase());
          }
        } else {
          if (currencyCell !== "" && CURRENCY_PATTERN.test(currencyCell) && currencyCell !== created.currency) {
            errors.push(`Prislistan ${created.code} har valutan ${created.currency} på en tidigare rad, den här raden säger ${currencyCell}`);
          }
          if (nameCell !== "" && nameCell.toLowerCase() !== created.name.toLowerCase()) {
            warnings.push(`Prislistan ${created.code} får namnet ${created.name} från en tidigare rad`);
          }
        }
        if (created) list = { new: key, code: created.code };
      }
    }

    let article: ExistingArticle | null = null;
    if (articleNumber === "") errors.push("Artikelnummer saknas");
    else {
      article = articlesByNumber.get(articleNumber) ?? null;
      if (!article) errors.push(`Artikeln ${articleNumber} finns inte i artikelregistret`);
    }

    // Från antal: empty = 1 (the plain price).
    let fromQuantity: number | null = 1;
    const quantityCell = record["fromQuantity"] ?? "";
    if (quantityCell !== "") {
      const parsed = normalizeDecimal(quantityCell);
      fromQuantity = null;
      if (parsed === null) errors.push(`Ogiltigt Från antal '${quantityCell}'`);
      else {
        const rounded = round4(parsed);
        if (rounded < QUANTITY_MIN) errors.push("Från antal måste vara större än 0");
        else if (rounded > NUMBER_MAX) errors.push(`Från antal är för stort (max ${NUMBER_MAX})`);
        else {
          if (rounded !== parsed) warnings.push(`Från antal ${quantityCell} avrundas till ${rounded} (högst 4 decimaler)`);
          fromQuantity = rounded;
        }
      }
    }
    if (fromQuantity !== null) values["fromQuantity"] = fromQuantity;

    let price: number | null = null;
    const priceCell = record["price"] ?? "";
    if (priceCell === "") errors.push("Pris saknas");
    else {
      const parsed = normalizeDecimal(priceCell);
      if (parsed === null) errors.push(`Ogiltigt pris '${priceCell}'`);
      else if (parsed < 0) errors.push("Priset kan inte vara negativt");
      else {
        const rounded = round4(parsed);
        if (rounded > NUMBER_MAX) errors.push(`Priset är för stort (max ${NUMBER_MAX})`);
        else {
          if (rounded !== parsed) warnings.push(`Priset ${priceCell} avrundas till ${rounded} (högst 4 decimaler)`);
          price = rounded;
          values["price"] = price;
        }
      }
    }

    let pair: Pair | null = null;
    if (list && article) {
      const key = `${"id" in list ? list.id : `new:${list.new}`}\u0000${article.id}`;
      pair = pairs.get(key) ?? null;
      if (!pair) {
        pair = { list, article, steps: new Map(), rowIndexes: [], failed: false };
        pairs.set(key, pair);
      }
      pair.rowIndexes.push(index);
      if (fromQuantity !== null && pair.steps.has(fromQuantity)) {
        errors.push(`Samma prislista, artikel och Från antal (${fromQuantity}) står flera gånger i filen`);
      } else if (fromQuantity !== null && price !== null && errors.length === 0) {
        if (pair.steps.size >= PRICE_LIST_STEPS_MAX) errors.push(`En artikel kan ha högst ${PRICE_LIST_STEPS_MAX} prissteg i en prislista`);
        else pair.steps.set(fromQuantity, price);
      }
      if (errors.length > 0) pair.failed = true;
    }
    pending.push({ index, values, errors, warnings, pair });
  });

  const existingLists = [...new Set([...pairs.values()].flatMap((p) => ("id" in p.list ? [p.list.id] : [])))];
  const existingRows =
    existingLists.length > 0
      ? await deps.priceListRowsFor(existingLists, [...new Set([...pairs.values()].map((p) => p.article.id))])
      : [];
  const currentSteps = new Map<string, Map<number, number>>();
  for (const row of existingRows) {
    const key = `${row.priceListId}\u0000${row.articleId}`;
    if (!currentSteps.has(key)) currentSteps.set(key, new Map());
    currentSteps.get(key)!.set(round4(Number(row.fromQuantity)), round4(Number(row.unitPrice)));
  }

  const plans: PriceListPricePairPlan[] = [];
  const usedNewLists = new Set<string>();
  const outcome = new Map<Pair, "create" | "update" | "skip-existing" | "unchanged" | "failed">();
  for (const [key, pair] of pairs) {
    const current = currentSteps.get(key);
    if (pair.failed) outcome.set(pair, "failed");
    else if (input.skipExisting && current) outcome.set(pair, "skip-existing");
    else if (current && current.size === pair.steps.size && [...pair.steps].every(([q, p]) => current.get(q) === p)) outcome.set(pair, "unchanged");
    else {
      outcome.set(pair, current ? "update" : "create");
      const steps = [...pair.steps].sort(([a], [b]) => a - b).map(([fromQuantity, unitPrice]) => ({ fromQuantity, unitPrice }));
      if ("id" in pair.list) {
        plans.push({
          priceListId: pair.list.id,
          expectCurrency: pair.list.currency,
          priceListCode: pair.list.code,
          articleId: pair.article.id,
          articleNumber: pair.article.articleNumber,
          steps,
        });
      } else {
        usedNewLists.add(pair.list.new);
        plans.push({ priceListCode: pair.list.code, articleId: pair.article.id, articleNumber: pair.article.articleNumber, steps });
      }
    }
  }

  const rows: ImportRowResult[] = pending.map((p) => {
    const rowNumber = rowNumberOf(input, p.index);
    const result = p.pair ? outcome.get(p.pair)! : "failed";
    const label = p.pair ? `${p.pair.article.articleNumber} i prislistan ${p.pair.list.code}` : "";
    if (p.errors.length === 0 && result === "skip-existing") return skippedRow(rowNumber, `Artikeln ${label} har redan priser`, p.values);
    if (p.errors.length === 0 && result === "unchanged") return skippedRow(rowNumber, `Priserna för artikeln ${label} är oförändrade`, p.values);
    return { rowNumber, action: result === "update" ? "update" : "create", errors: p.errors, warnings: p.warnings, values: p.values };
  });

  const created = [...newLists].filter(([key]) => usedNewLists.has(key)).map(([, list]) => list);
  return {
    rows,
    summary: summarize(rows),
    willCreate: { units: [], articleGroups: [], priceLists: created.map((l) => (l.name === l.code ? l.code : `${l.code} · ${l.name}`)) },
    newPriceLists: created,
    pairs: plans,
    hasErrors: rows.some((r) => r.errors.length > 0),
  };
}

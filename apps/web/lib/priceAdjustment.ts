// Prisjustering i bulk (Artiklar → Prisjustering). The types mirror
// packages/shared/src/price-adjustment.ts (the web cannot import
// @navet/shared), and the page's rules are here as pure functions:
// web-price-adjustment.test.ts.
import { formatUnitPrice, round4, roundToDecimals } from "./format";
import { satisfiesRule, type AccessRule, type Permission } from "./permissions";
import type { Status } from "../components/ui/StatusPill";
import { ARTICLE_TYPE_LABELS, type ArticleType } from "./types";

export const PRICE_ADJUSTMENT_KINDS = ["supplier", "standard", "sales", "price_list", "customer"] as const;
export type PriceAdjustmentKind = (typeof PRICE_ADJUSTMENT_KINDS)[number];
export const PRICE_ADJUSTMENT_KIND_LABELS: Record<PriceAdjustmentKind, string> = {
  supplier: "Leverantörspris",
  standard: "Standardpris",
  sales: "Försäljningspris",
  price_list: "Prislista",
  customer: "Kundpris",
};

export type PriceAdjustmentMethod = "percent" | "amount";

export const PRICE_ADJUSTMENT_ROUNDINGS = ["none", "cent", "unit", "ten"] as const;
export type PriceAdjustmentRounding = (typeof PRICE_ADJUSTMENT_ROUNDINGS)[number];
export const PRICE_ADJUSTMENT_ROUNDING_LABELS: Record<PriceAdjustmentRounding, string> = {
  none: "Ingen",
  cent: "Öre",
  unit: "Hela kronor",
  ten: "Tiotal",
};

export const PRICE_ADJUSTMENT_STATUSES = ["planned", "applied", "cancelled", "undone"] as const;
export type PriceAdjustmentStatus = (typeof PRICE_ADJUSTMENT_STATUSES)[number];
export const PRICE_ADJUSTMENT_STATUS_LABELS: Record<PriceAdjustmentStatus, string> = {
  planned: "Planerad",
  applied: "Genomförd",
  cancelled: "Avbruten",
  undone: "Ångrad",
};
export const PRICE_ADJUSTMENT_STATUS_PILL: Record<PriceAdjustmentStatus, Status> = {
  planned: "delayed",
  applied: "done",
  cancelled: "stopped",
  undone: "draft",
};

export type PriceAdjustmentRowOutcome = "pending" | "applied" | "skipped" | "undone" | "undo_skipped";
export const PRICE_ADJUSTMENT_OUTCOME_LABELS: Record<PriceAdjustmentRowOutcome, string> = {
  pending: "Väntar",
  applied: "Genomförd",
  skipped: "Överhoppad",
  undone: "Ångrad",
  undo_skipped: "Inte ångrad",
};
export type PriceAdjustmentRowReason = "changed" | "removed";
export const PRICE_ADJUSTMENT_REASON_LABELS: Record<PriceAdjustmentRowReason, string> = {
  changed: "Priset har ändrats",
  removed: "Priset finns inte längre",
};

export type PriceAdjustmentRowProblem = "negative" | "out_of_range";
export const PRICE_ADJUSTMENT_PROBLEM_LABELS: Record<PriceAdjustmentRowProblem, string> = {
  negative: "Blir negativt",
  out_of_range: "För stort pris",
};

export const PRICE_ADJUSTMENT_PERCENT_MIN = -99.99;
export const PRICE_ADJUSTMENT_PERCENT_MAX = 1000;
// numericMax(14, 4): the largest price the column holds.
export const PRICE_ADJUSTMENT_AMOUNT_MAX = 9999999999.9999;

export interface PriceAdjustmentSelection {
  supplierId?: string;
  articleGroupIds?: string[];
  articleTypes?: ArticleType[];
  articleCodeId?: string;
  search?: string;
  activeOnly: boolean;
  currency?: string;
  priceListId?: string;
  customerId?: string;
}

export interface PriceAdjustmentPreviewRow {
  key: string;
  articleId: string;
  articleNumber: string;
  articleName: string;
  partner: string | null;
  fromQuantity: number;
  currency: string;
  oldPrice: number;
  newPrice: number;
  problem: PriceAdjustmentRowProblem | null;
  alreadyPlanned: boolean;
}

export interface PriceAdjustmentPreview {
  rows: PriceAdjustmentPreviewRow[];
  currencies: string[];
  alreadyPlannedCount: number;
}

export interface PriceAdjustmentSelectionNames {
  supplier: string | null;
  articleGroups: string[];
  articleCode: string | null;
  priceList: string | null;
  customer: string | null;
}

export interface PriceAdjustmentRowCounts {
  pending: number;
  applied: number;
  skipped: number;
  undone: number;
  undoSkipped: number;
}

export interface PriceAdjustmentListRow {
  id: string;
  number: string;
  kind: PriceAdjustmentKind;
  method: PriceAdjustmentMethod;
  value: number;
  rounding: PriceAdjustmentRounding;
  validFrom: string;
  selection: PriceAdjustmentSelection;
  selectionNames: PriceAdjustmentSelectionNames;
  status: PriceAdjustmentStatus;
  note: string | null;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  appliedBy: string | null;
  appliedByName: string | null;
  appliedAt: string | null;
  cancelledBy: string | null;
  cancelledByName: string | null;
  cancelledAt: string | null;
  undoneBy: string | null;
  undoneByName: string | null;
  undoneAt: string | null;
  rowCount: number;
  counts: PriceAdjustmentRowCounts;
}

export interface PriceAdjustmentRow {
  id: string;
  key: string;
  articleId: string | null;
  articleNumber: string;
  articleName: string;
  partnerName: string | null;
  fromQuantity: number;
  currency: string;
  oldPrice: number;
  newPrice: number;
  // Egen ändring: the row's own percentage or amount; null = the adjustment's.
  ownValue: number | null;
  outcome: PriceAdjustmentRowOutcome;
  reason: PriceAdjustmentRowReason | null;
}

export interface PriceAdjustmentDetail extends PriceAdjustmentListRow {
  rows: PriceAdjustmentRow[];
}

// --- Behörighet ---

// Mirror of the API's PRICE_ADJUSTMENT_WRITE and PRICE_ADJUSTMENT_KIND_WRITE
// (auth/middleware/access-rules.ts): an adjustment is written with the rule
// of its price kind's own writer. The test compares the two.
export const PRICE_ADJUSTMENT_WRITE: AccessRule = ["artiklar", "inkop", "forsaljning"];
export const PRICE_ADJUSTMENT_KIND_WRITE: Record<PriceAdjustmentKind, AccessRule> = {
  supplier: ["artiklar", "inkop"],
  standard: ["artiklar"],
  sales: ["artiklar"],
  price_list: ["admin"],
  customer: ["forsaljning"],
};

type AccessUser = { role: "admin" | "supervisor" | "user"; permissions?: readonly Permission[] };

export function canWritePriceKind(user: AccessUser, kind: PriceAdjustmentKind): boolean {
  return satisfiesRule(user, PRICE_ADJUSTMENT_KIND_WRITE[kind]);
}

// The kinds the chooser offers, in the menu's order.
export function writablePriceKinds(user: AccessUser): PriceAdjustmentKind[] {
  return PRICE_ADJUSTMENT_KINDS.filter((kind) => canWritePriceKind(user, kind));
}

// --- Urvalet ---

// The selection fields a kind reads beside the article fields (which every
// kind reads) — the API's selectionFor.
export function selectionFieldsOf(kind: PriceAdjustmentKind): { currency: boolean; priceList: boolean; customer: boolean } {
  return {
    currency: kind === "supplier" || kind === "price_list" || kind === "customer",
    priceList: kind === "price_list",
    customer: kind === "customer",
  };
}

// Leverantör / Prislista / Kund — the preview's and the card's partner column.
export function partnerColumnLabel(kind: PriceAdjustmentKind): string | null {
  if (kind === "supplier") return "Leverantör";
  if (kind === "price_list") return "Prislista";
  if (kind === "customer") return "Kund";
  return null;
}

// The page's fields, as the form holds them ("" = not chosen).
export interface PriceAdjustmentForm {
  kind: PriceAdjustmentKind;
  supplierId: string;
  articleGroupIds: string[];
  articleTypes: ArticleType[];
  articleCodeId: string;
  search: string;
  activeOnly: boolean;
  currency: string;
  priceListId: string;
  customerId: string;
  method: PriceAdjustmentMethod;
  value: string;
  rounding: PriceAdjustmentRounding;
  validFrom: string;
  note: string;
}

export function emptyPriceAdjustmentForm(kind: PriceAdjustmentKind, today: string): PriceAdjustmentForm {
  return {
    kind,
    supplierId: "",
    articleGroupIds: [],
    articleTypes: [],
    articleCodeId: "",
    search: "",
    activeOnly: true,
    currency: "",
    priceListId: "",
    customerId: "",
    method: "percent",
    value: "",
    rounding: "none",
    validFrom: today,
    note: "",
  };
}

// The selection the API gets: only what is chosen, and only the fields the
// kind reads.
export function selectionOf(form: PriceAdjustmentForm): PriceAdjustmentSelection {
  const fields = selectionFieldsOf(form.kind);
  const search = form.search.trim();
  const currency = form.currency.trim().toUpperCase();
  return {
    ...(form.supplierId ? { supplierId: form.supplierId } : {}),
    ...(form.articleGroupIds.length > 0 ? { articleGroupIds: form.articleGroupIds } : {}),
    ...(form.articleTypes.length > 0 ? { articleTypes: form.articleTypes } : {}),
    ...(form.articleCodeId ? { articleCodeId: form.articleCodeId } : {}),
    ...(search ? { search } : {}),
    activeOnly: form.activeOnly,
    ...(fields.currency && currency ? { currency } : {}),
    ...(fields.priceList && form.priceListId ? { priceListId: form.priceListId } : {}),
    ...(fields.customer && form.customerId ? { customerId: form.customerId } : {}),
  };
}

// The value as a number, or null when the field does not hold one.
export function changeValueOf(text: string): number | null {
  const trimmed = text.trim().replace(",", ".").replace("−", "-");
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

// Why the change cannot be previewed (null = it can). The server holds the
// same limits (previewPriceAdjustmentSchema).
export function changeProblem(method: PriceAdjustmentMethod, valueText: string): string | null {
  const value = changeValueOf(valueText);
  if (value === null) return method === "percent" ? "Ange en procentsats." : "Ange ett belopp.";
  if (value === 0) return "Ändringen kan inte vara 0.";
  if (method === "percent" && (value < PRICE_ADJUSTMENT_PERCENT_MIN || value > PRICE_ADJUSTMENT_PERCENT_MAX)) {
    return "Procentsatsen ska vara mellan −99,99 och 1 000.";
  }
  if (method === "amount" && Math.abs(value) > PRICE_ADJUSTMENT_AMOUNT_MAX) return "Beloppet är för stort.";
  return null;
}

// POST /price-adjustments/preview — null while the change is not valid.
export interface PriceAdjustmentChangeBody {
  kind: PriceAdjustmentKind;
  selection: PriceAdjustmentSelection;
  method: PriceAdjustmentMethod;
  value: number;
  rounding: PriceAdjustmentRounding;
}

export function previewBodyOf(form: PriceAdjustmentForm): PriceAdjustmentChangeBody | null {
  if (changeProblem(form.method, form.value) !== null) return null;
  return {
    kind: form.kind,
    selection: selectionOf(form),
    method: form.method,
    value: changeValueOf(form.value)!,
    rounding: form.rounding,
  };
}

// The form of an earlier adjustment (Ny med samma urval): its selection and
// change, from today. `known` holds the ids still in the registers — a
// supplier, group, code, price list or customer removed since is dropped.
export function formFromAdjustment(
  adjustment: Pick<PriceAdjustmentListRow, "kind" | "selection" | "method" | "value" | "rounding">,
  today: string,
  known?: {
    suppliers?: ReadonlySet<string>;
    articleGroups?: ReadonlySet<string>;
    articleCodes?: ReadonlySet<string>;
    priceLists?: ReadonlySet<string>;
    customers?: ReadonlySet<string>;
  }
): PriceAdjustmentForm {
  const s = adjustment.selection;
  const keep = (id: string | undefined, set: ReadonlySet<string> | undefined) => (id && (!set || set.has(id)) ? id : "");
  return {
    kind: adjustment.kind,
    supplierId: keep(s.supplierId, known?.suppliers),
    articleGroupIds: (s.articleGroupIds ?? []).filter((id) => !known?.articleGroups || known.articleGroups.has(id)),
    articleTypes: s.articleTypes ?? [],
    articleCodeId: keep(s.articleCodeId, known?.articleCodes),
    search: s.search ?? "",
    activeOnly: s.activeOnly ?? true,
    currency: s.currency ?? "",
    priceListId: keep(s.priceListId, known?.priceLists),
    customerId: keep(s.customerId, known?.customers),
    method: adjustment.method,
    value: String(adjustment.value),
    rounding: adjustment.rounding,
    validFrom: today,
    note: "",
  };
}

// The selection as a short text (the list's Urval, the card's head). A name
// the registers no longer have reads "(borttagen)".
export function selectionSummary(
  kind: PriceAdjustmentKind,
  selection: PriceAdjustmentSelection,
  names: PriceAdjustmentSelectionNames
): string {
  const gone = "(borttagen)";
  const parts: string[] = [];
  if (selection.supplierId) parts.push(`${kind === "supplier" ? "Leverantör" : "Huvudleverantör"}: ${names.supplier ?? gone}`);
  if (selection.priceListId) parts.push(`Prislista: ${names.priceList ?? gone}`);
  if (selection.customerId) parts.push(`Kund: ${names.customer ?? gone}`);
  if (selection.articleGroupIds && selection.articleGroupIds.length > 0) {
    parts.push(`Varugrupp: ${names.articleGroups.length > 0 ? names.articleGroups.join(", ") : gone}`);
  }
  if (selection.articleTypes && selection.articleTypes.length > 0) {
    parts.push(`Artikeltyp: ${selection.articleTypes.map((t) => ARTICLE_TYPE_LABELS[t] ?? t).join(", ")}`);
  }
  if (selection.articleCodeId) parts.push(`Artikelkod: ${names.articleCode ?? gone}`);
  if (selection.search) parts.push(`Sök: ”${selection.search}”`);
  if (selection.currency) parts.push(`Valuta: ${selection.currency}`);
  if (selection.activeOnly === false) parts.push("även inaktiva artiklar");
  if (parts.length === 0) return "Alla artiklar";
  return parts.join(" · ");
}

// --- Ändringen ---

const MINUS = "−";
const PERCENT = new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 4 });

const signOf = (value: number) => (value < 0 ? MINUS : "+");

// "+5 %", "−2,5 %", "+2,00 SEK", "−0,125" (an amount without a known currency).
export function formatChange(method: PriceAdjustmentMethod, value: number, currency?: string | null): string {
  const size = Math.abs(value);
  if (method === "percent") return `${signOf(value)}${PERCENT.format(size)} %`;
  return `${signOf(value)}${formatUnitPrice(size)}${currency ? ` ${currency}` : ""}`;
}

// The currency an adjustment's amount is in, when the adjustment says it:
// standard and sales prices are SEK, the others the selection's Valuta.
export function adjustmentCurrency(kind: PriceAdjustmentKind, selection: PriceAdjustmentSelection): string | null {
  if (kind === "standard" || kind === "sales") return "SEK";
  return selection.currency ?? null;
}

// A row's change: the amount in the row's currency and the percentage (null
// from a price of 0).
export function rowChange(row: { oldPrice: number; newPrice: number }): { amount: number; percent: number | null } {
  const amount = Number((row.newPrice - row.oldPrice).toFixed(4));
  return { amount, percent: row.oldPrice === 0 ? null : Number(((amount / row.oldPrice) * 100).toFixed(2)) };
}

// "+2,50 (+5 %)" — "±0,00" for an unchanged price.
export function formatRowChange(row: { oldPrice: number; newPrice: number }): string {
  const { amount, percent } = rowChange(row);
  if (amount === 0) return "±0,00";
  const text = `${signOf(amount)}${formatUnitPrice(Math.abs(amount))}`;
  return percent === null ? text : `${text} (${signOf(percent)}${PERCENT.format(Math.abs(percent))} %)`;
}

// --- Prisregeln ---

// Mirror of the API's ONE price rule (price-adjustment/service/adjust-price.ts),
// so Egen ändring shows the new price as the server will save it; the test
// compares the two over a spread of prices, values and roundings.
const ROUNDING_DECIMALS: Record<Exclude<PriceAdjustmentRounding, "ten">, number> = { none: 4, cent: 2, unit: 0 };

export function roundPrice(price: number, rounding: PriceAdjustmentRounding): number {
  if (rounding === "ten") return roundToDecimals(price / 10, 0) * 10;
  return roundToDecimals(price, ROUNDING_DECIMALS[rounding]);
}

export function adjustPrice(oldPrice: number, method: PriceAdjustmentMethod, value: number, rounding: PriceAdjustmentRounding): number {
  const raw = method === "percent" ? oldPrice + (oldPrice * value) / 100 : oldPrice + value;
  return roundPrice(round4(raw), rounding);
}

export function priceProblem(newPrice: number): PriceAdjustmentRowProblem | null {
  if (newPrice < 0) return "negative";
  if (newPrice > PRICE_ADJUSTMENT_AMOUNT_MAX) return "out_of_range";
  return null;
}

// --- Förhandsgranskningen ---

// The change the preview was computed for.
export interface PriceAdjustmentChange {
  method: PriceAdjustmentMethod;
  value: number;
  rounding: PriceAdjustmentRounding;
}

// A preview row as the table shows it: with the row's Egen ändring (the text
// in its field, "" = none) applied. ownValue is null when the row takes the
// adjustment's value — also when the field holds that same value;
// ownProblem says why the field's text cannot be used (the row cannot be
// saved until it is fixed or emptied).
export type PriceAdjustmentEditedRow = PriceAdjustmentPreviewRow & {
  ownText: string;
  ownValue: number | null;
  ownProblem: string | null;
};

// Why a row's own change cannot be used (null = it can, or the field is
// empty). The limits are the adjustment's own, except that 0 is allowed: the
// price keeps its value, rounded.
export function ownValueProblem(method: PriceAdjustmentMethod, text: string): string | null {
  if (text.trim() === "") return null;
  const value = changeValueOf(text);
  if (value === null) return "Ange ett tal";
  if (method === "percent" && (value < PRICE_ADJUSTMENT_PERCENT_MIN || value > PRICE_ADJUSTMENT_PERCENT_MAX)) return "Mellan −99,99 och 1 000 %";
  if (method === "amount" && Math.abs(value) > PRICE_ADJUSTMENT_AMOUNT_MAX) return "För stort belopp";
  return null;
}

export function editedRow(row: PriceAdjustmentPreviewRow, ownText: string, change: PriceAdjustmentChange): PriceAdjustmentEditedRow {
  const ownProblem = ownValueProblem(change.method, ownText);
  const parsed = ownText.trim() === "" || ownProblem !== null ? null : changeValueOf(ownText);
  if (parsed === null) return { ...row, ownText, ownValue: null, ownProblem };
  // Rounded to four decimals as the server keeps it (changeValueSchema).
  const value = round4(parsed);
  const newPrice = adjustPrice(row.oldPrice, change.method, value, change.rounding);
  return { ...row, ownText, ownValue: value === change.value ? null : value, ownProblem: null, newPrice, problem: priceProblem(newPrice) };
}

export function editedRows(
  rows: readonly PriceAdjustmentPreviewRow[],
  ownTexts: Readonly<Record<string, string>>,
  change: PriceAdjustmentChange
): PriceAdjustmentEditedRow[] {
  return rows.map((r) => editedRow(r, ownTexts[r.key] ?? "", change));
}

const rowSelectable = (r: PriceAdjustmentPreviewRow & { ownProblem?: string | null }) => r.problem === null && !r.ownProblem;

// Från antal is shown only when the preview holds a staffel step — any
// from-quantity but 1 (a price list's or customer's step may be below 1).
export function hasStaffelRows(rows: readonly { fromQuantity: number }[]): boolean {
  return rows.some((r) => r.fromQuantity !== 1);
}

// Every row that can be saved starts ticked.
export function selectableKeys(rows: readonly (PriceAdjustmentPreviewRow & { ownProblem?: string | null })[]): string[] {
  return rows.filter(rowSelectable).map((r) => r.key);
}

// The ticked keys after a row's Egen ändring changed: a row the field made
// saveable (it had a problem, it has none now) is ticked — typing a change
// that fixes it says the price should change. Anything else keeps its tick.
export function selectedAfterOwnChange(
  before: PriceAdjustmentEditedRow,
  after: PriceAdjustmentEditedRow,
  selected: ReadonlySet<string>
): Set<string> {
  const next = new Set(selected);
  if (!rowSelectable(before) && rowSelectable(after)) next.add(after.key);
  return next;
}

// After a 409 stale: what was unticked stays unticked, rows new to the
// selection are ticked, a row that now has a problem is not.
export function selectedAfterStale(
  before: readonly PriceAdjustmentPreviewRow[],
  selected: ReadonlySet<string>,
  fresh: readonly (PriceAdjustmentPreviewRow & { ownProblem?: string | null })[]
): Set<string> {
  const known = new Set(before.map((r) => r.key));
  return new Set(selectableKeys(fresh).filter((key) => !known.has(key) || selected.has(key)));
}

// POST /price-adjustments' rows: the ticked rows with the price the preview
// showed, and a row's Egen ändring when it has one. A row with a problem is
// never sent.
export function rowsPayload(
  rows: readonly (PriceAdjustmentPreviewRow & { ownValue?: number | null; ownProblem?: string | null })[],
  selected: ReadonlySet<string>
): { key: string; oldPrice: number; value?: number }[] {
  return rows
    .filter((r) => rowSelectable(r) && selected.has(r.key))
    .map((r) => ({ key: r.key, oldPrice: r.oldPrice, ...(r.ownValue !== undefined && r.ownValue !== null ? { value: r.ownValue } : {}) }));
}

// How many of the rows have an Egen ändring of their own.
export function ownValueCount(rows: readonly { ownValue?: number | null }[]): number {
  return rows.filter((r) => r.ownValue !== undefined && r.ownValue !== null).length;
}

const count = (n: number) => n.toLocaleString("sv-SE");
const prices = (n: number) => (n === 1 ? "1 pris" : `${count(n)} priser`);

// "48 priser, 46 markerade, 3 med egen ändring, 2 kan inte justeras".
export function previewSummary(
  rows: readonly (PriceAdjustmentPreviewRow & { ownValue?: number | null; ownProblem?: string | null })[],
  selectedCount: number
): string {
  const problems = rows.filter((r) => !rowSelectable(r)).length;
  const own = ownValueCount(rows);
  const parts = [prices(rows.length), selectedCount === 1 ? "1 markerat" : `${count(selectedCount)} markerade`];
  if (own > 0) parts.push(`${count(own)} med egen ändring`);
  if (problems > 0) parts.push(`${count(problems)} kan inte justeras`);
  return parts.join(", ");
}

export function alreadyPlannedWarning(alreadyPlannedCount: number): string | null {
  if (alreadyPlannedCount <= 0) return null;
  return `${count(alreadyPlannedCount)} av priserna har redan en planerad justering — den som genomförs sist hoppar över dem.`;
}

// --- Spara ---

// Gäller från today is applied when it is saved; a later day is planned.
export function appliesNow(validFrom: string, today: string): boolean {
  return validFrom === today;
}

export function saveLabel(validFrom: string, today: string): "Genomför" | "Planera" {
  return appliesNow(validFrom, today) ? "Genomför" : "Planera";
}

// Why the save is refused before it is sent (null = it may be sent).
export function validFromProblem(validFrom: string, today: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(validFrom)) return "Ange Gäller från.";
  if (validFrom < today) return "Gäller från kan inte vara före i dag.";
  return null;
}

export function confirmSaveText(selectedCount: number, validFrom: string, today: string, ownCount = 0): string {
  const own = ownCount > 0 ? ` ${ownCount === 1 ? "Ett av dem har" : `${count(ownCount)} av dem har`} egen ändring.` : "";
  return appliesNow(validFrom, today)
    ? `Genomför prisjusteringen nu? ${prices(selectedCount)} ändras direkt.${own}`
    : `Planera prisjusteringen? ${prices(selectedCount)} ändras ${validFrom}.${own}`;
}

// The fresh preview a 409 price-adjustment-stale carries in its body.
export function stalePreviewOf(body: unknown): PriceAdjustmentPreview | null {
  const preview = (body as { preview?: Partial<PriceAdjustmentPreview> } | null | undefined)?.preview;
  if (!preview || !Array.isArray(preview.rows)) return null;
  return {
    rows: preview.rows,
    currencies: Array.isArray(preview.currencies) ? preview.currencies : [],
    alreadyPlannedCount: typeof preview.alreadyPlannedCount === "number" ? preview.alreadyPlannedCount : 0,
  };
}

// --- Listan och kortet ---

// A row of a cancelled adjustment was never applied: it stays `pending` in
// the API, but "Väntar" would say it still may be.
export function rowOutcomeLabel(outcome: PriceAdjustmentRowOutcome, status: PriceAdjustmentStatus): string {
  if (outcome === "pending" && status === "cancelled") return "Inte genomförd";
  return PRICE_ADJUSTMENT_OUTCOME_LABELS[outcome];
}

// A planned adjustment whose Gäller från has passed: the job applies it just
// after midnight, so one still planned the next day could not be applied
// (the API log says why) — shown, rather than left looking like any planned.
export function isOverdue(adjustment: { status: PriceAdjustmentStatus; validFrom: string }, today: string): boolean {
  return adjustment.status === "planned" && adjustment.validFrom < today;
}

export function statusLabel(adjustment: { status: PriceAdjustmentStatus; validFrom: string }, today: string): string {
  return isOverdue(adjustment, today) ? "Planerad, försenad" : PRICE_ADJUSTMENT_STATUS_LABELS[adjustment.status];
}

// "48 genomförda, 2 överhoppade" — the outcomes that have rows.
export function rowCountsText(counts: PriceAdjustmentRowCounts, status?: PriceAdjustmentStatus): string {
  const parts: string[] = [];
  if (counts.pending > 0)
    parts.push(status === "cancelled" ? `${count(counts.pending)} inte ${counts.pending === 1 ? "genomförd" : "genomförda"}` : `${count(counts.pending)} väntar`);
  if (counts.applied > 0) parts.push(counts.applied === 1 ? "1 genomförd" : `${count(counts.applied)} genomförda`);
  if (counts.skipped > 0) parts.push(counts.skipped === 1 ? "1 överhoppad" : `${count(counts.skipped)} överhoppade`);
  if (counts.undone > 0) parts.push(counts.undone === 1 ? "1 ångrad" : `${count(counts.undone)} ångrade`);
  if (counts.undoSkipped > 0) parts.push(`${count(counts.undoSkipped)} inte ${counts.undoSkipped === 1 ? "ångrad" : "ångrade"}`);
  return parts.length > 0 ? parts.join(", ") : "Inga rader";
}

// Who applied it: the user, or the job when a planned adjustment came due.
export function appliedByText(adjustment: Pick<PriceAdjustmentListRow, "appliedAt" | "appliedBy" | "appliedByName">): string | null {
  if (!adjustment.appliedAt) return null;
  if (!adjustment.appliedBy) return "av jobbet";
  return adjustment.appliedByName ? `av ${adjustment.appliedByName}` : "av en borttagen användare";
}

// The actions a card offers by status (the API holds the same rules).
export function adjustmentActions(status: PriceAdjustmentStatus): { apply: boolean; cancel: boolean; undo: boolean } {
  return { apply: status === "planned", cancel: status === "planned", undo: status === "applied" };
}

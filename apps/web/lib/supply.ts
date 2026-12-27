// Order på det som saknas (KO → TO → inköp, etapp 1): the kundorder's preview
// (GET /sales-orders/:id/supply) and what the dialog sends back. The server
// decides everything — what is made, bought, where the rows go, the dates —
// and this file only words it and builds the payload from what was SHOWN
// (`expected` is the preview's own, never rebuilt here). Mirrors the API's
// planning/service/supply.ts.
import type { DtcPromise } from "./types";

export type SupplyKind = "purchase" | "subcontract";

export interface SupplyLine {
  key: string;
  articleId: string;
  articleNumber: string;
  articleName: string;
  quantity: number;
  needDate: string | null;
  deliveryDate: string | null;
  late: boolean;
  sequenceNo: number | null;
  batchKey: string | null;
}

export interface SupplyGroup {
  key: string;
  kind: SupplyKind;
  supplierId: string;
  supplierName: string;
  target: { purchaseOrderId: string; orderNumber: string; currency: string; exchangeRate: number; expectedDeliveryDate: string | null } | null;
  orderDate: string | null;
  lines: SupplyLine[];
}

export type SupplyRefillReason = "demand" | "reorder_point" | "safety_stock" | "forecast" | "undated";

export interface SupplyRefill {
  key: string;
  kind: "purchase" | "manufacture";
  quantity: number;
  needDate: string | null;
  // The ISO week (its Monday) the proposal is grouped in; null = undated.
  needWeek: string | null;
  latestDate: string | null;
  late: boolean;
  reason: SupplyRefillReason;
}

export interface SupplyExpected {
  deliveryDate: string | null;
  orders: { articleId: string; quantity: number; level: number }[];
  purchases: { articleId: string; supplierId: string; quantity: number }[];
  lego: { articleId: string; sequenceNo: number; supplierId: string; quantity: number }[];
  targets: { supplierId: string; kind: SupplyKind; purchaseOrderId: string | null }[];
}

export type SupplyRowState = "make" | "buy" | "stock" | "covered" | "none";

export interface SupplyPreview {
  salesOrderId: string;
  orderNumber: string;
  orderStatus: string;
  promisedDeliveryDate: string | null;
  deliveryDate: string | null;
  shipDate: string | null;
  usesAlternatives: boolean;
  // Håller / Håller inte on the rows' dates, null without one.
  promise: DtcPromise | null;
  // Kundens önskade datum — null when the order has no wish or it equals
  // Leveransdatum (planning/service/supply.ts).
  wish: DtcPromise | null;
  rows: { rowKey: string; articleId: string; articleNumber: string; articleName: string; quantity: number; readyDate: string | null; supply: SupplyRowState }[];
  manufacture: { key: string; rowKey: string; level: number; articleId: string; articleNumber: string; articleName: string; quantity: number; readyDate: string }[];
  groups: SupplyGroup[];
  withoutSupplier: { articleId: string; articleNumber: string; articleName: string; quantity: number; kind: SupplyKind; sequenceNo: number | null }[];
  stock: {
    articleId: string;
    articleNumber: string;
    articleName: string;
    type: "purchased" | "manufactured";
    shortQuantity: number;
    // The week (its Monday) up to which Fyll på nu is expected to make the
    // article's proposals — the preview's estimate; the server decides when
    // the orders exist.
    horizonWeek: string;
    // The order's own need of the article is undated: the undated proposal
    // is then expected to be made too.
    undatedNeed: boolean;
    refills: SupplyRefill[] | null;
  }[];
  notes: string[];
  expected: SupplyExpected;
  counts: { manufacturingOrders: number; purchaseOrders: number; lines: number };
}

export interface CreateSupplyResult {
  salesOrderId: string;
  orderNumber: string;
  deliveryDate: string | null;
  manufacturingOrders: { id: string; orderNumber: string; articleNumber: string; quantity: number; level: number; salesOrderRowId: string | null }[];
  purchaseOrders: { id: string; orderNumber: string; supplierId: string; supplierName: string; kind: SupplyKind; created: boolean; rowCount: number }[];
  warnings: string[];
  refill: {
    purchaseOrders: { id: string; orderNumber: string; supplierId: string; supplierName: string; rowCount: number }[];
    manufacturingOrders: { id: string; orderNumber: string; articleNumber: string; releaseWarnings: string[] }[];
    errors: { articleId: string; articleNumber: string; message: string }[];
    // Skapa ordrar's own warnings: an IO row that arrives after the need, a
    // TO that cannot finish before it. The refill is dated against the new
    // TO's real start, so a late one is normal — shown with the others.
    warnings: { orderNumber: string; articleNumber: string; demandDate: string; deliveryDate: string; message: string }[];
    // Ticked articles the fresh proposals had nothing for any more.
    notNeeded: { articleId: string; articleNumber: string }[];
  } | null;
}

// The kundorder statuses the action is for (the reservation's).
export const SUPPLY_ORDER_STATUSES = ["confirmed", "in_production"] as const;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The card's line: what the action would create — null when nothing is missing.
export function supplyHintText(counts: SupplyPreview["counts"]): string | null {
  const parts: string[] = [];
  if (counts.manufacturingOrders > 0) parts.push(plural(counts.manufacturingOrders, "tillverkningsorder", "tillverkningsordrar"));
  if (counts.lines > 0) parts.push(`${plural(counts.lines, "inköpsrad", "inköpsrader")} hos ${plural(counts.purchaseOrders, "leverantör", "leverantörer")}`);
  if (parts.length === 0) return null;
  return `Saknar order: ${parts.join(" och ")}`;
}

// The create button: "Skapa 2 TO och 3 IO" (an IO = a supplier's order, a
// draft the rows go on included).
export function supplyButtonLabel(preview: Pick<SupplyPreview, "counts">): string {
  const parts: string[] = [];
  if (preview.counts.manufacturingOrders > 0) parts.push(`${preview.counts.manufacturingOrders} TO`);
  if (preview.counts.purchaseOrders > 0) parts.push(`${preview.counts.purchaseOrders} IO`);
  return parts.length === 0 ? "Skapa" : `Skapa ${parts.join(" och ")}`;
}

export function supplyHasWork(preview: { manufacture: readonly unknown[]; groups: readonly SupplyGroup[] }): boolean {
  return preview.manufacture.length > 0 || preview.groups.length > 0;
}

// Something to look at: work, a lagerstyrd article to fill up, a line without
// a supplier or a note. A TO that lacks nothing never opens the dialog by
// itself (Underartiklar on the form).
export function supplyHasContent(
  preview: Pick<ManufacturingSupplyPreview, "manufacture" | "groups" | "stock" | "withoutSupplier" | "notes">
): boolean {
  return supplyHasWork(preview) || preview.stock.length > 0 || preview.withoutSupplier.length > 0 || preview.notes.length > 0;
}

// Sätt orderns leveransdatum: on when the order has no date or the computed
// one is later than the promise (the promise no longer holds); off when the
// order already promises the date or a later one.
export function defaultSetDeliveryDate(preview: Pick<SupplyPreview, "deliveryDate" | "promisedDeliveryDate">): boolean {
  if (preview.deliveryDate === null) return false;
  return preview.promisedDeliveryDate === null || preview.deliveryDate > preview.promisedDeliveryDate;
}

// Who may: a TO needs Försäljning or Tillverkning on the kundorder (the
// reservation's rule) and Tillverkning on a TO, an IO Inköp or Tillverkning
// (the server's rule, checked there too) — the text says what is missing,
// null = the user may create everything shown.
export function supplyPermissionProblem(
  preview: { manufacture: readonly unknown[]; groups: readonly SupplyGroup[] },
  can: { makeOrders: boolean; buy: boolean },
  makeOrdersNeeds = "Försäljning eller Tillverkning"
): string | null {
  if (preview.manufacture.length > 0 && !can.makeOrders) return `Tillverkningsordrarna kräver behörighet ${makeOrdersNeeds}.`;
  if (preview.groups.length > 0 && !can.buy) return "Inköpsordrarna kräver behörighet Inköp eller Tillverkning.";
  return null;
}

export const SUPPLY_ROW_LABELS: Record<SupplyRowState, string> = {
  make: "Tillverkas",
  buy: "Köps",
  stock: "Lagerstyrd",
  covered: "Täcks redan",
  none: "Inget datum",
};

export const REFILL_REASON_LABELS: Record<SupplyRefillReason, string> = {
  demand: "behov",
  reorder_point: "beställningspunkt",
  safety_stock: "säkerhetslager",
  forecast: "prognos",
  undated: "behov utan datum",
};

// Påfyllnaden (2026-12-13): what is ticked is the ARTICLE (Fyll på nu), not
// the proposals shown under it. The server makes the article's proposals as
// they are AFTER the new orders exist — the new TO moves its material's need
// to its own start, so the shown proposals' weeks (their keys) no longer
// exist then. The kind is what the list showed (purchase or manufacture; an
// article's proposals are all of one kind) and decides the permission.
export function refillKindOf(item: Pick<SupplyPreview["stock"][number], "refills">): "purchase" | "manufacture" | null {
  return item.refills?.[0]?.kind ?? null;
}

// Fyll på nu makes what is needed up to the order's need: the safety stock
// and the reorder point always, a proposal in a week on or before the
// horizon week — the API's withinRefillHorizon, mirrored. A proposal beyond
// it (a later week, the undated one) is expected to stay in Inköpsförslag /
// Tillverkningsförslag. An estimate: the server counts again once the
// orders exist, and the new TO's real start can move the week.
// A MIRROR of the API's rule: always !withinRefillHorizon for the same
// arguments (web-supply.test.ts runs one case matrix through both).
export function refillStaysInList(refill: Pick<SupplyRefill, "reason" | "needWeek">, horizonWeek: string, undatedNeed: boolean): boolean {
  if (refill.reason === "safety_stock" || refill.reason === "reorder_point") return false;
  return refill.needWeek === null ? !undatedNeed : refill.needWeek > horizonWeek;
}

// The ticked articles as the API takes them — only those with a proposal.
function tickedRefills(stock: SupplyPreview["stock"], refillArticles: ReadonlySet<string>) {
  return stock.flatMap((item) => {
    const kind = refillKindOf(item);
    return kind && refillArticles.has(item.articleId) ? [{ articleId: item.articleId, kind }] : [];
  });
}

// "A", "A och B", "A, B och C".
function listed(values: string[]): string {
  return values.length <= 1 ? values.join("") : `${values.slice(0, -1).join(", ")} och ${values[values.length - 1]}`;
}

type RefillResult = NonNullable<CreateSupplyResult["refill"]>;

// An article number is never printed empty.
const numberOrUnknown = (articleNumber: string) => articleNumber || "en okänd artikel";

// The result's neutral line: ticked articles that needed no refill any more
// once the orders were made (someone else ordered, the new orders changed
// the picture, or only needs later than the order's are left — those stay in
// the lists). Not an error. null = none.
export function refillNotNeededText(notNeeded: RefillResult["notNeeded"] | undefined): string | null {
  const numbers = (notNeeded ?? []).map((a) => a.articleNumber).filter((n) => n !== "");
  if (numbers.length === 0) return null;
  return `${listed(numbers)} behöver inte fyllas på längre.`;
}

// The result's error line: a refill Skapa ordrar could not make, with the
// reason per article and where to do it instead. null = none.
export function refillErrorText(errors: RefillResult["errors"]): string | null {
  if (errors.length === 0) return null;
  return `Påfyllnaden kunde inte skapas för ${errors.map((e) => `${numberOrUnknown(e.articleNumber)} (${e.message})`).join(", ")}. Skapa den i Inköpsförslag eller Tillverkningsförslag.`;
}

// The result's warnings in one list: the supply's own (already texts) and
// the refill's — Skapa ordrar's late rows ("IO-1026 · 100134-1: …", as the lists write them) and the
// release warnings of a TO the refill made, prefixed with its number as the
// supply's own are.
export function supplyResultWarnings(result: { warnings: string[]; refill: Pick<RefillResult, "warnings" | "manufacturingOrders"> | null }): string[] {
  return [
    ...result.warnings,
    ...(result.refill?.warnings ?? []).map((w) => `${w.orderNumber} · ${numberOrUnknown(w.articleNumber)}: ${w.message}`),
    ...(result.refill?.manufacturingOrders ?? []).flatMap((mo) => mo.releaseWarnings.map((w) => `${mo.orderNumber}: ${w}`)),
  ];
}

// POST /sales-orders/:id/supply — the shown preview's `expected`, as it came.
export function supplyPayload(
  preview: Pick<SupplyPreview, "expected" | "stock">,
  options: { lockPlans: boolean; setDeliveryDate: boolean; refillArticles: ReadonlySet<string> }
) {
  return {
    expected: preview.expected,
    lockPlans: options.lockPlans,
    setDeliveryDate: options.setDeliveryDate,
    refills: tickedRefills(preview.stock, options.refillArticles),
  };
}

// --- The TO card (etapp 2): GET/POST /manufacturing-orders/:id/supply --------

// A semi-finished TO the action makes (the API's missing-components.ts row).
export interface ManufacturingSupplyOrder {
  key: string;
  parentKey: string | null;
  level: number;
  articleId: string;
  articleNumber: string;
  articleName: string;
  quantity: number;
  dueDate: string | null;
  late: boolean;
  needDate: string | null;
}

export interface ManufacturingSupplyPreview {
  manufacturingOrderId: string;
  orderNumber: string;
  orderStatus: string;
  articleNumber: string;
  manufacture: ManufacturingSupplyOrder[];
  groups: SupplyGroup[];
  withoutSupplier: SupplyPreview["withoutSupplier"];
  stock: SupplyPreview["stock"];
  notes: string[];
  expected: SupplyExpected;
  counts: SupplyPreview["counts"];
}

export interface CreateManufacturingSupplyResult {
  manufacturingOrderId: string;
  orderNumber: string;
  manufacturingOrders: { id: string; orderNumber: string; articleNumber: string; quantity: number; level: number }[];
  purchaseOrders: CreateSupplyResult["purchaseOrders"];
  warnings: string[];
  refill: CreateSupplyResult["refill"];
}

// The TO statuses the action is for (an open TO — the planned (legacy) and
// the closed ones have nothing).
export const MANUFACTURING_SUPPLY_STATUSES = ["released", "in_progress"] as const;

// POST /manufacturing-orders/:id/supply — the shown preview's `expected`.
export function manufacturingSupplyPayload(preview: Pick<ManufacturingSupplyPreview, "expected" | "stock">, refillArticles: ReadonlySet<string>) {
  return { expected: preview.expected, refills: tickedRefills(preview.stock, refillArticles) };
}

import { deliveryStockShortages, type DeliveryStockBalance } from "./deliveryStock";
import { compressSerialNumbers } from "./serials";
import { toUnitQuantity, type UnitFactor } from "./units";
import type { ArticleType, InvoiceRowStockLocation } from "./types";

// Dra från lagret på fakturan: which rows Utfärda draws, the question when
// the stock does not cover them, and what was taken from where afterwards.
// Pure: no React, no fetch (test web-invoice-stock.test.ts). The rows' rule is
// the API's (invoice-stock.ts): an article that bills no order row and no
// shipment — an order row's goods left with its utleverans.

export interface InvoiceStockRow {
  id: string;
  articleId: string | null;
  articleNumber: string | null;
  articleType?: ArticleType | null;
  salesOrderRowId: string | null;
  shipmentId: string | null;
  // The article's base unit, as the API stores the row.
  quantity: string | number;
}

// Tjänster are never stocked.
export function drawnInvoiceRows<T extends InvoiceStockRow>(rows: readonly T[]): T[] {
  return rows.filter(
    (r) => r.articleId !== null && r.salesOrderRowId === null && r.shipmentId === null && r.articleType !== "service"
  );
}

// The sentence in the Utfärda question, null when the stock covers the rows.
// A warning, never a stop: the server books the shortage as a minus.
export function invoiceShortageText(
  rows: readonly InvoiceStockRow[],
  balancesByArticle: Readonly<Record<string, readonly DeliveryStockBalance[]>> | null
): string | null {
  const drawn = drawnInvoiceRows(rows);
  const short = deliveryStockShortages(
    drawn.map((r) => ({
      id: r.id,
      articleId: r.articleId!,
      articleType: r.articleType ?? "purchased",
      quantity: Number(r.quantity),
      locationId: null,
    })),
    balancesByArticle
  );
  const names = [...new Set(drawn.filter((r) => short[r.id]).map((r) => r.articleNumber ?? "artikeln"))];
  if (names.length === 0) return null;
  const listed = names.length > 5 ? `${names.slice(0, 5).join(", ")} m.fl.` : names.join(", ");
  return `Saldot räcker inte för ${listed} och går minus om du fortsätter.`;
}

const fmt = (n: number) => n.toLocaleString("sv-SE", { maximumFractionDigits: 4 });

// "Från lagret: Huvudlager — A1: 5 st (batch L-778: 3, L-779: 2)", in the
// row's unit. Null when the row moved nothing.
export function invoiceRowStockText(
  parts: readonly InvoiceRowStockLocation[],
  opts: {
    unitCode: string | null;
    unitFactor: UnitFactor;
    returned: boolean;
    place: (warehouseName: string, locationName: string) => string;
  }
): string | null {
  if (parts.length === 0) return null;
  const quantity = (n: number) => fmt(toUnitQuantity(n, opts.unitFactor));
  const places = new Map<string, InvoiceRowStockLocation[]>();
  for (const part of parts) {
    const name = opts.place(part.warehouseName, part.locationName);
    places.set(name, [...(places.get(name) ?? []), part]);
  }
  const texts = [...places].map(([name, held]) => {
    const total = held.reduce((sum, part) => sum + part.quantity, 0);
    const batches = held.filter((part) => part.batchKind === "batch" && part.batchNumber !== null);
    const serials = held.flatMap((part) => (part.batchKind === "serial" && part.batchNumber !== null ? [part.batchNumber] : []));
    const details = [
      batches.length === 1 && held.length === 1
        ? `batch ${batches[0]!.batchNumber}`
        : batches.length > 0
          ? `batch ${batches.map((part) => `${part.batchNumber}: ${quantity(part.quantity)}`).join(", ")}`
          : null,
      serials.length > 0 ? `serienummer ${compressSerialNumbers(serials)}` : null,
    ].filter((text): text is string => text !== null);
    return `${name}: ${quantity(total)}${opts.unitCode ? ` ${opts.unitCode}` : ""}${details.length > 0 ? ` (${details.join("; ")})` : ""}`;
  });
  return `${opts.returned ? "Tillbaka i lagret" : "Från lagret"}: ${texts.join(", ")}`;
}

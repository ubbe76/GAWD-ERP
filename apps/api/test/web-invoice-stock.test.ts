import { describe, expect, it } from "vitest";
import { drawnInvoiceRows, invoiceRowStockText, invoiceShortageText, type InvoiceStockRow } from "../../web/lib/invoiceStock";
import type { InvoiceRowStockLocation } from "../../web/lib/types";

// Dra från lagret on the invoice card: which rows Utfärda draws, the shortage
// in its question, and where the goods were taken from afterwards.

const row = (id: string, over: Partial<InvoiceStockRow> = {}): InvoiceStockRow => ({
  id,
  articleId: `article-${id}`,
  articleNumber: `ART-${id}`,
  articleType: "purchased",
  salesOrderRowId: null,
  shipmentId: null,
  quantity: "5.0000",
  ...over,
});
const balance = (articleId: string, quantityOnHand: number, locationBlocked = false) => ({
  articleId,
  locationId: "l1",
  quantityOnHand: String(quantityOnHand),
  locationBlocked,
});

describe("the rows Utfärda draws", () => {
  it("are the ones with a stocked article that bill no order row and no freight", () => {
    const rows = [
      row("1"),
      row("2", { salesOrderRowId: "so-row" }),
      row("3", { shipmentId: "shipment" }),
      row("4", { articleId: null, articleType: null }),
      row("5", { articleType: "service" }),
    ];
    expect(drawnInvoiceRows(rows).map((r) => r.id)).toEqual(["1"]);
  });
});

describe("the shortage in the question", () => {
  it("names the articles the usable stock does not cover, over all their rows", () => {
    const rows = [row("1"), row("1b", { articleId: "article-1", articleNumber: "ART-1" }), row("2")];
    const balances = { "article-1": [balance("article-1", 8), balance("article-1", 50, true)], "article-2": [balance("article-2", 5)] };
    expect(invoiceShortageText(rows, balances)).toBe("Saldot räcker inte för ART-1 och går minus om du fortsätter.");
    expect(invoiceShortageText([row("2")], balances)).toBeNull();
    // An article with no stock at all has no balance row.
    expect(invoiceShortageText([row("9")], balances)).toBe("Saldot räcker inte för ART-9 och går minus om du fortsätter.");
  });

  it("says nothing while the balances are unknown, and cuts a long list", () => {
    expect(invoiceShortageText([row("1")], null)).toBeNull();
    expect(invoiceShortageText(["1", "2", "3", "4", "5", "6"].map((id) => row(id)), {})).toBe(
      "Saldot räcker inte för ART-1, ART-2, ART-3, ART-4, ART-5 m.fl. och går minus om du fortsätter."
    );
  });
});

describe("where the row was taken from", () => {
  const part = (over: Partial<InvoiceRowStockLocation>): InvoiceRowStockLocation => ({
    warehouseName: "Huvudlager",
    locationName: "A1",
    quantity: 5,
    batchNumber: null,
    batchKind: null,
    ...over,
  });
  const opts = { unitCode: "st", unitFactor: null, returned: false, place: (warehouse: string, name: string) => `${warehouse} — ${name}` };

  it("is one entry per place, in the row's unit", () => {
    expect(invoiceRowStockText([], opts)).toBeNull();
    expect(invoiceRowStockText([part({}), part({ locationName: "B2", quantity: 2 })], opts)).toBe(
      "Från lagret: Huvudlager — A1: 5 st, Huvudlager — B2: 2 st"
    );
    expect(invoiceRowStockText([part({ quantity: 20 })], { ...opts, unitCode: "fp", unitFactor: "10" })).toMatch(/A1: (2|200) fp$/);
    expect(invoiceRowStockText([part({})], { ...opts, returned: true })).toBe("Tillbaka i lagret: Huvudlager — A1: 5 st");
  });

  it("names the batches and the serial numbers", () => {
    expect(invoiceRowStockText([part({ batchNumber: "L-1", batchKind: "batch" })], opts)).toBe("Från lagret: Huvudlager — A1: 5 st (batch L-1)");
    expect(
      invoiceRowStockText([part({ batchNumber: "L-1", batchKind: "batch", quantity: 3 }), part({ batchNumber: "L-2", batchKind: "batch", quantity: 2 })], opts)
    ).toBe("Från lagret: Huvudlager — A1: 5 st (batch L-1: 3, L-2: 2)");
    expect(
      invoiceRowStockText(["SN-1", "SN-2", "SN-3"].map((batchNumber) => part({ batchNumber, batchKind: "serial", quantity: 1 })), opts)
    ).toBe("Från lagret: Huvudlager — A1: 3 st (serienummer SN-1–SN-3)");
  });
});

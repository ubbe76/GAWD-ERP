import { describe, expect, it } from "vitest";
import {
  PRICE_ADJUSTMENT_KINDS as SHARED_KINDS,
  PRICE_ADJUSTMENT_KIND_LABELS as SHARED_KIND_LABELS,
  PRICE_ADJUSTMENT_PERCENT_MAX as SHARED_PERCENT_MAX,
  PRICE_ADJUSTMENT_PERCENT_MIN as SHARED_PERCENT_MIN,
  PRICE_ADJUSTMENT_ROUNDINGS as SHARED_ROUNDINGS,
  PRICE_ADJUSTMENT_ROUNDING_LABELS as SHARED_ROUNDING_LABELS,
  PRICE_ADJUSTMENT_ROW_OUTCOMES,
  PRICE_ADJUSTMENT_ROW_REASONS,
  PRICE_ADJUSTMENT_STATUSES as SHARED_STATUSES,
  PRICE_ADJUSTMENT_STATUS_LABELS as SHARED_STATUS_LABELS,
  createPriceAdjustmentSchema,
  numericMax,
  previewPriceAdjustmentSchema,
} from "@navet/shared";
import { PRICE_ADJUSTMENT_KIND_WRITE as API_KIND_WRITE, PRICE_ADJUSTMENT_WRITE as API_WRITE } from "../src/modules/auth/middleware/access-rules.js";
import * as apiRule from "../src/modules/price-adjustment/service/adjust-price.js";
import { canOpen, pageAccessFor } from "../../web/lib/pageAccess";
import {
  PRICE_ADJUSTMENT_AMOUNT_MAX,
  PRICE_ADJUSTMENT_KINDS,
  PRICE_ADJUSTMENT_KIND_LABELS,
  PRICE_ADJUSTMENT_KIND_WRITE,
  PRICE_ADJUSTMENT_OUTCOME_LABELS,
  PRICE_ADJUSTMENT_PERCENT_MAX,
  PRICE_ADJUSTMENT_PERCENT_MIN,
  PRICE_ADJUSTMENT_REASON_LABELS,
  PRICE_ADJUSTMENT_ROUNDINGS,
  PRICE_ADJUSTMENT_ROUNDING_LABELS,
  PRICE_ADJUSTMENT_STATUSES,
  PRICE_ADJUSTMENT_STATUS_LABELS,
  PRICE_ADJUSTMENT_WRITE,
  adjustPrice,
  adjustmentActions,
  adjustmentCurrency,
  alreadyPlannedWarning,
  appliedByText,
  canWritePriceKind,
  changeProblem,
  changeValueOf,
  confirmSaveText,
  editedRow,
  editedRows,
  emptyPriceAdjustmentForm,
  formFromAdjustment,
  formatChange,
  formatRowChange,
  hasStaffelRows,
  ownValueCount,
  ownValueProblem,
  partnerColumnLabel,
  priceProblem,
  previewBodyOf,
  previewSummary,
  rowChange,
  isOverdue,
  rowCountsText,
  rowOutcomeLabel,
  roundPrice,
  rowsPayload,
  saveLabel,
  selectableKeys,
  selectedAfterOwnChange,
  selectedAfterStale,
  selectionFieldsOf,
  selectionOf,
  selectionSummary,
  stalePreviewOf,
  statusLabel,
  validFromProblem,
  writablePriceKinds,
  type PriceAdjustmentPreviewRow,
} from "../../web/lib/priceAdjustment";

// Prisjustering i bulk — the web's pure rules (lib/priceAdjustment.ts): the
// mirror of the shared contract and of the API's rule per price kind, the
// selection and change the pages send, the preview's ticks and the texts.

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const TODAY = "2026-12-17";

const user = (...permissions: string[]) => ({ role: "user" as const, permissions: permissions as never[] });
const admin = { role: "admin" as const, permissions: [] as never[] };

const NBSP = / /g;
const plain = (text: string) => text.replace(NBSP, " ");

function previewRow(key: string, patch: Partial<PriceAdjustmentPreviewRow> = {}): PriceAdjustmentPreviewRow {
  return {
    key,
    articleId: ID_A,
    articleNumber: "A-1",
    articleName: "Artikel",
    partner: null,
    fromQuantity: 1,
    currency: "SEK",
    oldPrice: 100,
    newPrice: 105,
    problem: null,
    alreadyPlanned: false,
    ...patch,
  };
}

describe("the mirror of the shared contract", () => {
  it("has the same kinds, roundings, statuses and labels", () => {
    expect(PRICE_ADJUSTMENT_KINDS).toEqual(SHARED_KINDS);
    expect(PRICE_ADJUSTMENT_KIND_LABELS).toEqual(SHARED_KIND_LABELS);
    expect(PRICE_ADJUSTMENT_ROUNDINGS).toEqual(SHARED_ROUNDINGS);
    expect(PRICE_ADJUSTMENT_ROUNDING_LABELS).toEqual(SHARED_ROUNDING_LABELS);
    expect(PRICE_ADJUSTMENT_STATUSES).toEqual(SHARED_STATUSES);
    expect(PRICE_ADJUSTMENT_STATUS_LABELS).toEqual(SHARED_STATUS_LABELS);
    expect(Object.keys(PRICE_ADJUSTMENT_OUTCOME_LABELS).sort()).toEqual([...PRICE_ADJUSTMENT_ROW_OUTCOMES].sort());
    expect(Object.keys(PRICE_ADJUSTMENT_REASON_LABELS).sort()).toEqual([...PRICE_ADJUSTMENT_ROW_REASONS].sort());
  });

  it("has the same limits on the change", () => {
    expect(PRICE_ADJUSTMENT_PERCENT_MIN).toBe(SHARED_PERCENT_MIN);
    expect(PRICE_ADJUSTMENT_PERCENT_MAX).toBe(SHARED_PERCENT_MAX);
    expect(PRICE_ADJUSTMENT_AMOUNT_MAX).toBe(numericMax(14, 4));
  });
});

describe("behörighet per pristyp", () => {
  it("mirrors the API's rules", () => {
    expect(PRICE_ADJUSTMENT_WRITE).toEqual(API_WRITE);
    expect(PRICE_ADJUSTMENT_KIND_WRITE).toEqual(API_KIND_WRITE);
  });

  it("offers only the kinds the user may write — price lists only an admin", () => {
    expect(writablePriceKinds(admin)).toEqual(["supplier", "standard", "sales", "price_list", "customer"]);
    expect(writablePriceKinds(user("artiklar"))).toEqual(["supplier", "standard", "sales"]);
    expect(writablePriceKinds(user("inkop"))).toEqual(["supplier"]);
    expect(writablePriceKinds(user("forsaljning"))).toEqual(["customer"]);
    expect(writablePriceKinds(user("artiklar", "inkop", "forsaljning"))).toEqual(["supplier", "standard", "sales", "customer"]);
    expect(writablePriceKinds(user("tillverkning"))).toEqual([]);
    expect(writablePriceKinds(user("terminal"))).toEqual([]);
    expect(canWritePriceKind(user("forsaljning"), "price_list")).toBe(false);
  });

  it("the pages follow the API: the log for the office, Ny for whoever may write a kind", () => {
    expect(pageAccessFor("/artiklar/prisjustering")).toEqual(["office"]);
    expect(pageAccessFor(`/artiklar/prisjustering/${ID_A}`)).toEqual(["office"]);
    expect(pageAccessFor("/artiklar/prisjustering/ny")).toEqual(API_WRITE);
    for (const u of [user("artiklar"), user("inkop"), user("forsaljning"), user("tillverkning"), user("ekonomi"), user("terminal"), admin]) {
      // Whoever may open Ny has a kind to choose, and the other way around.
      expect(canOpen(u, "/artiklar/prisjustering/ny")).toBe(writablePriceKinds(u).length > 0);
    }
    expect(canOpen(user("ekonomi"), "/artiklar/prisjustering")).toBe(true);
    expect(canOpen(user("terminal", "artikeloversikt"), "/artiklar/prisjustering")).toBe(false);
  });
});

describe("urvalet", () => {
  it("knows which fields a kind reads", () => {
    expect(selectionFieldsOf("supplier")).toEqual({ currency: true, priceList: false, customer: false });
    expect(selectionFieldsOf("standard")).toEqual({ currency: false, priceList: false, customer: false });
    expect(selectionFieldsOf("sales")).toEqual({ currency: false, priceList: false, customer: false });
    expect(selectionFieldsOf("price_list")).toEqual({ currency: true, priceList: true, customer: false });
    expect(selectionFieldsOf("customer")).toEqual({ currency: true, priceList: false, customer: true });
    expect(PRICE_ADJUSTMENT_KINDS.map(partnerColumnLabel)).toEqual(["Leverantör", null, null, "Prislista", "Kund"]);
  });

  it("sends only what is chosen, and only what the kind reads", () => {
    const empty = emptyPriceAdjustmentForm("standard", TODAY);
    expect(selectionOf(empty)).toEqual({ activeOnly: true });
    const full = {
      ...empty,
      supplierId: ID_A,
      articleGroupIds: [ID_B],
      articleTypes: ["purchased" as const],
      articleCodeId: ID_B,
      search: "  bänk ",
      activeOnly: false,
      currency: "eur",
      priceListId: ID_A,
      customerId: ID_B,
    };
    expect(selectionOf(full)).toEqual({
      supplierId: ID_A,
      articleGroupIds: [ID_B],
      articleTypes: ["purchased"],
      articleCodeId: ID_B,
      search: "bänk",
      activeOnly: false,
    });
    expect(selectionOf({ ...full, kind: "supplier" })).toMatchObject({ currency: "EUR" });
    expect(selectionOf({ ...full, kind: "supplier" })).not.toHaveProperty("priceListId");
    expect(selectionOf({ ...full, kind: "price_list" })).toMatchObject({ currency: "EUR", priceListId: ID_A });
    expect(selectionOf({ ...full, kind: "price_list" })).not.toHaveProperty("customerId");
    expect(selectionOf({ ...full, kind: "customer" })).toMatchObject({ currency: "EUR", customerId: ID_B });
  });

  it("builds a body the API's schema takes, for every kind", () => {
    for (const kind of PRICE_ADJUSTMENT_KINDS) {
      const form = {
        ...emptyPriceAdjustmentForm(kind, TODAY),
        supplierId: ID_A,
        articleGroupIds: [ID_A, ID_B],
        articleTypes: ["purchased" as const, "service" as const],
        currency: "EUR",
        priceListId: ID_A,
        customerId: ID_B,
        value: "-2.5",
      };
      const body = previewBodyOf(form);
      expect(body).not.toBeNull();
      expect(previewPriceAdjustmentSchema.safeParse(body).success).toBe(true);
      const save = { ...body, validFrom: form.validFrom, rows: rowsPayload([previewRow("k1")], new Set(["k1"])) };
      expect(createPriceAdjustmentSchema.safeParse(save).success).toBe(true);
    }
  });

  it("writes the selection as a short text", () => {
    const names = { supplier: "Stål AB", articleGroups: ["1 Plåt", "2 Rör"], articleCode: "A Standard", priceList: "P1 Grossist", customer: "Kund AB" };
    expect(selectionSummary("standard", { activeOnly: true }, { ...names, articleGroups: [] })).toBe("Alla artiklar");
    expect(
      selectionSummary(
        "supplier",
        { supplierId: ID_A, articleGroupIds: [ID_A, ID_B], articleTypes: ["purchased", "service"], search: "rör", currency: "EUR", activeOnly: false },
        names
      )
    ).toBe("Leverantör: Stål AB · Varugrupp: 1 Plåt, 2 Rör · Artikeltyp: Köpt, Tjänst · Sök: ”rör” · Valuta: EUR · även inaktiva artiklar");
    // For the other kinds the supplier is the articles' huvudleverantör.
    expect(selectionSummary("sales", { supplierId: ID_A, activeOnly: true }, names)).toBe("Huvudleverantör: Stål AB");
    expect(selectionSummary("price_list", { priceListId: ID_A, articleCodeId: ID_B, activeOnly: true }, names)).toBe(
      "Prislista: P1 Grossist · Artikelkod: A Standard"
    );
    // A name the registers no longer have.
    expect(selectionSummary("customer", { customerId: ID_A, activeOnly: true }, { ...names, customer: null })).toBe("Kund: (borttagen)");
  });

  it("Ny med samma urval starts from the adjustment, from today, without what is gone", () => {
    const adjustment = {
      kind: "price_list" as const,
      method: "amount" as const,
      value: -2.5,
      rounding: "cent" as const,
      selection: { supplierId: ID_A, articleGroupIds: [ID_A, ID_B], priceListId: ID_B, currency: "EUR", activeOnly: false },
    };
    const form = formFromAdjustment(adjustment, TODAY);
    expect(form).toMatchObject({
      kind: "price_list",
      supplierId: ID_A,
      articleGroupIds: [ID_A, ID_B],
      priceListId: ID_B,
      currency: "EUR",
      activeOnly: false,
      method: "amount",
      value: "-2.5",
      rounding: "cent",
      validFrom: TODAY,
      note: "",
    });
    expect(previewBodyOf(form)).toMatchObject({ kind: "price_list", method: "amount", value: -2.5, selection: adjustment.selection });
    const pruned = formFromAdjustment(adjustment, TODAY, { suppliers: new Set(), articleGroups: new Set([ID_B]), priceLists: new Set([ID_B]) });
    expect(pruned).toMatchObject({ supplierId: "", articleGroupIds: [ID_B], priceListId: ID_B });
  });
});

describe("ändringen", () => {
  it("reads the value field", () => {
    expect(changeValueOf("5")).toBe(5);
    expect(changeValueOf(" -2,5 ")).toBe(-2.5);
    expect(changeValueOf("−3")).toBe(-3);
    expect(changeValueOf("")).toBeNull();
    expect(changeValueOf("abc")).toBeNull();
  });

  it("refuses an empty, zero or out-of-range change before it is sent", () => {
    expect(changeProblem("percent", "")).toBe("Ange en procentsats.");
    expect(changeProblem("amount", "")).toBe("Ange ett belopp.");
    expect(changeProblem("percent", "0")).not.toBeNull();
    expect(changeProblem("percent", "-99.99")).toBeNull();
    expect(changeProblem("percent", "-100")).not.toBeNull();
    expect(changeProblem("percent", "1000")).toBeNull();
    expect(changeProblem("percent", "1000.01")).not.toBeNull();
    expect(changeProblem("amount", "-100")).toBeNull();
    expect(changeProblem("amount", "1e13")).not.toBeNull();
    expect(previewBodyOf({ ...emptyPriceAdjustmentForm("sales", TODAY), value: "" })).toBeNull();
  });

  it("writes the change with its sign", () => {
    expect(plain(formatChange("percent", 5))).toBe("+5 %");
    expect(plain(formatChange("percent", -2.5))).toBe("−2,5 %");
    expect(plain(formatChange("amount", -2, "SEK"))).toBe("−2,00 SEK");
    expect(plain(formatChange("amount", 0.125, "EUR"))).toBe("+0,125 EUR");
    expect(plain(formatChange("amount", 1500))).toBe("+1 500,00");
  });

  it("knows the currency of an amount when the adjustment says it", () => {
    expect(adjustmentCurrency("standard", { activeOnly: true })).toBe("SEK");
    expect(adjustmentCurrency("sales", { activeOnly: true, currency: "EUR" })).toBe("SEK");
    expect(adjustmentCurrency("supplier", { activeOnly: true, currency: "EUR" })).toBe("EUR");
    expect(adjustmentCurrency("customer", { activeOnly: true })).toBeNull();
  });

  it("gives a row's change as an amount and a percentage", () => {
    expect(rowChange({ oldPrice: 100, newPrice: 105 })).toEqual({ amount: 5, percent: 5 });
    expect(rowChange({ oldPrice: 0.3, newPrice: 0.1 })).toEqual({ amount: -0.2, percent: -66.67 });
    expect(rowChange({ oldPrice: 0, newPrice: 2 })).toEqual({ amount: 2, percent: null });
    expect(plain(formatRowChange({ oldPrice: 100, newPrice: 105 }))).toBe("+5,00 (+5 %)");
    expect(plain(formatRowChange({ oldPrice: 50, newPrice: 48.75 }))).toBe("−1,25 (−2,5 %)");
    expect(plain(formatRowChange({ oldPrice: 0, newPrice: 2 }))).toBe("+2,00");
    expect(formatRowChange({ oldPrice: 10, newPrice: 10 })).toBe("±0,00");
  });
});

describe("förhandsgranskningen", () => {
  const rows = [
    previewRow("a"),
    previewRow("b", { fromQuantity: 10 }),
    previewRow("c", { problem: "negative", newPrice: -1 }),
    previewRow("d", { problem: "out_of_range" }),
  ];

  it("ticks every row that can be saved", () => {
    expect(selectableKeys(rows)).toEqual(["a", "b"]);
    expect(hasStaffelRows(rows)).toBe(true);
    expect(hasStaffelRows([previewRow("a")])).toBe(false);
    // A price list's or customer's step may lie below 1.
    expect(hasStaffelRows([previewRow("a"), previewRow("b", { fromQuantity: 0.5 })])).toBe(true);
  });

  it("sends the ticked rows with the price the preview showed, never a row with a problem", () => {
    expect(rowsPayload(rows, new Set(["a", "b", "c", "x"]))).toEqual([
      { key: "a", oldPrice: 100 },
      { key: "b", oldPrice: 100 },
    ]);
    expect(rowsPayload(rows, new Set(["b"]))).toEqual([{ key: "b", oldPrice: 100 }]);
    expect(rowsPayload(rows, new Set())).toEqual([]);
  });

  it("sums the preview up", () => {
    expect(plain(previewSummary(rows, 2))).toBe("4 priser, 2 markerade, 2 kan inte justeras");
    expect(previewSummary([previewRow("a")], 1)).toBe("1 pris, 1 markerat");
    expect(alreadyPlannedWarning(0)).toBeNull();
    expect(alreadyPlannedWarning(3)).toBe("3 av priserna har redan en planerad justering — den som genomförs sist hoppar över dem.");
  });

  it("after a stale save keeps what was unticked, ticks what is new and never a row with a problem", () => {
    const fresh = [
      previewRow("a", { oldPrice: 110 }), // changed price, was ticked
      previewRow("b", { problem: "negative" }), // now a problem
      previewRow("e"), // new in the selection
      previewRow("f"), // was unticked
    ];
    const before = [previewRow("a"), previewRow("b"), previewRow("f")];
    expect([...selectedAfterStale(before, new Set(["a", "b"]), fresh)].sort()).toEqual(["a", "e"]);
  });

  it("reads the fresh preview off the 409's body", () => {
    const preview = { rows: [previewRow("a")], currencies: ["SEK"], alreadyPlannedCount: 1 };
    expect(stalePreviewOf({ error: "x", code: "price-adjustment-stale", preview })).toEqual(preview);
    expect(stalePreviewOf({ error: "x", preview: { rows: [] } })).toEqual({ rows: [], currencies: [], alreadyPlannedCount: 0 });
    expect(stalePreviewOf({ error: "x" })).toBeNull();
    expect(stalePreviewOf(undefined)).toBeNull();
  });
});

describe("prisregeln (spegeln av API:ts adjust-price.ts)", () => {
  it("gives the same new price and problem for every price, value and rounding", () => {
    const prices = [0, 0.01, 0.125, 1, 1.005, 2.175, 7, 8.8, 99.995, 100, 199.5, 245.8333, 1234.5678, 9999999999.9999];
    const values = [-100, -99.99, -33.333, -6.5, -2.5, -0.005, 0, 0.4, 1.1, 2.5556, 4, 10, 25, 1000];
    for (const rounding of PRICE_ADJUSTMENT_ROUNDINGS) {
      for (const price of prices) {
        expect(roundPrice(price, rounding)).toBe(apiRule.roundPrice(price, rounding));
        for (const value of values)
          for (const method of ["percent", "amount"] as const) {
            const web = adjustPrice(price, method, value, rounding);
            expect(web, `${price} ${method} ${value} ${rounding}`).toBe(apiRule.adjustPrice(price, method, value, rounding));
            expect(priceProblem(web)).toBe(apiRule.priceProblem(web));
          }
      }
    }
  });
});

describe("egen ändring", () => {
  const change = { method: "percent" as const, value: 10, rounding: "cent" as const };
  const row = previewRow("a", { oldPrice: 7, newPrice: 7.7 });

  it("an empty field is the adjustment's change", () => {
    expect(editedRow(row, "", change)).toEqual({ ...row, ownText: "", ownValue: null, ownProblem: null });
    expect(editedRow(row, "  ", change)).toMatchObject({ newPrice: 7.7, ownValue: null, ownProblem: null });
  });

  it("computes the row's new price from its own value with the adjustment's rounding", () => {
    expect(editedRow(row, "5", change)).toMatchObject({ ownText: "5", ownValue: 5, newPrice: 7.35, problem: null, ownProblem: null });
    // Comma and the typographic minus read as the main field does; four decimals as the server keeps them.
    expect(editedRow(row, "−33,33333", change)).toMatchObject({ ownValue: -33.3333, newPrice: 4.67 });
    // The adjustment's own value is no own change.
    expect(editedRow(row, "10", change)).toMatchObject({ ownValue: null, newPrice: 7.7 });
    // 0 keeps the price, rounded.
    expect(editedRow(previewRow("b", { oldPrice: 7.123 }), "0", change)).toMatchObject({ ownValue: 0, newPrice: 7.12 });
    expect(editedRow(row, "-2", { method: "amount", value: -6.5, rounding: "none" })).toMatchObject({ ownValue: -2, newPrice: 5 });
  });

  it("a field that cannot be used, or a price that cannot be saved, makes the row unsaveable", () => {
    expect(ownValueProblem("percent", "abc")).toBe("Ange ett tal");
    expect(ownValueProblem("percent", "-100")).toBe("Mellan −99,99 och 1 000 %");
    expect(ownValueProblem("percent", "1000.01")).toBe("Mellan −99,99 och 1 000 %");
    expect(ownValueProblem("percent", "-99.99")).toBeNull();
    expect(ownValueProblem("amount", "-1e11")).toBe("För stort belopp");
    expect(ownValueProblem("amount", "")).toBeNull();
    const bad = editedRow(row, "abc", change);
    expect(bad).toMatchObject({ ownProblem: "Ange ett tal", ownValue: null, newPrice: 7.7 });
    expect(editedRow(row, "-8", { method: "amount", value: 1, rounding: "none" })).toMatchObject({ ownValue: -8, newPrice: -1, problem: "negative" });
    expect(selectableKeys([bad, editedRow(previewRow("b"), "", change)])).toEqual(["b"]);
  });

  it("ticks a row its own change made saveable, and leaves every other tick as it was", () => {
    const amount = { method: "amount" as const, value: -6.5, rounding: "none" as const };
    const negative = previewRow("c", { oldPrice: 6, newPrice: -0.5, problem: "negative" });
    const before = editedRow(negative, "", amount);
    const fixed = editedRow(negative, "-1", amount);
    expect(fixed).toMatchObject({ newPrice: 5, problem: null });
    expect([...selectedAfterOwnChange(before, fixed, new Set(["a"]))].sort()).toEqual(["a", "c"]);
    // A saveable row the user unticked stays unticked.
    const plainRow = editedRow(row, "", change);
    expect([...selectedAfterOwnChange(plainRow, editedRow(row, "5", change), new Set())]).toEqual([]);
    // A row that becomes unsaveable keeps its key: fixed again, it is ticked as before.
    expect([...selectedAfterOwnChange(plainRow, editedRow(row, "abc", change), new Set(["a"]))]).toEqual(["a"]);
  });

  it("sends a row's own value only when it has one, counts and sums them up", () => {
    const rows = editedRows(
      [previewRow("a", { oldPrice: 7 }), previewRow("b", { oldPrice: 8 }), previewRow("c", { oldPrice: 6 }), previewRow("d", { oldPrice: 5 })],
      { a: "5", b: "10", c: "abc" },
      change
    );
    expect(rowsPayload(rows, new Set(["a", "b", "c", "d"]))).toEqual([
      { key: "a", oldPrice: 7, value: 5 },
      { key: "b", oldPrice: 8 },
      { key: "d", oldPrice: 5 },
    ]);
    expect(ownValueCount(rows)).toBe(1);
    expect(plain(previewSummary(rows, 3))).toBe("4 priser, 3 markerade, 1 med egen ändring, 1 kan inte justeras");
    expect(confirmSaveText(3, TODAY, TODAY, 1)).toBe("Genomför prisjusteringen nu? 3 priser ändras direkt. Ett av dem har egen ändring.");
    expect(confirmSaveText(48, "2027-01-01", TODAY, 5)).toBe("Planera prisjusteringen? 48 priser ändras 2027-01-01. 5 av dem har egen ändring.");
  });

  it("the create schema takes a row's own value, rounded, with the adjustment's percent limits", () => {
    const base = { kind: "sales", selection: {}, method: "percent", value: 4, rounding: "none", validFrom: TODAY };
    const parsed = createPriceAdjustmentSchema.parse({ ...base, rows: [{ key: "a", oldPrice: 1, value: 2.55555 }, { key: "b", oldPrice: 1, value: null }, { key: "c", oldPrice: 1 }] });
    expect(parsed.rows.map((r) => r.value)).toEqual([2.5556, null, undefined]);
    expect(createPriceAdjustmentSchema.safeParse({ ...base, rows: [{ key: "a", oldPrice: 1, value: -100 }] }).success).toBe(false);
    expect(createPriceAdjustmentSchema.safeParse({ ...base, method: "amount", rows: [{ key: "a", oldPrice: 1, value: -100 }] }).success).toBe(true);
  });
});

describe("spara", () => {
  it("is Genomför today and Planera for a later day", () => {
    expect(saveLabel(TODAY, TODAY)).toBe("Genomför");
    expect(saveLabel("2026-12-18", TODAY)).toBe("Planera");
    expect(saveLabel("2027-01-01", TODAY)).toBe("Planera");
  });

  it("refuses a day before today and an empty date", () => {
    expect(validFromProblem(TODAY, TODAY)).toBeNull();
    expect(validFromProblem("2026-12-18", TODAY)).toBeNull();
    expect(validFromProblem("2026-12-16", TODAY)).toBe("Gäller från kan inte vara före i dag.");
    expect(validFromProblem("", TODAY)).toBe("Ange Gäller från.");
  });

  it("asks with how many prices change and when", () => {
    expect(confirmSaveText(48, TODAY, TODAY)).toBe("Genomför prisjusteringen nu? 48 priser ändras direkt.");
    expect(confirmSaveText(1, "2027-01-01", TODAY)).toBe("Planera prisjusteringen? 1 pris ändras 2027-01-01.");
  });
});

describe("listan och kortet", () => {
  it("writes the rows' outcomes", () => {
    expect(rowCountsText({ pending: 0, applied: 48, skipped: 2, undone: 0, undoSkipped: 0 })).toBe("48 genomförda, 2 överhoppade");
    expect(rowCountsText({ pending: 50, applied: 0, skipped: 0, undone: 0, undoSkipped: 0 })).toBe("50 väntar");
    expect(rowCountsText({ pending: 0, applied: 0, skipped: 1, undone: 47, undoSkipped: 1 })).toBe("1 överhoppad, 47 ångrade, 1 inte ångrad");
    expect(rowCountsText({ pending: 0, applied: 1, skipped: 0, undone: 1, undoSkipped: 2 })).toBe("1 genomförd, 1 ångrad, 2 inte ångrade");
    expect(rowCountsText({ pending: 0, applied: 0, skipped: 0, undone: 0, undoSkipped: 0 })).toBe("Inga rader");
  });

  it("never says a cancelled adjustment's rows are waiting", () => {
    expect(rowCountsText({ pending: 6, applied: 0, skipped: 0, undone: 0, undoSkipped: 0 }, "cancelled")).toBe("6 inte genomförda");
    expect(rowCountsText({ pending: 1, applied: 0, skipped: 0, undone: 0, undoSkipped: 0 }, "cancelled")).toBe("1 inte genomförd");
    expect(rowCountsText({ pending: 6, applied: 0, skipped: 0, undone: 0, undoSkipped: 0 }, "planned")).toBe("6 väntar");
    expect(rowOutcomeLabel("pending", "cancelled")).toBe("Inte genomförd");
    expect(rowOutcomeLabel("pending", "planned")).toBe("Väntar");
    expect(rowOutcomeLabel("skipped", "applied")).toBe("Överhoppad");
  });

  it("marks a planned adjustment whose day has passed as försenad", () => {
    expect(isOverdue({ status: "planned", validFrom: "2026-12-16" }, "2026-12-17")).toBe(true);
    expect(isOverdue({ status: "planned", validFrom: "2026-12-17" }, "2026-12-17")).toBe(false);
    expect(isOverdue({ status: "applied", validFrom: "2026-12-16" }, "2026-12-17")).toBe(false);
    expect(statusLabel({ status: "planned", validFrom: "2026-12-16" }, "2026-12-17")).toBe("Planerad, försenad");
    expect(statusLabel({ status: "planned", validFrom: "2027-01-01" }, "2026-12-17")).toBe("Planerad");
  });

  it("says the job applied a planned adjustment that came due", () => {
    expect(appliedByText({ appliedAt: null, appliedBy: null, appliedByName: null })).toBeNull();
    expect(appliedByText({ appliedAt: "2026-12-17T05:00:00.000Z", appliedBy: null, appliedByName: null })).toBe("av jobbet");
    expect(appliedByText({ appliedAt: "2026-12-17T05:00:00.000Z", appliedBy: ID_A, appliedByName: "Anna" })).toBe("av Anna");
  });

  it("offers the actions of the status", () => {
    expect(adjustmentActions("planned")).toEqual({ apply: true, cancel: true, undo: false });
    expect(adjustmentActions("applied")).toEqual({ apply: false, cancel: false, undo: true });
    expect(adjustmentActions("cancelled")).toEqual({ apply: false, cancel: false, undo: false });
    expect(adjustmentActions("undone")).toEqual({ apply: false, cancel: false, undo: false });
  });
});

import { describe, expect, it } from "vitest";
import { hasListQuery, isListPinned, listViewOf, tablesOf, withListPin, withListView } from "../../web/lib/listView";
import { SPLIT_LISTS } from "../../web/components/split/splitLists";
import { functionOf } from "../../web/lib/navFunctions";

// Lista och kort (Programramen, steg 2): which view a list page draws, kept
// per list in a cookie; the narrow lists' registry.
describe("list view cookie", () => {
  it("is the list (beside the card) unless the user chose the table for that list", () => {
    expect(listViewOf(undefined, "/forsaljning/ordrar")).toBe("list");
    const one = withListView(undefined, "/forsaljning/ordrar", "table");
    expect(listViewOf(one, "/forsaljning/ordrar")).toBe("table");
    expect(listViewOf(one, "/inkop/ordrar")).toBe("list");
    const two = withListView(one, "/inkop/ordrar", "table");
    expect(tablesOf(two)).toEqual(["/forsaljning/ordrar", "/inkop/ordrar"]);
    expect(tablesOf(withListView(two, "/forsaljning/ordrar", "list"))).toEqual(["/inkop/ordrar"]);
    // Twice the same choice keeps one entry.
    expect(tablesOf(withListView(two, "/inkop/ordrar", "table"))).toEqual(["/forsaljning/ordrar", "/inkop/ordrar"]);
  });

  it("ignores what is not a list path, and a broken value", () => {
    expect(tablesOf(encodeURIComponent("x|/kunder|"))).toEqual(["/kunder"]);
    expect(tablesOf("%E0%A4%A")).toEqual([]);
  });

  it("a page opened with a filter, a search or a shortcut shows the table", () => {
    expect(hasListQuery({})).toBe(false);
    expect(hasListQuery({ status: undefined, search: "" })).toBe(false);
    expect(hasListQuery({ ny: "1" })).toBe(true);
    expect(hasListQuery({ status: "confirmed" })).toBe(true);
    expect(hasListQuery({ page: ["2"] })).toBe(true);
  });
});

describe("SPLIT_LISTS", () => {
  it("each list is its own function, and its documents belong to it", () => {
    for (const [key, config] of Object.entries(SPLIT_LISTS)) {
      expect(config.path).toBe(key);
      expect(functionOf(key)).toBe(key);
      // The status (or type) filter is the one the table's menu draws too.
      if (config.filter) expect(config.filter.options.length).toBeGreaterThan(1);
      expect(config.api.startsWith("/api/v1/")).toBe(true);
    }
    const order = SPLIT_LISTS["/forsaljning/ordrar"]!.row({
      id: "o1",
      orderNumber: "KO-5001",
      customerName: "Exempel AB",
      status: "confirmed",
      nextDeliveryDate: "2026-11-27",
    });
    expect(order).toMatchObject({ href: "/forsaljning/ordrar/o1", primary: "Exempel AB", secondary: "KO-5001 · lev 11-27", status: { label: "Bekräftad" } });
    expect(functionOf(order.href)).toBe("/forsaljning/ordrar");
    // An inköpsorder shows both its status and the supplier's confirmation
    // (an Utkast can already carry confirmed dates); none once received.
    const purchase = SPLIT_LISTS["/inkop/ordrar"]!;
    const io = { id: "p1", orderNumber: "IO-1020", supplierName: "Exempel AB", nextDeliveryDate: "2026-11-19" };
    expect(purchase.row({ ...io, status: "draft", supplierConfirmation: "partial" })).toMatchObject({
      secondary: "IO-1020 · lev 11-19",
      status: { label: "Utkast" },
      note: { label: "Leverantören har bekräftat delvis", tone: "delayed" },
    });
    expect(purchase.row({ ...io, status: "confirmed", supplierConfirmation: "confirmed" }).note).toEqual({
      label: "Leverantören har bekräftat",
      tone: undefined,
    });
    expect(purchase.row({ ...io, status: "received", supplierConfirmation: null }).note).toBeNull();
    const article = SPLIT_LISTS["/artiklar/register"]!.row({ id: "a1", articleNumber: "1001", name: "Plåt", type: "purchased", active: true });
    expect(functionOf(`/artiklar/3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c`)).toBe("/artiklar/register");
    // 2026-12-17: the list's row opens the whole article card at once (the
    // summary beside the list is gone; its old address sends on to the card,
    // and both are the register's function — one tab).
    expect(article).toMatchObject({ href: "/artiklar/a1", secondary: "1001 · Köpt", status: null });
    expect(functionOf(`/artiklar/register/3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c`)).toBe("/artiklar/register");
  });
});

// Lås listan: a list whose card opens without it can be pinned beside it.
describe("list pin cookie", () => {
  it("pins and unpins per list", () => {
    expect(isListPinned(undefined, "/artiklar/register")).toBe(false);
    const pinned = withListPin(undefined, "/artiklar/register", true);
    expect(isListPinned(pinned, "/artiklar/register")).toBe(true);
    expect(isListPinned(pinned, "/kunder")).toBe(false);
    // Pinning twice keeps one entry; unpinning takes it away.
    expect(tablesOf(withListPin(pinned, "/artiklar/register", true))).toEqual(["/artiklar/register"]);
    expect(isListPinned(withListPin(pinned, "/artiklar/register", false), "/artiklar/register")).toBe(false);
    // A broken cookie pins nothing.
    expect(isListPinned("%E0%A4%A", "/artiklar/register")).toBe(false);
  });

  it("is offered only where the card opens without the list", () => {
    const pinnable = Object.values(SPLIT_LISTS)
      .filter((c) => c.pinnable)
      .map((c) => c.path);
    expect(pinnable).toEqual(["/artiklar/register"]);
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  BESIDE_DEFAULT_SHARE,
  BESIDE_LEFT_MIN,
  BESIDE_MIN_WINDOW,
  BESIDE_RIGHT_MIN,
  besideChoices,
  besideOpen,
  besideParam,
  besideWidth,
  manufacturingOrderHref,
  manufacturingOrderIdOf,
  nextRowWithoutOrder,
  parseShare,
  rowOfOrder,
  withBesideParam,
  type BesideRow,
} from "../../web/lib/beside";
import { appFrameWindow, embeddedBootScript, isBesideFrame, reassertEmbedded } from "../../web/lib/documentTabs";
import { frameHasDrafts } from "../../web/lib/unsavedGuard";

// Delad vy (2026-12-23): a kundorder's tillverkningsordrar beside it.
const ORIGIN = "https://nav.example";
const KO = "3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c";
const TO1 = "11111111-1111-4111-8111-111111111111";
const TO2 = "22222222-2222-4222-8222-222222222222";
const TO3 = "33333333-3333-4333-8333-333333333333";
const WEB = join(__dirname, "../../web");
const source = (path: string) => readFileSync(join(WEB, path), "utf8");

const row = (id: string, articleNumber: string, orders: [string, string, string?][] = []): BesideRow => ({
  id,
  articleNumber,
  manufacturingOrders: orders.map(([moId, orderNumber, status]) => ({ id: moId, orderNumber, status: status ?? "released" })),
});

describe("the halves' widths", () => {
  it("keep both floors at the smallest window, whatever the menu's names take", () => {
    // The rail is 60–98 px; the panel is folded there.
    for (const rail of [60, 76, 86, 98]) {
      const total = BESIDE_MIN_WINDOW - rail;
      for (const share of [0.05, BESIDE_DEFAULT_SHARE, 0.95]) {
        const right = besideWidth(total, share);
        expect(right).toBeGreaterThanOrEqual(BESIDE_RIGHT_MIN);
        expect(total - right).toBeGreaterThanOrEqual(BESIDE_LEFT_MIN);
      }
    }
  });

  it("the TO's half is never a phone to its tables", () => {
    const phone = Number(/@media \(max-width: (\d+)px\)/.exec(source("components/ui/Table.module.css"))![1]);
    expect(BESIDE_RIGHT_MIN).toBeGreaterThan(phone);
  });

  it("follow the share where there is room", () => {
    expect(besideWidth(1860, 0.5)).toBe(930);
    expect(besideWidth(1860, 0.9)).toBe(1860 - BESIDE_LEFT_MIN);
    expect(besideWidth(1860, Number.NaN)).toBe(Math.round(1860 * BESIDE_DEFAULT_SHARE));
  });

  it("a stored share that is none is the default", () => {
    expect(parseShare("0.55")).toBe(0.55);
    for (const raw of [null, "", " ", "x", "0", "1", "-0.2", "NaN"]) expect(parseShare(raw)).toBe(BESIDE_DEFAULT_SHARE);
  });
});

describe("the TO in the address", () => {
  it("is a TO's card and nothing else under it", () => {
    expect(manufacturingOrderIdOf(manufacturingOrderHref(TO1))).toBe(TO1);
    expect(manufacturingOrderIdOf(`${manufacturingOrderHref(TO1)}?flik=x#y`)).toBe(TO1);
    expect(manufacturingOrderIdOf("/tillverkning/ordrar")).toBeNull();
    expect(manufacturingOrderIdOf(`/tillverkning/ordrar/${TO1}/x`)).toBeNull();
    expect(manufacturingOrderIdOf(`/forsaljning/ordrar/${TO1}`)).toBeNull();
  });

  it("?to= keeps the rest of the query, and only an id counts", () => {
    expect(withBesideParam(`/forsaljning/ordrar/${KO}`, "?flik=leverans", TO1)).toBe(`/forsaljning/ordrar/${KO}?flik=leverans&to=${TO1}`);
    expect(withBesideParam(`/forsaljning/ordrar/${KO}`, `?to=${TO1}`, null)).toBe(`/forsaljning/ordrar/${KO}`);
    expect(besideParam(TO1)).toBe(TO1);
    expect(besideParam(null)).toBeNull();
    expect(besideParam("../../artiklar")).toBeNull();
    expect(besideParam(`${TO1}/../x`)).toBeNull();
  });
});

describe("the buttons over the TO", () => {
  const rows = [
    row("r1", "3001", [[TO1, "TO-1"], [TO2, "TO-2", "cancelled"]]),
    row("r2", "3002"),
    row("r3", "1001"),
    row("r4", "3003"),
    row("r5", "3004", [[TO3, "TO-3", "cancelled"]]),
  ];
  const canCreate = (r: BesideRow) => r.articleNumber.startsWith("30");
  const choices = besideChoices(rows, canCreate);

  it("one per TO, one per row that can get one — also when its only TO is cancelled", () => {
    expect(choices.map((c) => (c.kind === "order" ? c.orderNumber : `+${c.articleNumber}`))).toEqual(["TO-1", "TO-2", "+3002", "+3003", "TO-3", "+3004"]);
  });

  it("none to create for the one who may not", () => {
    expect(besideChoices(rows, () => false).every((c) => c.kind === "order")).toBe(true);
  });

  it("Nästa is the next row without a TO, around the end", () => {
    expect(nextRowWithoutOrder(choices, "r1")?.articleNumber).toBe("3002");
    expect(nextRowWithoutOrder(choices, "r2")?.articleNumber).toBe("3003");
    expect(nextRowWithoutOrder(choices, "r4")?.articleNumber).toBe("3004");
    expect(nextRowWithoutOrder(choices, "r5")?.articleNumber).toBe("3002");
    expect(nextRowWithoutOrder(choices, null)?.articleNumber).toBe("3002");
    const last = besideChoices([rows[0]!, rows[1]!], canCreate);
    expect(nextRowWithoutOrder(last, "r2")).toBeNull();
    expect(nextRowWithoutOrder([], "r1")).toBeNull();
  });

  it("the row of the TO in view", () => {
    expect(rowOfOrder(choices, TO2)).toBe("r1");
    expect(rowOfOrder(choices, KO)).toBeNull();
    expect(rowOfOrder(choices, null)).toBeNull();
  });
});

describe("what the TO's page asks to open", () => {
  const here = `/forsaljning/ordrar/${KO}`;
  const open = (href: string, extra: { own?: boolean; newTab?: boolean } = {}) =>
    besideOpen({ type: "nav-tab-open", href, title: "x", ...extra }, here);

  it("another TO beside, the kundorder is there already, the rest in the tabs", () => {
    expect(open(manufacturingOrderHref(TO2), { own: true })).toEqual({ show: TO2 });
    expect(open(here)).toBe("here");
    expect(open(`/artiklar/${TO1}`)).toBe("tabs");
    expect(open("/tillverkning/ordrar")).toBe("tabs");
  });

  it("Ctrl/⌘-click is always a tab", () => {
    expect(open(manufacturingOrderHref(TO2), { own: true, newTab: true })).toBe("tabs");
  });
});

describe("the frame inside the tab", () => {
  const g = globalThis as { window?: unknown; document?: unknown };
  afterEach(() => {
    delete g.window;
    delete g.document;
  });
  type Fake = Record<string, unknown>;
  const place = { origin: ORIGIN };
  const child = (parent: Fake, top: Fake, marked: boolean): Fake => {
    const win: Fake = { location: place, parent, top, frameElement: { hasAttribute: (n: string) => marked && n === "data-beside" } };
    win.self = win;
    return win;
  };

  it("is known by the mark on its iframe, and the app frame is two windows out", () => {
    const top: Fake = { location: place };
    top.self = top;
    top.top = top;
    top.parent = top;
    const tab = child(top, top, false);
    const beside = child(tab, top, true);

    g.window = top;
    expect(isBesideFrame()).toBe(false);
    expect(appFrameWindow()).toBe(top);
    g.window = tab;
    expect(isBesideFrame()).toBe(false);
    expect(appFrameWindow()).toBe(top);
    g.window = beside;
    expect(isBesideFrame()).toBe(true);
    expect(appFrameWindow()).toBe(top);

    const attrs = new Set<string>();
    g.document = { documentElement: { hasAttribute: (n: string) => attrs.has(n), setAttribute: (n: string) => void attrs.add(n) } };
    reassertEmbedded();
    expect([...attrs]).toEqual(["data-embedded", "data-beside-frame"]);
    // Before the first paint: the boot script sets the same two.
    attrs.clear();
    new Function("window", "document", embeddedBootScript)(beside, g.document);
    expect([...attrs]).toEqual(["data-embedded", "data-beside-frame"]);
    attrs.clear();
    new Function("window", "document", embeddedBootScript)(tab, g.document);
    expect([...attrs]).toEqual(["data-embedded"]);
  });

  it("its unsaved changes are asked for, and an unreadable page has none", () => {
    expect(frameHasDrafts({ __navHasDrafts: () => true } as unknown as Window)).toBe(true);
    expect(frameHasDrafts({ __navHasDrafts: () => false } as unknown as Window)).toBe(false);
    expect(frameHasDrafts(null)).toBe(false);
    expect(
      frameHasDrafts({
        get __navHasDrafts(): never {
          throw new Error("cross-origin");
        },
      } as unknown as Window)
    ).toBe(false);
  });
});

describe("the kundorder card", () => {
  it("keeps the price and the amount in half the width (the user's choice)", () => {
    const card = source("components/sales/SalesOrderDetail.tsx");
    const short = card.slice(card.indexOf("function shortCell("), card.indexOf("<DocumentActionBar"));
    for (const key of ["lineAmount", "unitPrice", "discountPercent"]) expect(short).toContain(`rowCell(row, "${key}")`);
  });
});

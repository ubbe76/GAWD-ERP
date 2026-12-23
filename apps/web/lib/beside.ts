// Delad vy (2026-12-23, the user's wish: "ha kvar kundordern till vänster"):
// a kundorder's tillverkningsordrar beside it. The right half is the real
// TO page in a frame inside the kundorder's own tab, so everything on the TO
// card works there. Pure rules here (web-beside.test.ts);
// components/beside/Beside.tsx is the rest.
import type { TabMessage } from "./documentTabs";

// The whole window from which there is room for two cards.
export const BESIDE_MIN_WINDOW = 1280;
// Below this the menu's panel gives its width to the two cards while the tab
// is shown (the user's own choice, navPanelCollapsed, is not touched).
export const BESIDE_MENU_WINDOW = 1680;
// The TO card turns its tables into a phone's stacked cards at 640 px, so
// its half is never narrower than this.
export const BESIDE_RIGHT_MIN = 648;
export const BESIDE_LEFT_MIN = 500;
// Half each until the line between is dragged.
export const BESIDE_DEFAULT_SHARE = 0.5;

// The right half's width in px for the tab's width and the chosen share: both
// halves keep their floor, the right one first.
export function besideWidth(total: number, share: number): number {
  const wanted = Math.round(total * (Number.isFinite(share) ? share : BESIDE_DEFAULT_SHARE));
  return Math.max(BESIDE_RIGHT_MIN, Math.min(wanted, total - BESIDE_LEFT_MIN));
}

// A stored share, or the default for anything that is not one.
export function parseShare(raw: string | null): number {
  const value = raw === null || raw.trim() === "" ? NaN : Number(raw);
  return Number.isFinite(value) && value > 0 && value < 1 ? value : BESIDE_DEFAULT_SHARE;
}

const ORDER_PATH = /^\/tillverkning\/ordrar\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

// The TO whose card the address is, else null.
export function manufacturingOrderIdOf(href: string): string | null {
  return ORDER_PATH.exec(href.split(/[?#]/)[0] ?? "")?.[1]?.toLowerCase() ?? null;
}

export function manufacturingOrderHref(id: string): string {
  return `/tillverkning/ordrar/${id}`;
}

// ?to= in the kundorder's address; anything but an id is no TO.
export function besideParam(value: string | null): string | null {
  return value === null ? null : manufacturingOrderIdOf(manufacturingOrderHref(value));
}

// The address with the TO shown (null = none), the rest of the query kept.
export function withBesideParam(pathname: string, search: string, id: string | null): string {
  const params = new URLSearchParams(search);
  if (id === null) params.delete("to");
  else params.set("to", id);
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export interface BesideRow {
  id: string;
  articleNumber: string;
  manufacturingOrders: readonly { id: string; orderNumber: string; status: string }[];
}

// The buttons over the right half, in the rows' order: one per TO, and one
// for a row that has no TO in use (none, or only cancelled ones) and can get
// one.
export type BesideChoice =
  | { kind: "order"; id: string; rowId: string; orderNumber: string; articleNumber: string; cancelled: boolean }
  | { kind: "row"; rowId: string; articleNumber: string };

export function besideChoices<T extends BesideRow>(rows: readonly T[], canCreate: (row: T) => boolean): BesideChoice[] {
  return rows.flatMap((row): BesideChoice[] => {
    const orders = row.manufacturingOrders.map((mo) => ({
      kind: "order" as const,
      id: mo.id,
      rowId: row.id,
      orderNumber: mo.orderNumber,
      articleNumber: row.articleNumber,
      cancelled: mo.status === "cancelled",
    }));
    const missing = orders.every((o) => o.cancelled) && canCreate(row);
    return missing ? [...orders, { kind: "row", rowId: row.id, articleNumber: row.articleNumber }] : orders;
  });
}

// Nästa: the next row without a TO after the row in view, from the top again
// after the last — null when every row has its own (or the row in view is
// the only one left).
export function nextRowWithoutOrder(choices: readonly BesideChoice[], currentRowId: string | null): { rowId: string; articleNumber: string } | null {
  const from = choices.reduce((last, c, i) => (c.rowId === currentRowId ? i : last), -1);
  const ordered = [...choices.slice(from + 1), ...choices.slice(0, from + 1)];
  const next = ordered.find((c) => c.kind === "row" && c.rowId !== currentRowId);
  return next ? { rowId: next.rowId, articleNumber: next.articleNumber } : null;
}

// The row the TO in view belongs to; null for a TO that is not one of the
// kundorder's own (a halvfabrikat's, opened from a TO).
export function rowOfOrder(choices: readonly BesideChoice[], orderId: string | null): string | null {
  return choices.find((c) => c.kind === "order" && c.id === orderId)?.rowId ?? null;
}

// What the kundorder does with a page the right half asks to open: another
// TO is shown there, the kundorder itself is already in view, everything
// else goes on to the tabs — as does what was Ctrl/⌘-clicked (newTab).
export function besideOpen(message: Extract<TabMessage, { type: "nav-tab-open" }>, herePath: string): { show: string } | "here" | "tabs" {
  if (message.newTab) return "tabs";
  const id = manufacturingOrderIdOf(message.href);
  if (id) return { show: id };
  return message.href.split(/[?#]/)[0] === herePath ? "here" : "tabs";
}

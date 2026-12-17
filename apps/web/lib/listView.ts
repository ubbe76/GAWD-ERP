// Lista och kort (Programramen, steg 2): whether a function's list page shows
// the narrow list beside the card (the default) or the wide table (Visa som
// tabell). Kept per list in a cookie, so the page knows before it fetches
// anything; a convenience per browser, never business data. Pure: the
// cookie's value is the list paths in table view, "|"-separated.
export const LIST_VIEW_COOKIE = "nav-list-view";

export type ListView = "list" | "table";

export function tablesOf(cookieValue: string | undefined): string[] {
  if (!cookieValue) return [];
  try {
    return decodeURIComponent(cookieValue)
      .split("|")
      .filter((p) => p.startsWith("/"));
  } catch {
    return [];
  }
}

export function listViewOf(cookieValue: string | undefined, path: string): ListView {
  return tablesOf(cookieValue).includes(path) ? "table" : "list";
}

// The cookie after choosing `view` for `path`.
export function withListView(cookieValue: string | undefined, path: string, view: ListView): string {
  const tables = tablesOf(cookieValue).filter((p) => p !== path);
  if (view === "table") tables.push(path);
  return encodeURIComponent(tables.join("|"));
}

// A list page opened with a query — a filter, a search, a page, a ?ny=1
// shortcut, a favourite with a filter — shows the table: that is what the
// query is for.
export function hasListQuery(searchParams: Record<string, string | string[] | undefined>): boolean {
  return Object.values(searchParams).some((v) => v !== undefined && v !== "");
}

// Lås listan (2026-12-17, the user: "Låt gärna listan ligga kvar till
// vänster med en ikon man kan låsa den med … Om inte ikonen är klickad ligger
// den inte kvar när man valt artikel"): a list whose card opens without it
// (Artikelregister — the article card needs the width) can be pinned, and its
// card then opens beside it like every other function's. Kept per list in its
// own cookie, the same shape as the view's: the pinned list paths,
// "|"-separated. Per browser, never business data.
export const LIST_PIN_COOKIE = "nav-list-pin";

export function isListPinned(cookieValue: string | undefined, path: string): boolean {
  return tablesOf(cookieValue).includes(path);
}

// The cookie after pinning (or unpinning) `path`.
export function withListPin(cookieValue: string | undefined, path: string, pinned: boolean): string {
  const paths = tablesOf(cookieValue).filter((p) => p !== path);
  if (pinned) paths.push(path);
  return encodeURIComponent(paths.join("|"));
}

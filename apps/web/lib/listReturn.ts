// Tillbaka till listan (2026-12-17, the user: "Om man är i t ex
// artikelregistret och går in på en artikel och sedan vill tillbaks till
// listan … behövs i dagsläget att man klickar bakåt på musen"). The way back
// to a function's list — the crumb on a card, a click on the shown tab, ←
// — goes to the list as it was left: its search, filter, sort and view,
// which is its address (the narrow list keeps its own in memory, SplitView).
// Kept per browser tab in sessionStorage, which the tabs' frames share with
// the frame around them. Coming back from a document, its row is marked
// (KeyboardShortcuts, SplitView) — only then, so a list opened from the menu
// later is not scrolled to an old row: the page before is kept in this
// frame's memory (a tab is a frame of its own). Pure apart from the helpers
// at the end: web-list-return.test.ts.
import { functionOf } from "./navFunctions";

// Params that act once and are taken off the address (useNewFromQuery):
// never part of the way back, or the list would open its dialog again.
const ONE_SHOT_PARAMS = ["ny"];

const UUID_SEGMENT = /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/i;

function split(href: string): { path: string; query: string } {
  const [beforeHash = ""] = href.split("#");
  const at = beforeHash.indexOf("?");
  const raw = at === -1 ? beforeHash : beforeHash.slice(0, at);
  const path = raw.length > 1 && raw.endsWith("/") ? raw.slice(0, -1) : raw || "/";
  return { path, query: at === -1 ? "" : beforeHash.slice(at + 1) };
}

// A page that is its function's own page (the list, a module's Översikt)
// as the way back to it: { fn, href } — or null for any page below one
// (a card, a sub-page).
export function listToRemember(href: string): { fn: string; href: string } | null {
  const { path, query } = split(href);
  const fn = functionOf(path);
  if (path !== fn) return null;
  const params = new URLSearchParams(query);
  for (const key of ONE_SHOT_PARAMS) params.delete(key);
  const rest = params.toString();
  return { fn, href: rest ? `${fn}?${rest}` : fn };
}

// A document (a path with an id) below its function: the path to find its
// row by when the list is back — or null.
export function openedToRemember(href: string): { fn: string; path: string } | null {
  const { path } = split(href);
  if (!UUID_SEGMENT.test(path)) return null;
  const fn = functionOf(path);
  return path === fn ? null : { fn, path };
}

// A page below its function — a card, a sub-page — which gets the crumb
// back to it (AutoCrumbs): not the function's own page, not a page outside
// the menu's functions.
export function isBelowFunction(href: string): boolean {
  const { path } = split(href);
  return path !== "/" && functionOf(path) !== path;
}

// Whether a row's link opens the document: its path (query and hash left
// out, so a card's ?flik= still finds its row).
export function linkOpens(linkHref: string, path: string): boolean {
  return split(linkHref).path === path;
}

// The document of the list's function that the page here was reached from
// (its path) — the page before, which is `current` while here has not been
// recorded yet and `previous` once it has — or null.
export function documentLeftFor(here: string, current: string | null, previous: string | null): string | null {
  const before = current !== null && split(current).path === split(here).path ? previous : current;
  if (before === null) return null;
  const list = listToRemember(here);
  const opened = openedToRemember(before);
  return list && opened && opened.fn === list.fn ? opened.path : null;
}

const LIST_KEY = "nav-list-return:";

// This frame's page and the one before it (paths change; a new query on the
// same page is the same page).
let currentPlace: string | null = null;
let previousPlace: string | null = null;

function read(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Blocked storage: the way back is the function's own page.
  }
}

// Where the page is now (EmbeddedBridge, on every page and every change of
// its address): a list is remembered as the way back.
export function rememberPlace(href: string): void {
  const list = listToRemember(href);
  if (list) write(LIST_KEY + list.fn, list.href);
  if (currentPlace === null || split(currentPlace).path !== split(href).path) {
    previousPlace = currentPlace;
  }
  currentPlace = href;
}

// The way back to a function's list: as it was left, else its own page.
export function listReturnHref(fn: string): string {
  const saved = read(LIST_KEY + fn);
  return saved && listToRemember(saved)?.fn === fn ? saved : fn;
}

// Back on a list from one of its documents: that document's path, else
// null (the row to mark).
export function documentLeft(here: string): string | null {
  return documentLeftFor(here, currentPlace, previousPlace);
}

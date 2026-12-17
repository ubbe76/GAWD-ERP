// Tillbaka och Framåt (← → in the toolbar, 2026-12-17): the pages a tab has
// shown, in order, so ← goes to the one before. Kept by the frame around the
// tabs (DocumentTabsProvider), one history per tab — and one for the frame's
// own page when the tabs are off. Not the browser's: its history is one for
// the window and every tab's frame in it (the joint session history), so
// history.back() from a tab could take a hidden tab back instead. A step is
// a new navigation of the tab to the earlier address (nav-tab-go, after the
// page's own unsaved-changes question). A page whose query changes (a
// search, a filter, a sort) stays one entry: ← goes to the page before,
// not through every search typed. The browser's own back (the mouse's
// button, which the user is used to) lands on the page before, and that is
// read as a step there — not as a new page, which would turn ← into →.
// Pure: web-nav-history.test.ts.

export interface HistoryEntry {
  href: string;
  title: string;
}

export interface PageHistory {
  entries: HistoryEntry[];
  // The entry shown; -1 = none yet.
  index: number;
  // A step on its way: the entry it goes to, and which step it is (a
  // fallback frees only its own), until the page has said where it is (or
  // that it stayed).
  pending: { target: number; seq: number } | null;
}

export const MAX_HISTORY = 50;

export const EMPTY_HISTORY: PageHistory = { entries: [], index: -1, pending: null };

function pathOf(href: string): string {
  return href.split(/[?#]/)[0] || "/";
}

function at(history: PageHistory, index: number, href: string, title: string): PageHistory {
  const entries = history.entries.slice();
  const before = entries[index]!;
  if (before.href === href && (before.title === title || !title) && history.index === index && history.pending === null) return history;
  entries[index] = { href, title: title || before.title };
  return { entries, index, pending: null };
}

// Where the page is now:
// - a step on its way arrives on its page (the same path; its query may
//   have changed — a list gets its saved filter back);
// - the same page with a new query is the same entry;
// - the page just before or after it is a step there (the browser's own
//   back and forward, a crumb back to the list just left);
// - anything else is a new page after the shown one, and the ones after it
//   are gone.
// A step on its way that something else overtook (a link clicked while it
// loaded) is dropped, and the page is taken as it comes.
export function visited(history: PageHistory, href: string, title: string): PageHistory {
  const path = pathOf(href);
  const { pending } = history;
  if (pending !== null) {
    const target = history.entries[pending.target];
    if (target && pathOf(target.href) === path) return at(history, pending.target, href, title);
  }
  const base: PageHistory = pending === null ? history : { ...history, pending: null };
  for (const index of [base.index, base.index - 1, base.index + 1]) {
    const entry = base.entries[index];
    if (entry && pathOf(entry.href) === path) return at(base, index, href, title);
  }
  const entries = [...base.entries.slice(0, base.index + 1), { href, title }];
  const kept = entries.slice(-MAX_HISTORY);
  return { entries: kept, index: kept.length - 1, pending: null };
}

// The entry ← (-1) or → (1) goes to, or null when there is none — or while
// a step is on its way.
export function stepTarget(history: PageHistory, delta: -1 | 1): number | null {
  if (history.pending !== null) return null;
  const target = history.index + delta;
  return target >= 0 && target < history.entries.length ? target : null;
}

export function stepping(history: PageHistory, target: number, seq: number): PageHistory {
  return { ...history, pending: { target, seq } };
}

// The page stayed where it was (Lämna sidan? → Avbryt), or a step never
// said where it went (the fallback, `seq`: only that step).
export function stayed(history: PageHistory, seq?: number): PageHistory {
  if (history.pending === null || (seq !== undefined && history.pending.seq !== seq)) return history;
  return { ...history, pending: null };
}

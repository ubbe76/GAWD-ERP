import { describe, expect, it } from "vitest";
import { EMPTY_HISTORY, MAX_HISTORY, stayed, stepTarget, stepping, visited, type PageHistory } from "../../web/lib/navHistory";

// Tillbaka och Framåt (← → in the toolbar, 2026-12-17): one history per tab,
// kept by the frame — a step is a new navigation of the tab, a page whose
// query changes stays one entry, and the browser's own back lands as a step.
const ID = "3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c";

function walk(...hrefs: string[]): PageHistory {
  return hrefs.reduce((h, href) => visited(h, href, href), EMPTY_HISTORY);
}
const hrefs = (h: PageHistory) => h.entries.map((e) => e.href);

describe("visited", () => {
  it("adds each new page after the shown one", () => {
    const h = walk("/artiklar/register", `/artiklar/${ID}`);
    expect(hrefs(h)).toEqual(["/artiklar/register", `/artiklar/${ID}`]);
    expect(h.index).toBe(1);
  });

  it("keeps one entry for a page whose query changes — the search typed, a filter, a card's tab", () => {
    const h = walk("/artiklar/register", "/artiklar/register?search=b", "/artiklar/register?search=b%C3%A4nk", `/artiklar/${ID}`, `/artiklar/${ID}?flik=lager`);
    expect(hrefs(h)).toEqual(["/artiklar/register?search=b%C3%A4nk", `/artiklar/${ID}?flik=lager`]);
  });

  it("keeps the entry's title when the page has not said its own yet, and takes it when it does", () => {
    let h = visited(visited(EMPTY_HISTORY, "/kunder", "Kunder"), "/kunder?search=a", "");
    expect(h.entries).toEqual([{ href: "/kunder?search=a", title: "Kunder" }]);
    h = visited(h, `/kunder/${ID}`, "");
    expect(h.entries[1]).toEqual({ href: `/kunder/${ID}`, title: "" });
    h = visited(h, `/kunder/${ID}`, "Storkök Norr");
    expect(h.entries[1]).toEqual({ href: `/kunder/${ID}`, title: "Storkök Norr" });
  });

  it("reads the browser's own back and forward as a step to the page next to the shown one", () => {
    // The user's habit: the mouse's back button inside the tab.
    let h = walk("/artiklar/register?search=a", `/artiklar/${ID}`);
    h = visited(h, "/artiklar/register?search=a", "Artikelregister");
    expect(h.index).toBe(0);
    expect(hrefs(h)).toEqual(["/artiklar/register?search=a", `/artiklar/${ID}`]);
    expect(stepTarget(h, 1)).toBe(1);
    h = visited(h, `/artiklar/${ID}`, "Artikel");
    expect(h.index).toBe(1);
    expect(h.entries).toHaveLength(2);
  });

  it("drops the pages after the shown one when a new page is opened from there", () => {
    let h = walk("/a", "/b", "/c");
    h = visited(stepping(h, 1, 1), "/b", "B");
    h = visited(h, "/d", "D");
    expect(hrefs(h)).toEqual(["/a", "/b", "/d"]);
    expect(h.index).toBe(2);
  });

  it("keeps at most MAX_HISTORY pages, the oldest giving way", () => {
    const h = walk(...Array.from({ length: MAX_HISTORY + 5 }, (_, i) => `/p${i}`));
    expect(h.entries).toHaveLength(MAX_HISTORY);
    expect(h.entries[0]!.href).toBe("/p5");
    expect(h.index).toBe(MAX_HISTORY - 1);
  });

  it("is the same history when nothing changed", () => {
    const h = walk("/kunder");
    expect(visited(h, "/kunder", "/kunder")).toBe(h);
    expect(visited(h, "/kunder", "")).toBe(h);
  });
});

describe("stepping back and forward", () => {
  it("goes to the page before and after, and arrives there", () => {
    let h = walk("/artiklar/register?search=a", `/artiklar/${ID}`);
    expect(stepTarget(h, 1)).toBeNull();
    const back = stepTarget(h, -1)!;
    expect(back).toBe(0);
    h = stepping(h, back, 1);
    // No second step while one is on its way.
    expect(stepTarget(h, -1)).toBeNull();
    expect(stepTarget(h, 1)).toBeNull();
    // The list arrives with its saved filter added to the address.
    h = visited(h, "/artiklar/register?search=a&type=purchased", "Artikelregister");
    expect(h.index).toBe(0);
    expect(h.pending).toBeNull();
    expect(h.entries[0]!.href).toBe("/artiklar/register?search=a&type=purchased");
    // The card is still there for →.
    expect(stepTarget(h, 1)).toBe(1);
    expect(h.entries).toHaveLength(2);
  });

  it("takes the page as it comes when something overtook the step (a link clicked while it loaded)", () => {
    let h = walk("/a", "/b");
    h = stepping(h, 0, 1);
    h = visited(h, "/c", "C");
    expect(h.pending).toBeNull();
    expect(hrefs(h)).toEqual(["/a", "/b", "/c"]);
    expect(h.index).toBe(2);
  });

  it("a new query on the page being left does not count as the step's arrival", () => {
    let h = walk("/a", "/b");
    h = visited(stepping(h, 0, 1), "/b?search=x", "B");
    expect(h.index).toBe(1);
    expect(hrefs(h)).toEqual(["/a", "/b?search=x"]);
  });

  it("stays where it was when the page was not left (Lämna sidan? → Avbryt)", () => {
    const h = walk("/a", "/b");
    const after = stayed(stepping(h, 0, 1));
    expect(after.index).toBe(1);
    expect(after.pending).toBeNull();
    expect(stepTarget(after, -1)).toBe(0);
    expect(stayed(after)).toBe(after);
  });

  it("a fallback lets go of its own step only", () => {
    const h = stepping(walk("/a", "/b", "/c"), 1, 7);
    expect(stayed(h, 6)).toBe(h);
    expect(stayed(h, 7).pending).toBeNull();
  });

  it("a step let go by its fallback still lands right when the page comes late", () => {
    let h = walk("/a", "/b");
    h = stayed(stepping(h, 0, 1), 1);
    h = visited(h, "/a", "A");
    expect(h.index).toBe(0);
    expect(h.entries).toHaveLength(2);
  });

  it("has nothing to step to before the first page", () => {
    expect(stepTarget(EMPTY_HISTORY, -1)).toBeNull();
    expect(stepTarget(EMPTY_HISTORY, 1)).toBeNull();
    expect(stepTarget(walk("/a"), -1)).toBeNull();
  });
});

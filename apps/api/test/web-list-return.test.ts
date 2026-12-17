import { describe, expect, it } from "vitest";
import { documentLeftFor, isBelowFunction, linkOpens, listToRemember, openedToRemember } from "../../web/lib/listReturn";
import { returnsToList } from "../../web/lib/documentTabs";

// Tillbaka till listan (2026-12-17): the way back to a function's list — the
// crumb on a card, a click on the shown tab — goes to the list as it was
// left, and the row of the document opened last is marked there.
const ID = "3f2a1b4c-1d2e-4f5a-8b9c-0d1e2f3a4b5c";

describe("listToRemember", () => {
  it("remembers a function's own page with its search, filter and sort", () => {
    expect(listToRemember("/artiklar/register?search=b%C3%A4nk&sort=name")).toEqual({
      fn: "/artiklar/register",
      href: "/artiklar/register?search=b%C3%A4nk&sort=name",
    });
    expect(listToRemember("/forsaljning/ordrar")).toEqual({ fn: "/forsaljning/ordrar", href: "/forsaljning/ordrar" });
    // A trailing slash and a hash change nothing.
    expect(listToRemember("/kunder/?search=a#x")).toEqual({ fn: "/kunder", href: "/kunder?search=a" });
  });

  it("never keeps a one-shot parameter that would open the list's dialog again", () => {
    expect(listToRemember("/artiklar/register?ny=1")).toEqual({ fn: "/artiklar/register", href: "/artiklar/register" });
    expect(listToRemember("/kunder?ny=1&search=a")?.href).toBe("/kunder?search=a");
  });

  it("is nothing for a page below a function — a card, a sub-page", () => {
    expect(listToRemember(`/artiklar/${ID}`)).toBeNull();
    expect(listToRemember(`/forsaljning/ordrar/${ID}?flik=rader`)).toBeNull();
    expect(listToRemember(`/artiklar/register/${ID}`)).toBeNull();
  });
});

describe("openedToRemember", () => {
  it("is a document's path under its function", () => {
    // The article card is Artikelregister's (the alias in navFunctions).
    expect(openedToRemember(`/artiklar/${ID}?flik=lager`)).toEqual({ fn: "/artiklar/register", path: `/artiklar/${ID}` });
    expect(openedToRemember(`/forsaljning/ordrar/${ID}`)).toEqual({ fn: "/forsaljning/ordrar", path: `/forsaljning/ordrar/${ID}` });
  });

  it("is nothing for a page without an id", () => {
    expect(openedToRemember("/artiklar/register")).toBeNull();
    expect(openedToRemember("/artiklar/forkalkylera")).toBeNull();
  });
});

describe("isBelowFunction", () => {
  it("is a card or a sub-page — the pages that get the crumb back", () => {
    expect(isBelowFunction(`/artiklar/${ID}`)).toBe(true);
    expect(isBelowFunction(`/kunder/${ID}`)).toBe(true);
    expect(isBelowFunction(`/ekonomi/verifikat/${ID}`)).toBe(true);
  });

  it("is not a function's own page", () => {
    expect(isBelowFunction("/")).toBe(false);
    expect(isBelowFunction("/artiklar/register")).toBe(false);
    expect(isBelowFunction("/forsaljning")).toBe(false);
    expect(isBelowFunction("/forsaljning/ordrar?search=a")).toBe(false);
  });
});

describe("linkOpens", () => {
  it("matches a row's link to the document by its path", () => {
    expect(linkOpens(`/artiklar/${ID}`, `/artiklar/${ID}`)).toBe(true);
    expect(linkOpens(`/artiklar/${ID}?flik=lager`, `/artiklar/${ID}`)).toBe(true);
    expect(linkOpens(`/artiklar/register/${ID}`, `/artiklar/${ID}`)).toBe(false);
  });
});

describe("documentLeftFor", () => {
  const LIST = "/artiklar/register?search=a";
  const CARD = `/artiklar/${ID}?flik=lager`;

  it("is the document of the list's function the list was come back to from", () => {
    // Before the list itself is recorded (current = the card) and after (previous = the card).
    expect(documentLeftFor(LIST, CARD, "/artiklar/register")).toBe(`/artiklar/${ID}`);
    expect(documentLeftFor(LIST, "/artiklar/register", CARD)).toBe(`/artiklar/${ID}`);
  });

  it("is nothing when the list was opened from elsewhere — the menu, another function's page", () => {
    expect(documentLeftFor(LIST, "/forsaljning", null)).toBeNull();
    expect(documentLeftFor(LIST, `/forsaljning/ordrar/${ID}`, null)).toBeNull();
    expect(documentLeftFor(LIST, null, null)).toBeNull();
    expect(documentLeftFor(LIST, LIST, null)).toBeNull();
  });

  it("is nothing on a page that is not a list", () => {
    expect(documentLeftFor(`/artiklar/${ID}`, CARD, null)).toBeNull();
  });
});

describe("returnsToList", () => {
  it("is a function's tab on a card or sub-page", () => {
    expect(returnsToList({ href: `/artiklar/${ID}`, fn: "/artiklar/register", own: false })).toBe(true);
    expect(returnsToList({ href: `/forsaljning/ordrar/${ID}?flik=rader`, fn: "/forsaljning/ordrar", own: false })).toBe(true);
  });

  it("is not the list itself, nor a document in a tab of its own", () => {
    expect(returnsToList({ href: "/artiklar/register?search=a", fn: "/artiklar/register", own: false })).toBe(false);
    expect(returnsToList({ href: "/kunder/", fn: "/kunder", own: false })).toBe(false);
    expect(returnsToList({ href: `/forsaljning/ordrar/${ID}`, fn: "/forsaljning/ordrar", own: true })).toBe(false);
  });
});

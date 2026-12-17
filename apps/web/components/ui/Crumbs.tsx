"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { crumbsFor, functionOf } from "../../lib/navFunctions";
import { isBelowFunction, listReturnHref } from "../../lib/listReturn";
import styles from "./Crumbs.module.css";

// The breadcrumb's links (Programramen steg 3): module › function, read
// from the menu structure for the page shown. The function's link goes back
// to its list as it was left (Tillbaka till listan, lib/listReturn.ts) —
// read once the page is on screen, so the server's render (the function's
// own page) and the first client render agree. `trailing`: a chevron after
// the last link too, for the card's number that follows.
export function CrumbLinks({ trailing = true }: { trailing?: boolean }) {
  const pathname = usePathname();
  const crumbs = crumbsFor(pathname);
  const fn = functionOf(pathname);
  const [back, setBack] = useState(fn);
  useEffect(() => setBack(listReturnHref(fn)), [fn]);
  return (
    <>
      {crumbs.map((c, i) => (
        <span key={c.href} className={styles.crumb}>
          <Link href={c.href === fn ? back : c.href} data-nav-title={c.label}>
            {c.label}
          </Link>
          {(trailing || i < crumbs.length - 1) && <ChevronRight size={14} strokeWidth={1.8} aria-hidden="true" />}
        </span>
      ))}
    </>
  );
}

// The crumb on every page below a function that has none of its own
// (2026-12-17): the article card, a customer, a verification, a sub-page —
// drawn by AppShell above the page ("page") and by SplitView above the card
// beside the list ("split"). A page with the documents' toolbar has its
// crumb there (data-doc-crumbs), and then this one is hidden (CSS :has, so
// no page has to say so).
export function AutoCrumbs({ place }: { place: "page" | "split" }) {
  const pathname = usePathname();
  if (!isBelowFunction(pathname) || crumbsFor(pathname).length === 0) return null;
  return (
    <nav className={`${styles.auto} ${place === "page" ? styles.page : styles.split}`} aria-label="Du är här" data-auto-crumbs="">
      <CrumbLinks trailing={false} />
    </nav>
  );
}

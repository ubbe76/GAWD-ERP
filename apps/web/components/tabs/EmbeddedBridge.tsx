"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { API_WRITE_EVENT } from "../../lib/api";
import { appHref, documentHref, isBesideFrame, isEmbedded, provisionalTitle, type TabMessage } from "../../lib/documentTabs";
import { openBeside, postToFrame, staysInFrame } from "../../lib/tabNavigation";
import { confirmLeave } from "../../lib/unsavedGuard";
import shellStyles from "../AppShell.module.css";
import { readPageTitle } from "../../lib/pageTitle";
import { rememberPlace } from "../../lib/listReturn";
import { windowTitle } from "../../lib/windowTitle";
import { useDocumentTabs } from "./DocumentTabs";

// The page's side of a tab (Programramen, flikar per funktion) — does
// nothing on an ordinary page. It tells the frame around where the tab is
// now and what it is called; a link to a page of the same function
// navigates inside the tab as usual, a link to another function goes to the
// frame (that function's tab), and Ctrl/⌘-click on a document asks for a tab
// of its own. Window capture runs before the unsaved-changes guard: a link
// that leaves for another tab leaves nothing here. The frame can also send
// the tab somewhere (nav-tab-go: a menu choice or a link to a document of
// this function from another tab).
export function EmbeddedBridge() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { available, recordMain } = useDocumentTabs();

  // Fönstertitel (Nav som program 2, förslag 3): without the tabs (a
  // narrow window, the setting off) the window is named after the page as
  // a tab would be ("Kundorder KO-5008 – gawd | ERP") — with them the frame
  // names it after the shown tab (DocumentTabs). Next writes the page's own
  // <title> after a navigation; the name is put back whenever it does. A
  // card names itself once its data has come (data-page-title), so the name
  // is read again a moment later.
  useEffect(() => {
    if (isEmbedded() || available) return;
    let wanted = document.title;
    const apply = () => {
      if (document.title !== wanted) document.title = wanted;
    };
    const read = () => {
      const title = readPageTitle(shellStyles.title);
      wanted = windowTitle(title ? `${title} – gawd | ERP` : "gawd | ERP");
      apply();
    };
    const timers = [setTimeout(read, 300), setTimeout(read, 1500)];
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      timers.forEach(clearTimeout);
      observer.disconnect();
    };
  }, [available, pathname, searchParams]);

  // Tillbaka till listan (lib/listReturn.ts): a list is remembered as the
  // way back to it, a document as the row to mark there — on every page,
  // in a tab or not, at every change of the address.
  useEffect(() => {
    const query = searchParams.toString();
    rememberPlace(query ? `${pathname}?${query}` : pathname);
  }, [pathname, searchParams]);

  // Where the tab is: at once without a name (← → know the page has come,
  // the tab keeps its old name a moment), and named once the page has said
  // its own.
  useEffect(() => {
    if (!isEmbedded()) return;
    const query = searchParams.toString();
    const href = query ? `${pathname}?${query}` : pathname;
    postToFrame({ type: "nav-tab-state", href, title: "" });
    const timer = setTimeout(() => {
      postToFrame({ type: "nav-tab-state", href, title: readPageTitle(shellStyles.title) });
    }, 300);
    return () => clearTimeout(timer);
  }, [pathname, searchParams]);

  // Tillbaka och Framåt without the tabs: the frame's own page is the
  // history (a tab's page says it with nav-tab-state above).
  useEffect(() => {
    if (isEmbedded() || available) return;
    const query = searchParams.toString();
    const href = query ? `${pathname}?${query}` : pathname;
    recordMain(href, "");
    const timer = setTimeout(() => recordMain(href, readPageTitle(shellStyles.title)), 300);
    return () => clearTimeout(timer);
  }, [pathname, searchParams, available, recordMain]);

  useEffect(() => {
    if (!isEmbedded()) return;
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.shiftKey || e.altKey) return;
      const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
      const page = appHref(anchor.href, window.location.origin);
      if (!page) return;
      if (e.metaKey || e.ctrlKey) {
        // A document in a tab of its own; any other page as the browser does.
        const doc = documentHref(anchor.href, window.location.origin);
        if (!doc) return;
        e.preventDefault();
        e.stopPropagation();
        postToFrame({ type: "nav-tab-open", href: doc, title: provisionalTitle(anchor.textContent), own: true, newTab: true });
        return;
      }
      // An order link the open Översiktsfönster follows: the page's own
      // click handler shows it there (OverviewFollowLink), the tab stays.
      if (anchor.hasAttribute("data-overview-follow")) return;
      // Delad vy: a TO's number on the kundorder shows it beside the order.
      const beside = openBeside(page);
      if (!beside && staysInFrame(page)) return;
      e.preventDefault();
      e.stopPropagation();
      if (beside) return;
      postToFrame({ type: "nav-tab-open", href: page, title: provisionalTitle(anchor.textContent) });
    }
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (!isEmbedded()) return;
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const message = e.data as TabMessage | null;
      if (!message || typeof message !== "object") return;
      if (message.type === "nav-beside-refresh") {
        router.refresh();
        return;
      }
      if (message.type !== "nav-tab-go") return;
      const page = appHref(message.href, window.location.origin);
      if (!page) return;
      void confirmLeave().then((ok) => {
        // For a step of ← → on its way (lib/navHistory.ts).
        postToFrame({ type: ok ? "nav-tab-going" : "nav-tab-stayed" });
        if (ok) router.push(page);
      });
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [router]);

  // Delad vy: something was saved in the right half — the kundorder beside it
  // shows the TO's status and what it means for the delivery.
  useEffect(() => {
    if (!isBesideFrame()) return;
    const onWrite = () => postToFrame({ type: "nav-beside-saved" });
    window.addEventListener(API_WRITE_EVENT, onWrite);
    return () => window.removeEventListener(API_WRITE_EVENT, onWrite);
  }, []);

  return null;
}

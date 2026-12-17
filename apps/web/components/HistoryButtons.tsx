"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useDocumentTabs } from "./tabs/DocumentTabs";
import { functionOf, functionTitle } from "../lib/navFunctions";
import type { HistoryEntry } from "../lib/navHistory";
import styles from "./HistoryButtons.module.css";

// Tillbaka och Framåt (2026-12-17, the user's choice with Tillbaka till
// listan): ← and → beside the logo, through the pages the shown tab has
// shown — or the page's, without the tabs. The history is the frame's own
// (lib/navHistory.ts), not the browser's: that one is shared by every tab's
// frame and could take a hidden tab back. The browser's own back (its
// button, the mouse's, Alt+←) is left as it is.

// A page's name as the tooltip says it: its own, else its function's (the
// narrow list has no title of its own), else nothing.
function nameOf(entry: HistoryEntry): string | null {
  return entry.title || functionTitle(functionOf(entry.href));
}

export function HistoryButtons() {
  const { history, step } = useDocumentTabs();
  return (
    <div className={styles.buttons}>
      <button
        type="button"
        className={styles.button}
        onClick={() => step(-1)}
        disabled={!history.back}
        aria-label="Tillbaka"
        title={history.back ? `Tillbaka till ${nameOf(history.back) ?? "föregående sida"}` : "Tillbaka"}
      >
        <ArrowLeft size={17} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.button}
        onClick={() => step(1)}
        disabled={!history.forward}
        aria-label="Framåt"
        title={history.forward ? `Framåt till ${nameOf(history.forward) ?? "nästa sida"}` : "Framåt"}
      >
        <ArrowRight size={17} strokeWidth={1.9} aria-hidden="true" />
      </button>
    </div>
  );
}

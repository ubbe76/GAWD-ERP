"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { ReadinessTone } from "../../lib/materialReadiness";
import styles from "./CardSection.module.css";

// Genvägsraden (TO-kortet 2026-12-18): one button per CardSection on the
// card, in page order, with the group's summary where it has one — the card's
// groups at a glance and a jump to each. The sections register themselves,
// so a group a card leaves out (no reported time, no Kalkyl for the workshop)
// or one rendered by a shared component (Avvikelser, Historik) is listed
// exactly when it is on the page.

export interface SectionEntry {
  id: string;
  title: string;
  tone: ReadinessTone | null;
  summary: string | null;
  element: HTMLElement | null;
}

interface Registry {
  register: (entry: SectionEntry) => void;
  unregister: (id: string) => void;
}

// Two contexts: the sections only need the (stable) registry, so a summary
// changing re-renders the shortcut row and nothing else.
const RegistryContext = createContext<Registry | null>(null);
const EntriesContext = createContext<SectionEntry[]>([]);

export function useSectionRegistry(): Registry | null {
  return useContext(RegistryContext);
}

export function SectionNavProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<SectionEntry[]>([]);
  const register = useCallback((entry: SectionEntry) => {
    setEntries((list) => {
      const i = list.findIndex((e) => e.id === entry.id);
      if (i === -1) return [...list, entry];
      const old = list[i]!;
      if (old.title === entry.title && old.tone === entry.tone && old.summary === entry.summary && old.element === entry.element) {
        return list;
      }
      const next = list.slice();
      next[i] = entry;
      return next;
    });
  }, []);
  const unregister = useCallback((id: string) => setEntries((list) => list.filter((e) => e.id !== id)), []);
  const registry = useMemo(() => ({ register, unregister }), [register, unregister]);
  return (
    <RegistryContext.Provider value={registry}>
      <EntriesContext.Provider value={entries}>{children}</EntriesContext.Provider>
    </RegistryContext.Provider>
  );
}

// Page order, whatever order the sections mounted in (Avvikelser comes from
// the server after the card's own groups; Ritningar loads on the client).
function inPageOrder(entries: SectionEntry[]): SectionEntry[] {
  return entries
    .filter((e) => e.element?.isConnected)
    .sort((a, b) => (a.element!.compareDocumentPosition(b.element!) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

export function SectionNav({ label = "Grupper på kortet" }: { label?: string }) {
  const entries = inPageOrder(useContext(EntriesContext));
  if (entries.length < 2) return null;
  const go = (entry: SectionEntry) => {
    const el = entry.element;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    // Keyboard and screen reader users land in the group, not back on the row.
    el.focus({ preventScroll: true });
  };
  return (
    <nav className={styles.nav} aria-label={label}>
      {entries.map((entry) => (
        <button key={entry.id} type="button" className={styles.navLink} onClick={() => go(entry)}>
          {entry.tone && <span className={styles.navDot} data-tone={entry.tone} aria-hidden="true" />}
          {entry.title}
          {entry.summary && <span className={styles.navSummary}>{entry.summary}</span>}
        </button>
      ))}
    </nav>
  );
}

"use client";

import { useEffect, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from "react";
import { CopyX, X } from "lucide-react";
import { useDocumentTabs } from "./DocumentTabs";
import { favoriteIcon } from "../ui/Nav";
import { moduleKeyOf } from "../../lib/navFunctions";
import { returnsToList as canReturn } from "../../lib/documentTabs";
import styles from "./TabStrip.module.css";

// The tab strip (Programramen, flikar per funktion): one tab per open
// function — and per document opened in a tab of its own — above the
// content, right of the menu. Every tab closes (✕ or a middle click) and
// can be dragged to a new place (drop on a tab: before it, or after it in
// its right half). Mounting it also tells the provider that an app frame is
// on screen.
export function TabStrip() {
  const {
    available,
    tabs,
    activeId,
    activate,
    move,
    close,
    closeAll,
    registerShell,
    restoredCount,
    closeRestored,
    dismissRestored,
    returnToList,
  } = useDocumentTabs();
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);

  useEffect(() => registerShell(), [registerShell]);

  if (!available || tabs.length === 0) return null;

  function onTabKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const ids = tabs.map((t) => t.id);
    const index = activeId ? ids.indexOf(activeId) : 0;
    const next = ids[(index + (e.key === "ArrowRight" ? 1 : ids.length - 1)) % ids.length];
    if (!next) return;
    e.preventDefault();
    activate(next);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-tab-key="${next}"]`)?.focus());
  }

  // The index a drop on tab `index` lands on: before it in its left half,
  // after it in its right half.
  function dropIndex(e: DragEvent<HTMLDivElement>, index: number): number {
    const box = e.currentTarget.getBoundingClientRect();
    return e.clientX > box.left + box.width / 2 ? index + 1 : index;
  }

  function onDragOver(e: DragEvent<HTMLDivElement>, index: number) {
    if (!dragging) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropAt(dropIndex(e, index));
  }

  function onDrop(e: DragEvent<HTMLDivElement>, index: number) {
    if (!dragging) return;
    e.preventDefault();
    const target = dropIndex(e, index);
    const from = tabs.findIndex((t) => t.id === dragging);
    // Removing the dragged tab first shifts the later places one step.
    move(dragging, from !== -1 && from < target ? target - 1 : target);
    setDragging(null);
    setDropAt(null);
  }

  function onAuxClick(e: MouseEvent, id: string) {
    // Middle click closes, as in a browser.
    if (e.button === 1) {
      e.preventDefault();
      close(id);
    }
  }

  return (
    <div className={styles.strip} data-app-chrome="">
      <div className={styles.tabs} role="tablist" aria-label="Öppna flikar" onKeyDown={onTabKey}>
        {tabs.map((tab, index) => (
          <div
            key={tab.id}
            className={styles.tabWrap}
            // Its module's colour (the tab's top line and icon).
            data-module={moduleKeyOf(tab.fn) ?? undefined}
            data-active={tab.id === activeId || undefined}
            data-dragging={dragging === tab.id || undefined}
            data-drop={dropAt === index ? "before" : dropAt === index + 1 && index === tabs.length - 1 ? "after" : undefined}
            draggable
            onDragStart={(e) => {
              setDragging(tab.id);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", tab.title);
            }}
            onDragEnd={() => {
              setDragging(null);
              setDropAt(null);
            }}
            onDragOver={(e) => onDragOver(e, index)}
            onDrop={(e) => onDrop(e, index)}
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab.id === activeId}
              tabIndex={tab.id === activeId ? 0 : -1}
              data-tab-key={tab.id}
              className={styles.tab}
              title={tab.id === activeId && canReturn(tab) ? `${tab.title} (klicka för att gå tillbaka till listan)` : tab.title}
              // Tillbaka till listan (2026-12-17): the shown tab, clicked
              // again, goes back to its function's list as it was left.
              // A double click on another tab shows it and stays (detail > 1).
              onClick={(e) => {
                if (tab.id !== activeId) activate(tab.id);
                else if (e.detail <= 1) returnToList(tab.id);
              }}
              onAuxClick={(e) => onAuxClick(e, tab.id)}
            >
              <span className={styles.icon} aria-hidden="true">
                {favoriteIcon(tab.fn)}
              </span>
              <span className={styles.title}>{tab.title}</span>
            </button>
            <button
              type="button"
              className={styles.close}
              aria-label={`Stäng ${tab.title}`}
              title="Stäng fliken"
              onClick={() => close(tab.id)}
            >
              <X size={13} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      {/* Arbetsytan sparas (förslag 6): the saved tabs opened again. */}
      {restoredCount > 0 && (
        <div className={styles.restored} role="status">
          <span>{restoredCount === 1 ? "Fliken från förra gången är öppen igen." : "Flikarna från förra gången är öppna igen."}</span>
          <button type="button" className={styles.restoredAction} onClick={closeRestored}>
            Stäng {restoredCount === 1 ? "den" : "dem"}
          </button>
          <button type="button" className={styles.restoredDismiss} onClick={dismissRestored} aria-label="Dölj raden" title="Dölj raden">
            <X size={13} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}
      {/* Stäng alla flikar (2026-12-21): always at the strip's right end
          once there is more than one tab. */}
      {tabs.length > 1 && (
        <button type="button" className={styles.closeAll} onClick={closeAll} title="Stäng alla flikar och öppna Översikten">
          <CopyX size={14} strokeWidth={2} aria-hidden="true" />
          Stäng alla
        </button>
      )}
    </div>
  );
}

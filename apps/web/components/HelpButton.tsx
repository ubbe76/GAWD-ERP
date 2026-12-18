"use client";

import Link from "next/link";
import { CircleHelp } from "lucide-react";
import styles from "./AlertsBell.module.css";

// Hjälp in the toolbar (2026-12-18 — it left the menu's rail when the menu
// went down to seven icons): the manual's start, as the rail's entry was. A
// menu choice (data-nav-menu): an open Hjälp tab is shown as it is. F1 and
// each page's own help button still open the page's chapter.
export function HelpButton() {
  return (
    <Link href="/hjalp" className={styles.bell} aria-label="Hjälp" title="Hjälp (F1 för sidans hjälp)" data-nav-menu="" data-nav-title="Hjälp">
      <CircleHelp size={19} strokeWidth={1.8} aria-hidden="true" />
    </Link>
  );
}

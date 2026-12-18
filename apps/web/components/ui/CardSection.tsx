"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { ReadinessTone } from "../../lib/materialReadiness";
import { SectionHeading } from "./SectionHeading";
import { useSectionRegistry } from "./SectionNav";
import styles from "./CardSection.module.css";

interface CardSectionProps {
  // The anchor the shortcut row jumps to; unique on the page.
  id: string;
  title: string;
  // The heading row's right-hand slot, as on SectionHeading.
  actions?: ReactNode;
  // The colour of the frame's top edge: the group's state (green finns, blue
  // kommer, yellow sent, red saknas). null/omitted = a neutral grey edge.
  tone?: ReadinessTone | null;
  // A short state beside the title and in the shortcut row ("1 av 4 klara").
  summary?: string | null;
  children: ReactNode;
}

// En grupp på kortet (TO-kortet 2026-12-18): a framed block with its heading,
// so the groups read as separate parts instead of one long page, and the top
// edge says the group's state where it has one. Registers with the shortcut
// row (SectionNav) when the card has one.
export function CardSection({ id, title, actions, tone = null, summary = null, children }: CardSectionProps) {
  const registry = useSectionRegistry();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    registry?.register({ id, title, tone, summary, element: ref.current });
  }, [registry, id, title, tone, summary]);
  useEffect(() => () => registry?.unregister(id), [registry, id]);
  const headingId = `${id}-rubrik`;
  return (
    <section ref={ref} id={id} className={styles.section} data-tone={tone ?? undefined} aria-labelledby={headingId} tabIndex={-1}>
      <SectionHeading
        headingId={headingId}
        actions={actions}
        badge={
          summary && (
            <span className={styles.badge} data-tone={tone ?? undefined}>
              {summary}
            </span>
          )
        }
      >
        {title}
      </SectionHeading>
      {children}
    </section>
  );
}

// The same pill on its own — a Material row's label ("I lager", "Saknas 48 st").
export function ToneBadge({ tone, children }: { tone: ReadinessTone | null; children: ReactNode }) {
  return (
    <span className={styles.badge} data-tone={tone ?? undefined} data-size="row">
      {children}
    </span>
  );
}

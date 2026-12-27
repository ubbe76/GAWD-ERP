"use client";

import { Button } from "../ui/Button";
import styles from "./SupplyHintBar.module.css";

// "Saknar order: …" with the way to fix it, on the kundorder and the TO card.
// The rows below already say what is missing in red — the bar is the way on,
// so it is plain text beside its button, not another coloured surface.
export function SupplyHintBar({ text, onOpen }: { text: string; onOpen: () => void }) {
  return (
    <div className={styles.bar}>
      <span>{text}</span>
      <Button type="button" variant="secondary" size="small" onClick={onOpen}>
        Order på det som saknas…
      </Button>
    </div>
  );
}

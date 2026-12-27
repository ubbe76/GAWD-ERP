"use client";

import { useEffect, useRef, useState } from "react";
import { Field } from "../ui/Field";
import { useCan } from "../PermissionsProvider";
import { apiFetch } from "../../lib/api";
import {
  DEFAULT_SUB_ORDERS,
  effectiveSubOrders,
  SUB_ORDER_CHOICES,
  SUB_ORDER_TEXTS,
  subOrderOffer,
  type SubOrderChoice,
  type SubOrderOffer,
} from "../../lib/subOrders";
import type { BomComponent } from "../../lib/types";
import styles from "./SubOrdersField.module.css";

export interface SubOrdersState {
  offer: SubOrderOffer | null;
  // What the form acts on; "none" while there is nothing to choose.
  choice: SubOrderChoice;
  pick: (choice: SubOrderChoice) => void;
}

// Underartiklar on the forms that create a TO: read from the article's
// structure, and only offered to the one who may make the orders. A failed
// read shows no choice — the TO card has both buttons.
export function useSubOrders(articleId: string | null, configured: boolean): SubOrdersState {
  const allowed = useCan()(["tillverkning"]);
  const [offer, setOffer] = useState<SubOrderOffer | null>(null);
  const [picked, setPicked] = useState<SubOrderChoice>(DEFAULT_SUB_ORDERS);
  const seq = useRef(0);
  useEffect(() => {
    const mine = ++seq.current;
    setOffer(null);
    if (!articleId || !allowed) return;
    if (configured) {
      setOffer(subOrderOffer([], true));
      return;
    }
    apiFetch<BomComponent[]>(`/api/v1/articles/${articleId}/bom`)
      .then((bom) => {
        if (mine === seq.current) setOffer(subOrderOffer(bom, false));
      })
      .catch(() => undefined);
  }, [articleId, configured, allowed]);
  return { offer, choice: effectiveSubOrders(offer, picked), pick: setPicked };
}

export function SubOrdersField({ state, id }: { state: SubOrdersState; id: string }) {
  if (!state.offer) return null;
  const { made } = state.offer;
  // No htmlFor: a click on the heading would pick the first one.
  return (
    <Field label="Underartiklar">
      <div role="radiogroup" aria-label="Underartiklar" className={styles.options}>
        {SUB_ORDER_CHOICES.map((choice) => {
          const disabled = choice === "structure" && !made;
          return (
            <label key={choice} className={styles.option} data-disabled={disabled}>
              <input
                type="radio"
                id={`${id}-${choice}`}
                name={id}
                checked={state.choice === choice}
                disabled={disabled}
                onChange={() => state.pick(choice)}
              />
              <span className={styles.text}>
                <span>{SUB_ORDER_TEXTS[choice].label}</span>
                <span className={styles.hint}>{disabled ? "Strukturen har inga tillverkade artiklar." : SUB_ORDER_TEXTS[choice].hint}</span>
              </span>
            </label>
          );
        })}
      </div>
    </Field>
  );
}

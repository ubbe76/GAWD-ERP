"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { Button } from "../ui/Button";
import { DateInput } from "../ui/DateInput";
import { Input } from "../ui/Field";
import { ApiError, apiFetch } from "../../lib/api";
import { apiErrorMessage } from "../../lib/errorMessages";
import { useUnsavedGuard } from "../../lib/unsavedGuard";

function quantityText(quantity: string): string {
  return String(Number(quantity));
}

// Antal och Planerat färdigdatum on an open TO, changed right on the card
// with one Spara (the user, 2026-12-23: from the kundorder beside it). Only
// what was changed is sent — the quantity first, since the server may refuse
// it (what is reported) and an increase replans the order.
export function OrderPlanFields({
  orderId,
  quantity,
  dueDate,
  onSaved,
  onDirtyChange,
}: {
  orderId: string;
  quantity: string;
  dueDate: string | null;
  // What the server had to say about the change (shown over the card).
  onSaved: (result: { warnings: string[]; message?: string }) => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [quantityValue, setQuantityValue] = useState(quantityText(quantity));
  const [dateValue, setDateValue] = useState(dueDate ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const quantityDirty = quantityValue.trim() === "" || Number(quantityValue) !== Number(quantity);
  const dateDirty = dateValue !== (dueDate ?? "");
  const dirty = quantityDirty || dateDirty;
  useUnsavedGuard(dirty);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // The server's value changed underneath (router.refresh() after another
  // action on the card): a stale draft is never sent over it.
  useEffect(() => setQuantityValue(quantityText(quantity)), [quantity]);
  useEffect(() => setDateValue(dueDate ?? ""), [dueDate]);

  async function save() {
    if (!dirty || pending) return;
    setError(null);
    if (quantityDirty && !(Number(quantityValue) > 0)) {
      setError("Ange ett antal som är större än 0.");
      return;
    }
    setPending(true);
    let saved: { warnings: string[]; message?: string } | null = null;
    try {
      if (quantityDirty) {
        const result = await apiFetch<{ order: { quantity: string }; warnings: string[] }>(`/api/v1/manufacturing-orders/${orderId}/change-quantity`, {
          method: "POST",
          body: JSON.stringify({ quantity: Number(quantityValue), expectedQuantity: Number(quantity) }),
        });
        const now = Number(result.order.quantity);
        saved = {
          warnings: result.warnings,
          message:
            now !== Number(quantityValue)
              ? `Antalet avrundades till ${now.toLocaleString("sv-SE", { maximumFractionDigits: 4 })} (artikelns Avrundning).`
              : undefined,
        };
        // Also when the rounding gave the quantity it had.
        setQuantityValue(quantityText(result.order.quantity));
      }
      if (dateDirty) {
        await apiFetch(`/api/v1/manufacturing-orders/${orderId}`, { method: "PATCH", body: JSON.stringify({ dueDate: dateValue || null }) });
        saved ??= { warnings: [] };
      }
    } catch (err) {
      const minimum = err instanceof ApiError && err.code === "mo-quantity-below-reported" ? (err.body as { minimum?: number }).minimum : undefined;
      setError(
        `${apiErrorMessage(err, "Kunde inte spara ändringen")}${minimum !== undefined ? ` (rapporterat: ${Number(minimum).toLocaleString("sv-SE", { maximumFractionDigits: 4 })})` : ""}`
      );
      // The card behind is out of date: read it again, the text stays.
      if (err instanceof ApiError && err.code === "mo-quantity-changed") saved ??= { warnings: [] };
    } finally {
      setPending(false);
      if (saved) onSaved(saved);
    }
  }

  function onEnter(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    void save();
  }

  return (
    <span style={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: "8px 20px" }}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <label htmlFor="moQuantity">Antal:</label>
        <span style={{ width: 96 }}>
          <Input id="moQuantity" size="sm" type="number" min="0" step="any" value={quantityValue} onChange={(e) => setQuantityValue(e.target.value)} onKeyDown={onEnter} />
        </span>
      </span>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <label htmlFor="dueDate" style={{ whiteSpace: "nowrap" }}>
          Planerat färdigdatum:
        </label>
        <DateInput id="dueDate" size="sm" value={dateValue} onValueChange={setDateValue} />
        <Button type="button" size="small" variant={dirty ? "primary" : "secondary"} disabled={pending || !dirty} onClick={() => void save()}>
          {pending ? "Sparar…" : "Spara"}
        </Button>
      </span>
      {dirty && !error && (
        <span style={{ color: "var(--color-text-secondary)" }}>Inte sparat — åtgärderna som räknar från antalet och färdigdatumet väntar.</span>
      )}
      {error && (
        <span role="alert" style={{ color: "var(--status-stopped-text)" }}>
          {error}
        </span>
      )}
    </span>
  );
}

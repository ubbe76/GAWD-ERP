"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { Button } from "../ui/Button";
import { Checkbox } from "../ui/Field";
import { FormActions, FormError, FormHint, FormNotice } from "../ui/Form";
import { GatedLink } from "../ui/GatedLink";
import { SectionHeading } from "../ui/SectionHeading";
import { PdfActions } from "../documents/PdfActions";
import { PurchaseOrderMailModal, type PurchaseOrderMailTarget } from "./PurchaseOrderMail";
import { StatusPill } from "../ui/StatusPill";
import { formatQuantity } from "../../lib/format";
import { REFILL_REASON_LABELS, refillErrorText, refillKindOf, refillNotNeededText, refillStaysInList, supplyResultWarnings, type CreateSupplyResult, type SupplyGroup, type SupplyPreview } from "../../lib/supply";
import styles from "../manufacturing/Pegging.module.css";

// Order på det som saknas — the parts the kundorder's and the TO card's dialogs
// share (KO → TO → inköp, etapp 1 and 2): the bought and lego lines per
// supplier, the lagerstyrda articles with their refills, the lines without a
// supplier, the notes and the result card with Maila. Everything shown is
// the server's preview.

// Köps / Lego: one block per supplier — on its draft or a new order.
// `ownOrderNumber`: a lego line without a batch is an operation of the TO
// the dialog is for (the TO card); otherwise it is a new TO's.
export function SupplyGroupsSection({ groups, kind, ownOrderNumber }: { groups: SupplyGroup[]; kind: "purchase" | "subcontract"; ownOrderNumber?: string }) {
  const list = groups.filter((g) => g.kind === kind);
  if (list.length === 0) return null;
  return (
    <>
      <SectionHeading>{kind === "purchase" ? "Köps" : "Lego"}</SectionHeading>
      {list.map((g) => (
        <div key={g.key}>
          <p className={styles.surplus}>
            <strong>{g.supplierName}</strong>
            <span className={styles.muted}> — {g.target ? `läggs till på utkastet ${g.target.orderNumber}` : "ny inköpsorder"}</span>
          </p>
          <ul className={styles.list}>
            {g.lines.map((l) => (
              <li key={l.key} className={styles.item}>
                <div className={styles.itemBody}>
                  <div>
                    <strong>{l.articleNumber}</strong> ·{" "}
                    {kind === "purchase"
                      ? l.articleName
                      : `Op ${l.sequenceNo} på ${l.batchKey === null && ownOrderNumber ? ownOrderNumber : "den nya tillverkningsordern"}`}
                  </div>
                  <div className={styles.dates}>
                    <span>
                      <span className={styles.label}>Antal </span>
                      {formatQuantity(l.quantity)}
                    </span>
                    {kind === "purchase" && l.needDate && (
                      <span>
                        <span className={styles.label}>Behövs </span>
                        {l.needDate}
                      </span>
                    )}
                    <span>
                      <span className={styles.label}>{kind === "purchase" ? "Önskat leveransdatum " : "Tillbaka "}</span>
                      {l.deliveryDate ?? "—"}
                      {l.late && <span className={styles.late}>{kind === "purchase" ? " · hinner inte före behovet" : " · hinner inte"}</span>}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

// Lagerstyrt: the warning and the refill, off by default (the user's choice
// 2026-12-01). What is ticked is the ARTICLE (Fyll på nu, 2026-12-13): the
// proposals under it are the list's picture now, and the server makes the
// article's proposals as they are once the new orders exist — the new TO
// moves the need to its own start, so the shown ones would be refused.
export function SupplyStockSection({
  stock,
  owner,
  refillArticles,
  setRefillArticles,
  canBuy,
  canMakeRefill,
  pending,
}: {
  stock: SupplyPreview["stock"];
  owner: "Ordern" | "Tillverkningsordern";
  refillArticles: ReadonlySet<string>;
  setRefillArticles: Dispatch<SetStateAction<Set<string>>>;
  canBuy: boolean;
  canMakeRefill: boolean;
  pending: boolean;
}) {
  if (stock.length === 0) return null;
  return (
    <>
      <SectionHeading>Lagerstyrt</SectionHeading>
      <FormHint attached>
        Lagerstyrda artiklar köps och tillverkas inte per order — de fylls på mot säkerhetslagret i Inköpsförslag och Tillverkningsförslag. Kryssa i{" "}
        <strong>Fyll på nu</strong> för att skapa påfyllnaden här: det som behövs fram till att {owner === "Ordern" ? "ordern" : "tillverkningsordern"} och de
        nya tillverkningsordrarna behöver artikeln, plus säkerhetslagret. Antal och datum räknas om när det andra har skapats. Senare behov står kvar i
        Inköpsförslag och Tillverkningsförslag.
      </FormHint>
      <ul className={styles.list}>
        {stock.map((s) => (
          <li key={s.articleId} className={styles.item}>
            <div className={styles.itemBody}>
              <div>
                <strong>{s.articleNumber}</strong> · {s.articleName}
              </div>
              <div className={styles.late}>
                {owner} saknar {formatQuantity(s.shortQuantity)} — lager och inkommande räcker inte
              </div>
              {refillKindOf(s) !== null &&
                (() => {
                  const allowed = refillKindOf(s) === "manufacture" ? canMakeRefill : canBuy;
                  return (
                    <label style={{ display: "flex", alignItems: "center", gap: 8 }} data-disabled={!allowed || undefined}>
                      <Checkbox
                        checked={refillArticles.has(s.articleId)}
                        disabled={!allowed || pending}
                        onChange={(e) =>
                          setRefillArticles((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(s.articleId);
                            else next.delete(s.articleId);
                            return next;
                          })
                        }
                      />
                      <span>Fyll på nu</span>
                    </label>
                  );
                })()}
              {(s.refills ?? []).map((r) => (
                <div key={r.key} className={styles.muted}>
                  Förslag nu: {r.kind === "manufacture" ? "tillverka" : "köp"} {formatQuantity(r.quantity)} ({REFILL_REASON_LABELS[r.reason]}
                  {r.latestDate ? `, senast ${r.latestDate}` : ""})
                  {r.late && <span className={styles.late}> · passerat</span>}
                  {refillStaysInList(r, s.horizonWeek, s.undatedNeed) && ` · väntas stå kvar i ${r.kind === "manufacture" ? "Tillverkningsförslag" : "Inköpsförslag"}`}
                </div>
              ))}
              {s.refills !== null && s.refills.length === 0 && <span className={styles.muted}>Inköps- och tillverkningsförslagen föreslår ingen påfyllnad just nu.</span>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export function SupplyWithoutSupplier({ items }: { items: SupplyPreview["withoutSupplier"] }) {
  if (items.length === 0) return null;
  return (
    <>
      <SectionHeading>Saknar leverantör</SectionHeading>
      <ul className={styles.notes}>
        {items.map((w, i) => (
          <li key={i}>
            {w.articleNumber}
            {w.sequenceNo !== null ? ` Op ${w.sequenceNo}` : ""} · {formatQuantity(w.quantity)} —{" "}
            {w.kind === "subcontract" ? "legooperationen saknar leverantör" : "artikeln saknar huvudleverantör"}, köps inte här
          </li>
        ))}
      </ul>
    </>
  );
}

export function SupplyNotes({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <ul className={styles.notes}>
      {notes.map((n, i) => (
        <li key={i}>{n}</li>
      ))}
    </ul>
  );
}

// What was made: the IOs (PDF, Skriv ut, Maila) and the TOs, the warnings
// and a refill that Skapa ordrar refused.
export function SupplyResult({
  result,
  onClose,
  canBuy,
}: {
  result: Pick<CreateSupplyResult, "orderNumber" | "purchaseOrders" | "warnings" | "refill"> & {
    deliveryDate?: string | null;
    manufacturingOrders: { id: string; orderNumber: string; articleNumber: string }[];
  };
  onClose: () => void;
  canBuy: boolean;
}) {
  // Maila on a purchase order — the recipient and language from its supplier.
  const [mailTarget, setMailTarget] = useState<PurchaseOrderMailTarget | null>(null);
  const [sent, setSent] = useState<string[]>([]);

  const purchaseOrders = [...result.purchaseOrders, ...(result.refill?.purchaseOrders ?? []).map((o) => ({ ...o, created: true, kind: "purchase" as const }))];
  const manufacturingOrders = [...result.manufacturingOrders, ...(result.refill?.manufacturingOrders ?? [])];
  // The refill: covered meanwhile is said neutrally, a refusal as an error.
  const notNeeded = refillNotNeededText(result.refill?.notNeeded);
  const refillError = refillErrorText(result.refill?.errors ?? []);
  // The supply's warnings and the refill's (late against the new TO's start).
  const warnings = supplyResultWarnings(result);
  return (
    <>
      <FormNotice role="status">
        Klart för {result.orderNumber}: {manufacturingOrders.length} {manufacturingOrders.length === 1 ? "tillverkningsorder" : "tillverkningsordrar"} och{" "}
        {purchaseOrders.length} inköpsorder
        {result.deliveryDate ? ` · leveransdatum ${result.deliveryDate}` : ""}.
      </FormNotice>
      <ul className={styles.list}>
        {purchaseOrders.map((po) => (
          <li key={po.id} className={styles.item}>
            <div className={styles.itemBody}>
              <div>
                <GatedLink href={`/inkop/ordrar/${po.id}`}>{po.orderNumber}</GatedLink> · {po.supplierName} · {po.rowCount}{" "}
                {po.rowCount === 1 ? "rad" : "rader"}
                {!po.created && <span className={styles.muted}> · tillagda på utkastet</span>}
              </div>
              <div className={styles.dates}>
                <PdfActions href={`/api/v1/purchase-orders/${po.id}/pdf`} />
                {canBuy && (
                  <Button type="button" variant="ghost" size="small" onClick={() => setMailTarget(po)}>
                    Maila
                  </Button>
                )}
                {sent.includes(po.id) && <StatusPill status="running" label="Skickad" compact />}
              </div>
            </div>
          </li>
        ))}
        {manufacturingOrders.map((mo) => (
          <li key={mo.id} className={styles.item}>
            <div className={styles.itemBody}>
              <div>
                <GatedLink href={`/tillverkning/ordrar/${mo.id}`}>{mo.orderNumber}</GatedLink> · {mo.articleNumber}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {warnings.length > 0 && (
        <FormNotice>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </FormNotice>
      )}
      {notNeeded && <FormNotice>{notNeeded}</FormNotice>}
      {refillError && <FormError>{refillError}</FormError>}
      <FormActions>
        <Button type="button" variant="secondary" onClick={onClose}>
          Stäng
        </Button>
      </FormActions>
      <PurchaseOrderMailModal
        target={mailTarget}
        onClose={() => setMailTarget(null)}
        onSent={(id) => {
          setSent((prev) => [...prev, id]);
          setMailTarget(null);
        }}
      />
    </>
  );
}

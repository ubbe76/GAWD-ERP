"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, apiFetch } from "../../lib/api";
import { confirmDialog } from "../../lib/confirm";
import { stockholmToday } from "../../lib/date";
import { apiErrorMessage } from "../../lib/errorMessages";
import { formatQuantity, formatUnitPrice } from "../../lib/format";
import {
  PRICE_ADJUSTMENT_KIND_LABELS,
  PRICE_ADJUSTMENT_PROBLEM_LABELS,
  PRICE_ADJUSTMENT_ROUNDINGS,
  PRICE_ADJUSTMENT_ROUNDING_LABELS,
  alreadyPlannedWarning,
  changeProblem,
  confirmSaveText,
  editedRow,
  editedRows,
  formatRowChange,
  hasStaffelRows,
  ownValueCount,
  partnerColumnLabel,
  previewBodyOf,
  previewSummary,
  rowsPayload,
  saveLabel,
  selectableKeys,
  selectedAfterOwnChange,
  selectedAfterStale,
  selectionFieldsOf,
  stalePreviewOf,
  validFromProblem,
  type PriceAdjustmentChangeBody,
  type PriceAdjustmentEditedRow,
  type PriceAdjustmentForm,
  type PriceAdjustmentKind,
  type PriceAdjustmentPreview,
  type PriceAdjustmentRounding,
} from "../../lib/priceAdjustment";
import { useUnsavedGuard } from "../../lib/unsavedGuard";
import { ARTICLE_TYPE_LABELS, type ArticleType } from "../../lib/types";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { CurrencyInput } from "../ui/CurrencyInput";
import { DateInput } from "../ui/DateInput";
import { Checkbox, Input, Select, Textarea } from "../ui/Field";
import { FormError, FormHint, FormNotice, FormStack } from "../ui/Form";
import { GatedLink } from "../ui/GatedLink";
import { SegmentedToggle } from "../ui/SegmentedToggle";
import { SelectAllCheckbox } from "../ui/SelectAllCheckbox";
import { shareTrack, Table } from "../ui/Table";
import styles from "./PriceAdjustment.module.css";

interface Option {
  id: string;
  label: string;
}

// The preview on screen and the change it was computed for — the save sends
// exactly that change, never the form's (the form cannot differ: changing a
// selection or change field drops the preview).
interface Shown {
  body: PriceAdjustmentChangeBody;
  preview: PriceAdjustmentPreview;
}

type TableRow = PriceAdjustmentEditedRow & { id: string };

// The fields outside the preview: changing them keeps it.
const KEEPS_PREVIEW: readonly (keyof PriceAdjustmentForm)[] = ["validFrom", "note"];

export function NewPriceAdjustmentPageClient({
  kinds,
  initial,
  today: renderedToday,
  suppliers,
  articleGroups,
  articleCodes,
  priceLists,
  customers,
}: {
  // The kinds the user may write (writablePriceKinds), never empty.
  kinds: PriceAdjustmentKind[];
  initial: PriceAdjustmentForm;
  // The Stockholm day the page was rendered on.
  today: string;
  suppliers: Option[];
  articleGroups: Option[];
  articleCodes: Option[];
  priceLists: Option[];
  customers: Option[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<PriceAdjustmentForm>(initial);
  // The day the page was rendered, moved on when the user saves on a later
  // day (a page left open past midnight): the button, the question and the
  // date check must say what the server will do — Gäller från equal to the
  // server's today is applied at once.
  const [today, setToday] = useState(renderedToday);
  const [shown, setShown] = useState<Shown | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Egen ändring per row (key → the field's text; "" or absent = the
  // adjustment's value). Dropped with the preview.
  const [ownTexts, setOwnTexts] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [staleNotice, setStaleNotice] = useState(false);
  const [saved, setSaved] = useState(false);
  // A preview answer for an older request never lands (the form has changed).
  const requestSeq = useRef(0);

  useUnsavedGuard(shown !== null && !saved);

  function set(patch: Partial<PriceAdjustmentForm>) {
    setForm((current) => ({ ...current, ...patch }));
    if ((Object.keys(patch) as (keyof PriceAdjustmentForm)[]).every((key) => KEEPS_PREVIEW.includes(key))) return;
    // Förhandsgranska must be pressed again.
    requestSeq.current += 1;
    setRunning(false);
    setShown(null);
    setSelected(new Set());
    setOwnTexts({});
    setError(null);
    setSaveError(null);
    setStaleNotice(false);
  }

  const fields = selectionFieldsOf(form.kind);
  const valueProblem = changeProblem(form.method, form.value);
  const dateProblem = validFromProblem(form.validFrom, today);

  async function onPreview() {
    const body = previewBodyOf(form);
    if (!body) {
      setError(valueProblem);
      return;
    }
    const seq = ++requestSeq.current;
    setRunning(true);
    setError(null);
    setSaveError(null);
    setStaleNotice(false);
    try {
      const preview = await apiFetch<PriceAdjustmentPreview>("/api/v1/price-adjustments/preview", {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (seq !== requestSeq.current) return;
      // A new preview of the same change keeps the rows' Egen ändring (any
      // change of the form has dropped them already).
      setShown({ body, preview });
      setSelected(new Set(selectableKeys(preview.rows)));
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setShown(null);
      setError(apiErrorMessage(err, "Kunde inte förhandsgranska prisjusteringen"));
    } finally {
      if (seq === requestSeq.current) setRunning(false);
    }
  }

  // The preview's rows with each row's Egen ändring applied — what the table
  // shows and the save sends.
  const rows = useMemo(() => (shown ? editedRows(shown.preview.rows, ownTexts, shown.body) : undefined), [shown, ownTexts]);
  const previewByKey = useMemo(() => new Map((shown?.preview.rows ?? []).map((r) => [r.key, r])), [shown]);
  const selectable = useMemo(() => (rows ? selectableKeys(rows) : []), [rows]);
  const selectedCount = selectable.filter((key) => selected.has(key)).length;
  const tableRows: TableRow[] = useMemo(() => (rows ?? []).map((r) => ({ ...r, id: r.key })), [rows]);

  function onOwnChange(row: PriceAdjustmentEditedRow, text: string) {
    const base = previewByKey.get(row.key);
    if (!shown || !base) return;
    setOwnTexts((current) => ({ ...current, [row.key]: text }));
    setSelected((current) => selectedAfterOwnChange(row, editedRow(base, text, shown.body), current));
  }

  // True (and the user told) when the Stockholm day is no longer the one the
  // page shows: nothing is sent, the button and the question follow the new
  // day on the next click.
  function dayHasChanged(): boolean {
    const now = stockholmToday();
    if (now === today) return false;
    setToday(now);
    setSaveError("Dagen har bytts sedan sidan öppnades — kontrollera Gäller från och spara igen.");
    return true;
  }

  async function onSave() {
    if (!shown || saving || !rows) return;
    const chosen = rowsPayload(rows, selected);
    if (chosen.length === 0) return;
    if (dayHasChanged()) return;
    if (dateProblem) {
      setSaveError(dateProblem);
      return;
    }
    const label = saveLabel(form.validFrom, today);
    if (!(await confirmDialog(confirmSaveText(chosen.length, form.validFrom, today, ownValueCount(chosen.map((r) => ({ ownValue: r.value ?? null })))), { confirmLabel: label })))
      return;
    // The question may have stood open across midnight too.
    if (dayHasChanged()) return;
    setSaving(true);
    setSaveError(null);
    setStaleNotice(false);
    try {
      const note = form.note.trim();
      const created = await apiFetch<{ id: string }>("/api/v1/price-adjustments", {
        method: "POST",
        body: JSON.stringify({ ...shown.body, validFrom: form.validFrom, ...(note ? { note } : {}), rows: chosen }),
      });
      setSaved(true);
      router.push(`/artiklar/prisjustering/${created.id}`);
    } catch (err) {
      // Prices changed since the preview: nothing was written, and the
      // answer carries what the selection holds now.
      const fresh = err instanceof ApiError && err.code === "price-adjustment-stale" ? stalePreviewOf(err.body) : null;
      if (fresh) {
        // The rows' Egen ändring stays: a key still in the selection keeps
        // its field.
        setSelected(selectedAfterStale(shown.preview.rows, selected, editedRows(fresh.rows, ownTexts, shown.body)));
        setShown({ body: shown.body, preview: fresh });
        setStaleNotice(true);
      } else {
        setSaveError(apiErrorMessage(err, "Kunde inte spara prisjusteringen"));
      }
      setSaving(false);
    }
  }

  const partnerLabel = partnerColumnLabel(form.kind);
  const staffel = rows ? hasStaffelRows(rows) : false;
  const anyRemark = rows ? rows.some((r) => r.problem !== null || r.ownProblem !== null || r.alreadyPlanned) : false;
  const ownUnitIsPercent = shown?.body.method === "percent";
  // The adjustment's value as the empty field's placeholder: "4", "−2,5".
  const ownPlaceholder = shown ? String(shown.body.value).replace(".", ",").replace("-", "−") : "";
  const columns = [
    {
      key: "select",
      label: "Markera",
      width: "28px",
      header: (
        <SelectAllCheckbox
          checked={selectable.length > 0 && selectedCount === selectable.length}
          indeterminate={selectedCount > 0 && selectedCount < selectable.length}
          disabled={selectable.length === 0 || saving}
          onChange={(on) => setSelected(on ? new Set(selectable) : new Set())}
          ariaLabel="Markera alla priser"
        />
      ),
    },
    { key: "articleNumber", label: "Artikel", width: shareTrack(100) },
    { key: "articleName", label: "Benämning", width: shareTrack(150, 2) },
    ...(partnerLabel ? [{ key: "partner", label: partnerLabel, width: shareTrack(120, 1.5) }] : []),
    ...(staffel ? [{ key: "fromQuantity", label: "Från antal", width: shareTrack(70), align: "right" as const }] : []),
    { key: "currency", label: "Valuta", width: "56px" },
    { key: "oldPrice", label: "Nuvarande", width: shareTrack(90), align: "right" as const },
    { key: "own", label: "Egen ändring", width: "120px", align: "right" as const },
    { key: "newPrice", label: "Nytt", width: shareTrack(90), align: "right" as const },
    { key: "change", label: "Ändring", width: shareTrack(120), align: "right" as const },
    ...(anyRemark ? [{ key: "remark", label: "Anmärkning", width: shareTrack(110) }] : []),
  ];

  function renderCell(r: TableRow, key: string) {
    switch (key) {
      case "select":
        return (
          <Checkbox
            checked={r.problem === null && r.ownProblem === null && selected.has(r.key)}
            disabled={r.problem !== null || r.ownProblem !== null || saving}
            title={r.problem ? PRICE_ADJUSTMENT_PROBLEM_LABELS[r.problem] : (r.ownProblem ?? undefined)}
            aria-label={`Markera ${r.articleNumber}`}
            onChange={(e) =>
              setSelected((prev) => {
                const next = new Set(prev);
                if (e.target.checked) next.add(r.key);
                else next.delete(r.key);
                return next;
              })
            }
          />
        );
      case "articleNumber":
        return <GatedLink href={`/artiklar/${r.articleId}`}>{r.articleNumber}</GatedLink>;
      case "articleName":
        return r.articleName;
      case "partner":
        return r.partner ?? "–";
      case "fromQuantity":
        return formatQuantity(r.fromQuantity);
      case "currency":
        return r.currency;
      case "oldPrice":
        return formatUnitPrice(r.oldPrice);
      case "own":
        return (
          <span className={styles.ownCell}>
            <Input
              type="number"
              size="sm"
              className={styles.ownInput}
              step={ownUnitIsPercent ? "0.01" : "any"}
              inputMode="decimal"
              value={r.ownText}
              placeholder={ownPlaceholder}
              disabled={saving}
              aria-invalid={r.ownProblem ? true : undefined}
              aria-label={`Egen ändring för ${r.articleNumber}${r.partner ? `, ${r.partner}` : ""}${staffel ? `, från antal ${formatQuantity(r.fromQuantity)}` : ""}`}
              title="Tomt fält = justeringens ändring"
              onChange={(e) => onOwnChange(r, e.target.value)}
            />
            {ownUnitIsPercent ? "%" : r.currency}
          </span>
        );
      // An Egen ändring that cannot be used gives the row no new price — the
      // general change's would read as what the row gets.
      case "newPrice":
        return r.ownProblem ? (
          <span className={styles.muted}>—</span>
        ) : (
          <span className={r.problem ? styles.problem : undefined}>{formatUnitPrice(r.newPrice)}</span>
        );
      case "change":
        return r.ownProblem ? <span className={styles.muted}>—</span> : formatRowChange(r);
      case "remark":
        return r.ownProblem ? (
          <span className={styles.problem}>{r.ownProblem}</span>
        ) : r.problem ? (
          <span className={styles.problem}>{PRICE_ADJUSTMENT_PROBLEM_LABELS[r.problem]}</span>
        ) : r.alreadyPlanned ? (
          <span className={styles.muted}>Redan planerad</span>
        ) : null;
      default:
        return null;
    }
  }

  const toggleIn = <T,>(list: T[], value: T, on: boolean): T[] => (on ? [...list.filter((v) => v !== value), value] : list.filter((v) => v !== value));
  const plannedWarning = shown ? alreadyPlannedWarning(shown.preview.alreadyPlannedCount) : null;
  const busy = running || saving;

  return (
    <div className={styles.stack}>
      <Card maxWidth="none">
        <FormStack>
          <div className={styles.compactField}>
            <span className={styles.label}>Pristyp</span>
            <SegmentedToggle
              value={form.kind}
              options={kinds.map((kind) => ({ value: kind, label: PRICE_ADJUSTMENT_KIND_LABELS[kind] }))}
              onChange={(kind) => set({ kind })}
              disabled={saving}
              ariaLabel="Pristyp"
            />
          </div>
          {form.kind === "customer" && (
            <FormHint>Kundpris justerar kundernas priser per artikel — inte rabatter i procent, varugruppsregler eller ställpriser.</FormHint>
          )}

          <fieldset className={styles.section} disabled={saving}>
            <legend className={styles.legend}>Urval</legend>
            <div className={styles.grid}>
              {fields.priceList && (
                <div className={styles.compactField}>
                  <label className={styles.label} htmlFor="pj-price-list">
                    Prislista
                  </label>
                  <Select id="pj-price-list" value={form.priceListId} onChange={(e) => set({ priceListId: e.target.value })}>
                    <option value="">Alla</option>
                    {priceLists.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              {fields.customer && (
                <div className={styles.compactField}>
                  <label className={styles.label} htmlFor="pj-customer">
                    Kund
                  </label>
                  <Select id="pj-customer" value={form.customerId} onChange={(e) => set({ customerId: e.target.value })}>
                    <option value="">Alla</option>
                    {customers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div className={styles.compactField}>
                <label className={styles.label} htmlFor="pj-supplier">
                  {form.kind === "supplier" ? "Leverantör" : "Huvudleverantör"}
                </label>
                <Select id="pj-supplier" value={form.supplierId} onChange={(e) => set({ supplierId: e.target.value })}>
                  <option value="">Alla</option>
                  {suppliers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className={styles.compactField}>
                <label className={styles.label} htmlFor="pj-code">
                  Artikelkod
                </label>
                <Select id="pj-code" value={form.articleCodeId} onChange={(e) => set({ articleCodeId: e.target.value })}>
                  <option value="">Alla</option>
                  {articleCodes.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </div>
              {fields.currency && (
                <div className={styles.compactField}>
                  <label className={styles.label} htmlFor="pj-currency">
                    Valuta
                  </label>
                  <CurrencyInput id="pj-currency" value={form.currency} placeholder="Alla" onValueChange={(currency) => set({ currency })} />
                </div>
              )}
              <div className={styles.compactField}>
                <label className={styles.label} htmlFor="pj-search">
                  Sök
                </label>
                <Input
                  id="pj-search"
                  value={form.search}
                  maxLength={100}
                  placeholder="Artikelnummer eller benämning"
                  onChange={(e) => set({ search: e.target.value })}
                />
              </div>
            </div>
            <div className={styles.grid}>
              <div className={styles.compactField}>
                <span className={styles.label} id="pj-groups-label">
                  Varugrupp
                </span>
                {articleGroups.length === 0 ? (
                  <span className={styles.summary}>Inga varugrupper finns.</span>
                ) : (
                  <div className={styles.checkList} role="group" aria-labelledby="pj-groups-label">
                    {articleGroups.map((g) => (
                      <label key={g.id} className={styles.checkLine}>
                        <Checkbox
                          checked={form.articleGroupIds.includes(g.id)}
                          onChange={(e) => set({ articleGroupIds: toggleIn(form.articleGroupIds, g.id, e.target.checked) })}
                        />
                        {g.label}
                      </label>
                    ))}
                  </div>
                )}
                <FormHint>Ingen markerad = alla varugrupper.</FormHint>
              </div>
              <div className={styles.compactField}>
                <span className={styles.label} id="pj-types-label">
                  Artikeltyp
                </span>
                <div className={styles.checkRow} role="group" aria-labelledby="pj-types-label">
                  {(Object.keys(ARTICLE_TYPE_LABELS) as ArticleType[]).map((t) => (
                    <label key={t} className={styles.checkLine}>
                      <Checkbox
                        checked={form.articleTypes.includes(t)}
                        onChange={(e) => set({ articleTypes: toggleIn(form.articleTypes, t, e.target.checked) })}
                      />
                      {ARTICLE_TYPE_LABELS[t]}
                    </label>
                  ))}
                </div>
                <FormHint>Ingen markerad = alla typer.</FormHint>
                <label className={styles.checkLine}>
                  <Checkbox checked={form.activeOnly} onChange={(e) => set({ activeOnly: e.target.checked })} />
                  Bara aktiva artiklar
                </label>
              </div>
            </div>
          </fieldset>

          <fieldset className={styles.section} disabled={saving}>
            <legend className={styles.legend}>Ändring</legend>
            <div className={styles.changeRow}>
              <div className={styles.compactField}>
                <span className={styles.label}>Ändra med</span>
                <SegmentedToggle
                  value={form.method}
                  options={[
                    { value: "percent", label: "Procent" },
                    { value: "amount", label: "Belopp" },
                  ]}
                  onChange={(method) => set({ method, value: "" })}
                  ariaLabel="Ändra med procent eller belopp"
                />
              </div>
              <div className={styles.compactField}>
                <label className={styles.label} htmlFor="pj-value">
                  {form.method === "percent" ? "Procent (+ höjer, − sänker)" : "Belopp (+ höjer, − sänker)"}
                </label>
                <span className={styles.valueLine}>
                  <Input
                    id="pj-value"
                    type="number"
                    size="sm"
                    step={form.method === "percent" ? "0.01" : "any"}
                    inputMode="decimal"
                    value={form.value}
                    onChange={(e) => set({ value: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void onPreview();
                      }
                    }}
                  />
                  {form.method === "percent" ? "%" : "i radens valuta"}
                </span>
              </div>
              <div className={styles.compactField}>
                <label className={styles.label} htmlFor="pj-rounding">
                  Avrundning
                </label>
                <Select
                  id="pj-rounding"
                  size="md"
                  value={form.rounding}
                  onChange={(e) => set({ rounding: e.target.value as PriceAdjustmentRounding })}
                >
                  {PRICE_ADJUSTMENT_ROUNDINGS.map((r) => (
                    <option key={r} value={r}>
                      {PRICE_ADJUSTMENT_ROUNDING_LABELS[r]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className={styles.compactField}>
                <label className={styles.label} htmlFor="pj-valid-from">
                  Gäller från
                </label>
                <DateInput id="pj-valid-from" size="sm" value={form.validFrom} min={today} onValueChange={(validFrom) => set({ validFrom })} />
              </div>
            </div>
            {form.method === "amount" && fields.currency && (
              <FormHint>Ett belopp gäller i varje pris egen valuta — har urvalet flera valutor, välj Valuta i urvalet.</FormHint>
            )}
            <div className={styles.compactField}>
              <label className={styles.label} htmlFor="pj-note">
                Anteckning
              </label>
              <Textarea id="pj-note" rows={2} maxLength={2000} value={form.note} onChange={(e) => set({ note: e.target.value })} />
            </div>
          </fieldset>

          <div className={styles.actions}>
            <Button type="button" variant={shown ? "secondary" : "primary"} onClick={() => void onPreview()} disabled={busy}>
              {running ? "Hämtar…" : "Förhandsgranska"}
            </Button>
            {!shown && !running && <span className={styles.summary}>Förhandsgranskningen visar vilka priser som ändras — inget sparas förrän du genomför eller planerar.</span>}
          </div>
          <FormError>{error}</FormError>
        </FormStack>
      </Card>

      {shown && rows && (
        <>
          {staleNotice && (
            <FormNotice role="alert">
              Priserna har ändrats sedan förhandsgranskningen — inget har sparats. Tabellen visar priserna som de är nu; granska och spara igen.
            </FormNotice>
          )}
          {plannedWarning && <FormNotice>{plannedWarning}</FormNotice>}
          <div className={styles.summary} role="status">
            {rows.length === 0 ? "Inga priser matchar urvalet." : previewSummary(rows, selectedCount)}
            {shown.preview.currencies.length > 1 && ` · Valutor: ${shown.preview.currencies.join(", ")}`}
          </div>
          {rows.length > 0 && (
            <>
              <div className={styles.tableWrap}>
                <div className={styles.tableMin}>
                  <Table columns={columns} rows={tableRows} renderCell={renderCell} emptyText="Inga priser matchar urvalet" />
                </div>
              </div>
              <Card maxWidth="none">
                <div className={styles.actions}>
                  <Button type="button" onClick={() => void onSave()} disabled={busy || selectedCount === 0 || dateProblem !== null}>
                    {saving ? "Sparar…" : saveLabel(form.validFrom, today)}
                  </Button>
                  <span className={styles.summary}>
                    {dateProblem ??
                      (saveLabel(form.validFrom, today) === "Genomför"
                        ? "Gäller från är i dag — priserna ändras direkt."
                        : `Priserna ändras ${form.validFrom}. Fram till dess kan justeringen avbrytas.`)}
                  </span>
                </div>
                <FormError>{saveError}</FormError>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}

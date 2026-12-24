"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ArticlePicker } from "../ui/ArticlePicker";
import { Button } from "../ui/Button";
import { Checkbox, Field, Input, Select } from "../ui/Field";
import { FormActions, FormError, FormHint, FormNotice } from "../ui/Form";
import { Modal } from "../ui/Modal";
import { SelectAllCheckbox } from "../ui/SelectAllCheckbox";
import { StatusPill } from "../ui/StatusPill";
import { Table, TableSkeleton } from "../ui/Table";
import { convertQuantityInput } from "../ui/UnitSelect";
import { apiFetch } from "../../lib/api";
import { articleFileHref, DRAWING_FILE_ACCEPT, uploadArticleFile } from "../../lib/articleFiles";
import { confirmDialog } from "../../lib/confirm";
import {
  addedText,
  asExisting,
  asNew,
  draftBody,
  draftRows,
  draftSummary,
  existingRows,
  OUTCOME_TEXT,
  partsListFiles,
  readText,
  rowNotes,
  rowProblem,
  rowStatus,
  statusSummary,
  submitLabel,
  SUGGESTION_TEXT,
  withArticle,
  withLoadedUnits,
  type DraftRow,
  type DrawingBomArticle,
  type DrawingBomProposal,
  type RegisterUnit,
} from "../../lib/drawingBom";
import { apiErrorMessage } from "../../lib/errorMessages";
import { formatQuantity } from "../../lib/format";
import { aiModelName } from "../../lib/invoiceScan";
import { ARTICLE_TYPE_LABELS, type Article, type ArticleFile, type ArticleType, type ArticleUnit, type BomComponent } from "../../lib/types";
import styles from "./DrawingBomDialog.module.css";

// Läs in från ritning (Beredning, Material; the user's wish 2026-12-24): the
// parts list on the article's drawing as a list to review. The drawing is
// read as the dialog opens — one press — and nothing is written until Lägg
// till at the bottom, which writes every ticked row or none. An article whose
// number is the printed one is linked at once; any other likeness is only a
// suggestion the user takes or leaves.

const COLUMNS = [
  { key: "select", label: "", width: "20px" },
  { key: "position", label: "Pos.", width: "56px" },
  { key: "printed", label: "På ritningen", width: "minmax(150px, 1fr)" },
  { key: "article", label: "Artikel", width: "minmax(342px, 2fr)" },
  { key: "quantity", label: "Antal", width: "84px" },
  { key: "unit", label: "Enhet", width: "76px" },
];

export function DrawingBomDialog({
  articleId,
  bom,
  open,
  onClose,
  onAdded,
  onFilesChanged,
}: {
  articleId: string;
  bom: BomComponent[];
  open: boolean;
  onClose: () => void;
  onAdded: (notice: string) => void;
  // A drawing uploaded from here: the panel Ritningar och filer reads again.
  onFilesChanged: () => void;
}) {
  // The list has been worked on: closing asks first.
  const edited = useRef(false);
  async function close() {
    if (edited.current && !(await confirmDialog("Stänga utan att lägga till raderna?", { confirmLabel: "Stäng" }))) return;
    edited.current = false;
    onClose();
  }
  return (
    <Modal open={open} onClose={() => void close()} title="Läs in struktur från ritning" wide portal>
      <DrawingBomReview
        articleId={articleId}
        bom={bom}
        edited={edited}
        onClose={() => void close()}
        onFilesChanged={onFilesChanged}
        onAdded={(notice) => {
          edited.current = false;
          onAdded(notice);
        }}
      />
    </Modal>
  );
}

function DrawingBomReview({
  articleId,
  bom,
  edited,
  onClose,
  onAdded,
  onFilesChanged,
}: {
  articleId: string;
  bom: BomComponent[];
  edited: { current: boolean };
  onClose: () => void;
  onAdded: (notice: string) => void;
  onFilesChanged: () => void;
}) {
  const [files, setFiles] = useState<ArticleFile[] | null>(null);
  const [fileId, setFileId] = useState("");
  const [units, setUnits] = useState<RegisterUnit[]>([]);
  const [proposal, setProposal] = useState<DrawingBomProposal | null>(null);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [busy, setBusy] = useState<"rules" | "ai" | "upload" | "save" | null>("rules");
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Only the last asked reading counts (another drawing chosen meanwhile).
  const reading = useRef(0);

  async function read(id: string, engine: "rules" | "ai", registerUnits: RegisterUnit[]) {
    const seq = ++reading.current;
    setBusy(engine);
    setError(null);
    setSaveError(null);
    try {
      const answer = await apiFetch<DrawingBomProposal>(`/api/v1/articles/${articleId}/files/${id}/structure-proposal`, {
        method: "POST",
        body: JSON.stringify({ engine }),
      });
      if (seq !== reading.current) return;
      setProposal(answer);
      // An AI reading that failed leaves the list there was.
      if (engine === "rules" || answer.rows.length > 0) {
        setRows(draftRows(answer.rows, bom, registerUnits));
        edited.current = false;
      }
    } catch (err) {
      if (seq === reading.current) setError(apiErrorMessage(err, "Kunde inte läsa ritningen"));
    } finally {
      if (seq === reading.current) setBusy(null);
    }
  }

  async function start(registerUnits: RegisterUnit[]) {
    const all = partsListFiles(await apiFetch<ArticleFile[]>(`/api/v1/articles/${articleId}/files`));
    setFiles(all);
    const first = all[0];
    if (!first) return setBusy(null);
    setFileId(first.id);
    await read(first.id, "rules", registerUnits);
  }

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Without the units a new article is simply "st".
    apiFetch<RegisterUnit[]>("/api/v1/units")
      .catch(() => [])
      .then((loaded) => {
        setUnits(loaded);
        return start(loaded);
      })
      .catch((err) => {
        setBusy(null);
        setError(apiErrorMessage(err, "Kunde inte läsa artikelns filer"));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mayReplace = async () =>
    !edited.current || (await confirmDialog("Ändringarna i listan försvinner när ritningen läses på nytt.", { confirmLabel: "Läs på nytt" }));

  async function chooseFile(id: string) {
    if (!(await mayReplace())) return;
    setFileId(id);
    setProposal(null);
    setRows([]);
    await read(id, "rules", units);
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy("upload");
    setError(null);
    try {
      await uploadArticleFile(articleId, file);
      onFilesChanged();
      await start(units);
    } catch (err) {
      setError(apiErrorMessage(err, "Uppladdningen misslyckades"));
      setBusy(null);
    }
  }

  function change(id: string, next: (row: DraftRow) => DraftRow) {
    edited.current = true;
    setSaveError(null);
    setRows((all) => all.map((row) => (row.id === id ? next(row) : row)));
  }
  const patch = (id: string, fields: Partial<DraftRow>) => change(id, (row) => ({ ...row, ...fields }));

  // The base unit at once, the article's other units when they arrive.
  function pick(id: string, article: Article) {
    const linked: DrawingBomArticle = {
      id: article.id,
      articleNumber: article.articleNumber,
      name: article.name,
      type: article.type,
      active: article.active,
      units: [{ unitId: "", code: article.unit, factor: 1 }],
    };
    change(id, (row) => withArticle(row, linked));
    apiFetch<ArticleUnit[]>(`/api/v1/articles/${article.id}/units`)
      .then((more) =>
        setRows((all) =>
          all.map((row) =>
            row.id === id ? withLoadedUnits(row, article.id, more.map((unit) => ({ unitId: unit.unitId, code: unit.unitCode, factor: Number(unit.quantityPerBase) }))) : row
          )
        )
      )
      .catch(() => {});
  }

  const summary = draftSummary(rows);
  async function save() {
    if (summary.problems > 0) {
      setSaveError(summary.problems === 1 ? "En rad saknar en uppgift. Fyll i den eller bocka ur raden." : `${summary.problems} rader saknar en uppgift. Fyll i dem eller bocka ur raderna.`);
      listRef.current?.querySelector("[data-problem]")?.scrollIntoView({ block: "center" });
      return;
    }
    setBusy("save");
    setSaveError(null);
    try {
      const result = await apiFetch<{ added: number; created: { articleNumber: string }[] }>(`/api/v1/articles/${articleId}/bom/batch`, {
        method: "POST",
        body: JSON.stringify(draftBody(rows)),
      });
      onAdded(addedText(result.added, result.created.map((article) => article.articleNumber)));
    } catch (err) {
      setSaveError(apiErrorMessage(err, "Kunde inte lägga till raderna"));
      setBusy(null);
    }
  }

  if (files === null) return error ? <FormError>{error}</FormError> : <TableSkeleton label="Läser ritningen …" columns={6} />;
  if (files.length === 0) {
    return (
      <>
        <FormError>{error}</FormError>
        <FormHint>
          Artikeln har ingen ritning att läsa. Välj en PDF, JPEG eller PNG med stycklistan, högst 20 MB. Filen sparas på artikeln
          under Ritningar och filer.
        </FormHint>
        <div className={styles.upload}>
          <Field label="Ritning" htmlFor="drawingBomUpload">
            <input id="drawingBomUpload" type="file" accept={DRAWING_FILE_ACCEPT} disabled={busy !== null} onChange={(e) => void upload(e)} />
          </Field>
          {busy === "upload" && <FormHint role="status">Laddar upp …</FormHint>}
        </div>
      </>
    );
  }

  const file = files.find((f) => f.id === fileId) ?? files[0]!;
  const existing = existingRows(rows, bom);
  // Rows that can be ticked with the header's checkbox.
  const selectable = rows.filter((row) => !row.printed.self);
  const ticked = selectable.filter((row) => row.include).length;
  const saving = busy === "save";

  function fileLabel(f: ArticleFile) {
    return f.drawingNumber ? `${f.drawingNumber}${f.revision ? ` rev ${f.revision}` : ""} · ${f.filename}` : f.filename;
  }

  function renderArticle(row: DraftRow) {
    const number = row.printed.articleNumber ?? row.printed.name ?? "raden";
    const { suggestion } = row.printed;
    const problem = rowProblem(row);
    const status = rowStatus(row, existing.get(row.id));
    return (
      <div className={styles.article}>
        {row.kind === "new" ? (
          <div className={styles.newArticle}>
            <Input
              value={row.newNumber}
              maxLength={50}
              placeholder="Nästa nr"
              aria-label={`Nytt artikelnummer för ${number}`}
              onChange={(e) => patch(row.id, { newNumber: e.target.value })}
            />
            <Input
              value={row.newName}
              maxLength={255}
              placeholder="Benämning"
              aria-label={`Benämning för ${number}`}
              onChange={(e) => patch(row.id, { newName: e.target.value })}
            />
            <Select value={row.newType} aria-label={`Typ för ${number}`} onChange={(e) => patch(row.id, { newType: e.target.value as ArticleType })}>
              {(["purchased", "manufactured", "service"] as const).map((type) => (
                <option key={type} value={type}>
                  {ARTICLE_TYPE_LABELS[type]}
                </option>
              ))}
            </Select>
          </div>
        ) : (
          <ArticlePicker id={`drawingBomArticle-${row.id}`} value={row.article} excludeId={articleId} onChange={(article) => article && pick(row.id, article)} />
        )}
        <div className={styles.status} data-quiet={status.quiet || undefined} data-problem={status.kind === "choose" && problem ? "" : undefined}>
          <StatusPill status={status.tone} quiet={status.quiet} label={status.label} />
          {/* An article linked by its own number needs no way out: the row
              can be unticked, or another article chosen in the field. */}
          {row.kind === "new" ? (
            <button type="button" className={styles.link} onClick={() => change(row.id, asExisting)}>
              Välj befintlig artikel
            </button>
          ) : (
            !(row.article && row.article === row.printed.article) && (
              <>
                {row.kind === "undecided" && suggestion && (
                  <button type="button" className={styles.link} onClick={() => change(row.id, (r) => withArticle(r, suggestion.article))}>
                    Använd {suggestion.article.articleNumber}
                  </button>
                )}
                <button type="button" className={styles.link} onClick={() => change(row.id, asNew)}>
                  Skapa ny artikel
                </button>
              </>
            )
          )}
        </div>
        {/* The mark Välj artikel already says it. */}
        {problem?.field === "article" && status.kind !== "choose" && (
          <p className={styles.problem} data-problem>
            {problem.text}
          </p>
        )}
        {row.kind === "undecided" && suggestion && (
          <p className={styles.note}>
            Förslag: {suggestion.article.articleNumber} {suggestion.article.name} ({SUGGESTION_TEXT[suggestion.via]})
          </p>
        )}
        {rowNotes(row).map((note) => (
          <p key={note.text} className={styles.note} data-warn={(note.warn && row.include) || undefined}>
            {note.text}
          </p>
        ))}
      </div>
    );
  }

  function renderCell(row: DraftRow, column: string) {
    const { printed } = row;
    const label = [printed.articleNumber, printed.name].filter(Boolean).join(" ");
    const faded = !row.include || undefined;
    if (printed.self && column !== "printed") {
      return column === "article" ? <p className={styles.note}>Det här är artikeln själv.</p> : null;
    }
    switch (column) {
      case "select":
        return <Checkbox checked={row.include} onChange={(e) => patch(row.id, { include: e.target.checked })} aria-label={`Lägg till ${label}`} />;
      case "position":
        return <Input value={row.position} maxLength={20} aria-label={`Pos. för ${label}`} onChange={(e) => patch(row.id, { position: e.target.value })} />;
      case "printed": {
        const more = [printed.material, printed.lengthMm !== null ? `${formatQuantity(printed.lengthMm)} mm` : null].filter(Boolean).join(" · ");
        return (
          <span className={styles.printed} data-faded={faded}>
            {printed.articleNumber && <strong>{printed.articleNumber}</strong>}
            {printed.name && <span>{printed.name}</span>}
            {more && <span className={styles.more}>{more}</span>}
          </span>
        );
      }
      case "article":
        return renderArticle(row);
      case "quantity": {
        const problem = rowProblem(row);
        return (
          <>
            <Input
              type="number"
              min="0"
              step="any"
              value={row.quantity}
              aria-label={`Antal av ${label}`}
              onChange={(e) => patch(row.id, { quantity: e.target.value, quantityTouched: true })}
            />
            {problem?.field === "quantity" && (
              <p className={styles.problem} data-problem>
                {problem.text}
              </p>
            )}
          </>
        );
      }
      case "unit":
        if (row.kind === "new") {
          return (
            <Select value={row.newUnitId} aria-label={`Enhet för ${label}`} onChange={(e) => patch(row.id, { newUnitId: e.target.value })}>
              <option value="">st</option>
              {units
                .filter((unit) => unit.code !== "st")
                .map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.code}
                  </option>
                ))}
            </Select>
          );
        }
        if (!row.article) return null;
        return (
          <Select
            value={row.unitId}
            disabled={row.article.units.length === 1}
            aria-label={`Enhet för ${label}`}
            onChange={(e) => {
              const from = row.article!.units.find((unit) => unit.unitId === row.unitId)!;
              const to = row.article!.units.find((unit) => unit.unitId === e.target.value)!;
              patch(row.id, { unitId: to.unitId, quantity: convertQuantityInput(row.quantity, from.factor, to.factor) });
            }}
          >
            {row.article.units.map((unit) => (
              <option key={unit.unitId} value={unit.unitId}>
                {unit.code}
              </option>
            ))}
          </Select>
        );
      default:
        return null;
    }
  }

  return (
    <>
      <div className={styles.source}>
        {files.length > 1 ? (
          <Field label="Ritning" htmlFor="drawingBomFile">
            <Select id="drawingBomFile" value={file.id} disabled={busy !== null} onChange={(e) => void chooseFile(e.target.value)}>
              {files.map((f) => (
                <option key={f.id} value={f.id}>
                  {fileLabel(f)}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <p className={styles.fileName}>{fileLabel(file)}</p>
        )}
        <div className={styles.sourceActions}>
          <a href={articleFileHref(articleId, file.id)} target="_blank" rel="noopener noreferrer">
            Öppna ritningen
          </a>
          {proposal?.aiAvailable && (
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={busy !== null}
              title="Skickar ritningen till AI-tjänsten"
              onClick={async () => {
                if (await mayReplace()) await read(file.id, "ai", units);
              }}
            >
              {busy === "ai" ? "Tolkar…" : "Tolka med AI"}
            </Button>
          )}
        </div>
      </div>
      <FormError>{error}</FormError>
      {proposal?.aiError && (
        <FormNotice role="status" className={styles.notice}>
          {proposal.aiError}.
        </FormNotice>
      )}

      {busy === "rules" || busy === "ai" ? (
        <TableSkeleton label={busy === "ai" ? "AI-tjänsten läser ritningen …" : "Läser ritningen …"} columns={6} />
      ) : rows.length === 0 ? (
        proposal &&
        proposal.outcome !== "rows" &&
        !proposal.aiError && (
          <FormNotice role="status" className={styles.notice}>
            {OUTCOME_TEXT[proposal.outcome]}{" "}
            {proposal.aiAvailable
              ? "Prova Tolka med AI, eller lägg till raderna med + Lägg till komponent."
              : "En administratör kan slå på AI-tolkning av ritningar under System → Fakturaskanning. Raderna kan också läggas till med + Lägg till komponent."}
          </FormNotice>
        )
      ) : (
        <>
          <div className={styles.read}>
            <p className={styles.summary} role="status">
              {proposal?.aiModel && <span>Tolkad av AI ({aiModelName(proposal.aiModel)}).</span>}
              <span>{readText(rows)}</span>
              {statusSummary(rows, existing).map((item) => (
                <StatusPill key={item.kind} compact status={item.tone} quiet={item.quiet} label={item.label} />
              ))}
              {rows.length > selectable.length && <span>{rows.length - selectable.length} är artikeln själv</span>}
            </p>
            <p>Jämför med ritningen, bocka ur det som inte ska med och ändra det som behövs.</p>
          </div>
          <div ref={listRef} className={styles.list}>
            <Table
              columns={COLUMNS.map((column) =>
                column.key === "select"
                  ? {
                      ...column,
                      header: (
                        <SelectAllCheckbox
                          checked={ticked > 0 && ticked === selectable.length}
                          indeterminate={ticked > 0 && ticked < selectable.length}
                          onChange={(include) => {
                            edited.current = true;
                            setSaveError(null);
                            setRows((all) => all.map((row) => (row.printed.self ? row : { ...row, include })));
                          }}
                          ariaLabel="Lägg till alla rader"
                        />
                      ),
                    }
                  : column
              )}
              rows={rows}
              renderCell={renderCell}
              rowTone={(row) =>
                rowProblem(row) ? "bad" : row.include && (existing.has(row.id) || rowNotes(row).some((note) => note.warn)) ? "late" : null
              }
            />
          </div>
        </>
      )}

      <div className={styles.bar}>
        <FormError>{saveError}</FormError>
        <FormActions>
          {rows.length > 0 && (
            <Button type="button" disabled={busy !== null || summary.rows === 0} onClick={() => void save()}>
              {saving ? "Lägger till…" : submitLabel(summary)}
            </Button>
          )}
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>
            {rows.length > 0 ? "Avbryt" : "Stäng"}
          </Button>
        </FormActions>
      </div>
    </>
  );
}

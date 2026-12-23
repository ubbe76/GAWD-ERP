"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "../../ui/Button";
import { Select } from "../../ui/Field";
import { FormActions, FormError, FormHint, FormNotice } from "../../ui/Form";
import { API_URL, ApiError, apiErrorFromBody, apiFetch } from "../../../lib/api";
import { apiErrorMessage } from "../../../lib/errorMessages";
import { saveResponse } from "../../../lib/downloadResponse";
import { IMPORT_CATALOG, importConfig, importOrderOf, importTypeLabel, isImportType } from "../../../lib/importCatalog";
import type { ImportEntityConfig } from "../../../lib/importEntities";
import {
  IMPORT_MAX_FILES,
  QUIET_FILES_FROM,
  approvalHeadline,
  changesNothing,
  correctsFile,
  mappingProblem,
  replacesFile,
  reviewCounts,
  resultHeadline,
  reviewHeadline,
  rowCountText,
  unreadColumns,
  validApprovals,
  type ChangeSummary,
  type RecordChange,
  type ReviewRow,
} from "../../../lib/importReview";
import { useUnsavedGuard } from "../../../lib/unsavedGuard";
import buttonStyles from "../../ui/Button.module.css";
import wizardStyles from "../ImportWizard.module.css";
import { ImportOptionsPanel, initialOptionValues, optionsRequestFields, type ImportOptionsState } from "../ImportOptionsPanel";
import { MappingTable } from "../MappingTable";
import { ResultSummary } from "../ResultSummary";
import {
  REGISTER_LABELS,
  buildInitialMapping,
  formatCodes,
  isPreviewResponse,
  type CommitResponse,
  type DetectResponse,
  type MappingResponse,
  type ParseResponse,
} from "../importTypes";
import { ApprovalTable } from "./ApprovalTable";
import { ReviewTable } from "./ReviewTable";
import styles from "./ImportHub.module.css";

const STEPS = ["Filer", "Kontrollera", "Resultat"] as const;
type Step = (typeof STEPS)[number];

interface Review {
  rows: ReviewRow[];
  changes: RecordChange[];
  changeSummary: ChangeSummary | null;
  willCreate: Record<string, string[]>;
}

// One file's answer from /imports/batch-preview.
interface BatchResult {
  status: "previewed" | "failed" | "blocked";
  error?: string;
  rows?: ReviewRow[];
  willCreate?: Record<string, string[]>;
  changes?: RecordChange[];
  changeSummary?: ChangeSummary;
}

type HubCommitResponse = CommitResponse & { changeSummary?: ChangeSummary; changes?: RecordChange[] };

interface HubFile {
  id: string;
  name: string;
  // The upload it came from: a workbook with several sheets and a .zip give
  // several files.
  source: string;
  parts: number;
  detected: string | null;
  // The name the file with the errors was saved under, once it is downloaded.
  errorFileName: string | null;
  // null = not recognised: a type must be chosen before anything is reviewed.
  entity: string | null;
  orderRank: number;
  parsed: ParseResponse;
  mapping: Record<string, string | null>;
  options: ImportOptionsState;
  review: Review | null;
  // Betaluppgifter: the fingerprints ticked in the review.
  approved: ReadonlySet<string>;
  error: string | null;
  // An earlier file has errors, so this one was not reviewed.
  blocked: boolean;
  outcome: "imported" | "failed" | "blocked" | null;
  result: HubCommitResponse | null;
}

// Uppdatera is ticked from the start here for the types that otherwise stop
// at what already exists (operations, structure): the review shows what it
// changes before anything is written.
function startOptions(config: ImportEntityConfig | null): ImportOptionsState {
  const optionValues = initialOptionValues(config?.extraOptions);
  if ("updateExisting" in optionValues) optionValues.updateExisting = true;
  return { defaultValues: config?.defaults ?? {}, skipExisting: false, optionValues };
}

function sortFiles(files: HubFile[]): HubFile[] {
  return [...files].sort(
    (a, b) =>
      importOrderOf(a.entity) - importOrderOf(b.entity) || a.orderRank - b.orderRank || a.name.localeCompare(b.name, "sv")
  );
}

// What an upload held that is not read, with the reason.
interface LeftOut {
  source: string;
  name: string;
  reason: string;
}

async function readFile(file: File): Promise<DetectResponse> {
  const body = new FormData();
  body.append("file", file);
  // Multipart, so fetch and not apiFetch (which sends JSON).
  const res = await fetch(`${API_URL}/api/v1/imports/detect`, { method: "POST", credentials: "include", body });
  if (!res.ok) throw apiErrorFromBody(res.status, await res.json().catch(() => ({})), "Filen kunde inte läsas");
  return res.json() as Promise<DetectResponse>;
}

function fileProblem(file: HubFile): string | null {
  const config = importConfig(file.entity);
  if (!config) return "Filen känns inte igen på sina rubriker. Välj vad den innehåller, eller ta bort den.";
  return mappingProblem(file.mapping, config.fields);
}

function requestOf(file: HubFile) {
  const config = importConfig(file.entity)!;
  return {
    mapping: file.mapping,
    rows: file.parsed.rows,
    ...optionsRequestFields(file.options, config.extraOptions),
  };
}

// The files with the added ones in, each in the place of the one it corrects.
// With the same headings the choices made for that one still hold.
function withAdded(current: HubFile[], added: HubFile[]): HubFile[] {
  const kept = current.filter((file) => !added.some((next) => replacesFile(next, file)));
  const taken = added.map((next) => {
    const before = current.find((file) => correctsFile(next, file));
    if (!before) return next;
    // A sheet of a workbook, corrected in a file of its own, still belongs to
    // the workbook when that is dropped again.
    const placed = next.parts === 1 ? { ...next, source: before.source, parts: before.parts } : next;
    if (JSON.stringify(before.parsed.headers) !== JSON.stringify(next.parsed.headers)) return placed;
    return { ...placed, entity: before.entity, orderRank: before.orderRank, mapping: before.mapping, options: before.options };
  });
  return sortFiles([...kept, ...taken]);
}

// What a review depends on: when it changes, the files are reviewed again.
function reviewKey(files: HubFile[]): string {
  return JSON.stringify(files.map((file) => [file.id, file.entity, file.mapping, file.options]));
}

const keyFieldOf = (config: ImportEntityConfig) => config.fields.find((f) => f.required) ?? config.fields[0]!;

// A whole workbook read in again mostly changes nothing: the files with
// nothing to look at are put together, so the ones that change something are
// seen at once. A file with a column that is not read stays where it is — a
// change made in that column would otherwise be missed.
const unchangedReview = (file: HubFile) =>
  !fileProblem(file) &&
  file.error === null &&
  file.review !== null &&
  changesNothing(file.review.rows, file.review.changeSummary) &&
  unreadColumns(file.parsed.headers, file.mapping).length === 0;
const unchangedResult = (file: HubFile) => file.outcome === "imported" && changesNothing([], file.result?.changeSummary ?? null);

function split(files: HubFile[], unchanged: (file: HubFile) => boolean): { loud: HubFile[]; quiet: HubFile[] } {
  const quiet = files.filter(unchanged);
  if (quiet.length < QUIET_FILES_FROM) return { loud: files, quiet: [] };
  return { loud: files.filter((file) => !quiet.includes(file)), quiet };
}

function QuietFiles({ files, heading, card }: { files: HubFile[]; heading: string; card: (file: HubFile) => ReactNode }) {
  if (files.length === 0) return null;
  return (
    <details className={`${styles.details} ${styles.quiet}`}>
      <summary>
        <strong>{`${heading} i ${files.length} filer`}</strong>: {files.map((file) => importTypeLabel(file.entity)).join(", ")}
      </summary>
      <div className={styles.quietBody}>{files.map(card)}</div>
    </details>
  );
}

export function ImportPanel({ typ }: { typ?: string }) {
  const [step, setStep] = useState<Step>("Filer");
  const [files, setFiles] = useState<HubFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [leftOut, setLeftOut] = useState<LeftOut[]>([]);
  const [reading, setReading] = useState(false);
  const [over, setOver] = useState(false);
  const [importing, setImporting] = useState<string | null>(null);
  // The review in progress and the last one done, as reviewKey.
  const [reviewing, setReviewing] = useState(false);
  const [reviewed, setReviewed] = useState<string | null>(null);
  // The last review got no answer (the network, a timeout): nothing is known
  // about the files, and it can be asked for again.
  const [reviewFailed, setReviewFailed] = useState(false);
  // Lämna sidan during an import: the file being saved finishes, the rest
  // are not started — nobody would see how they went.
  const onPage = useRef(true);
  useEffect(() => {
    onPage.current = true;
    return () => {
      onPage.current = false;
    };
  }, []);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  useUnsavedGuard(files.length > 0 && step !== "Resultat");

  const busy = reading || importing !== null;
  const waiting = files.some((file) => fileProblem(file) !== null);
  const key = reviewKey(files);
  const fresh = reviewed === key && !reviewing;

  const patch = useCallback((id: string, change: Partial<HubFile>) => {
    setFiles((current) => current.map((file) => (file.id === id ? { ...file, ...change } : file)));
  }, []);

  async function addFiles(list: File[]) {
    if (list.length === 0) return;
    setError(null);
    setNotice(null);
    setReading(true);
    const added: HubFile[] = [];
    const ignored: LeftOut[] = [];
    const problems: string[] = [];
    for (const file of list) {
      try {
        const upload = await readFile(file);
        ignored.push(...upload.ignored.map((part) => ({ source: file.name, ...part })));
        for (const data of upload.files) {
          const entity = isImportType(data.detectedEntity ?? undefined) ? data.detectedEntity : null;
          added.push({
            id: `fil-${nextId.current++}`,
            name: data.name,
            source: file.name,
            parts: upload.files.length,
            detected: data.detectedEntity ?? null,
            errorFileName: null,
            entity,
            orderRank: entity ? (data.orderRank ?? 0) : 0,
            parsed: data,
            mapping: buildInitialMapping(data.headers, data.suggestedMapping),
            options: startOptions(importConfig(entity)),
            review: null,
            approved: new Set(),
            error: null,
            blocked: false,
            outcome: null,
            result: null,
          });
        }
      } catch (err) {
        // One unreadable file does not drop the others.
        problems.push(`${file.name}: ${apiErrorMessage(err, "filen kunde inte läsas")}`);
      }
    }
    const replaced = files.filter((file) => added.some((next) => replacesFile(next, file)));
    if (files.length - replaced.length + added.length > IMPORT_MAX_FILES) {
      problems.push(`Högst ${IMPORT_MAX_FILES} filer går att läsa in på en gång. Importera de första och släpp sedan resten.`);
    } else {
      setFiles((current) => withAdded(current, added));
      const dropped = new Set(added.map((file) => file.source));
      setLeftOut((current) => [...current.filter((part) => !dropped.has(part.source)), ...ignored]);
      // A workbook dropped again is one file, not each of its sheets.
      const names = new Set(replaced.map((file) => (dropped.has(file.source) ? file.source : file.name)));
      if (names.size > 0) setNotice(`Ersatte den tidigare filen: ${[...names].join(", ")}.`);
    }
    if (problems.length > 0) setError(problems.join(" · "));
    setReading(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  // Another type: the file's headings are read as that type's columns.
  async function changeType(file: HubFile, entity: string) {
    setError(null);
    setReading(true);
    try {
      const data = await apiFetch<MappingResponse>(`/api/v1/imports/${entity}/mapping`, {
        method: "POST",
        body: JSON.stringify({ headers: file.parsed.headers }),
      });
      setFiles((current) =>
        sortFiles(
          current.map((f) =>
            f.id === file.id
              ? {
                  ...f,
                  entity,
                  orderRank: data.orderRank ?? 0,
                  mapping: buildInitialMapping(f.parsed.headers, data.suggestedMapping),
                  options: startOptions(importConfig(entity)),
                  review: null,
                  approved: new Set(),
                  error: null,
                }
              : f
          )
        )
      );
      // Changed back to what was reviewed last, the files look the same — but
      // this one has lost its review.
      setReviewed(null);
    } catch (err) {
      setError(apiErrorMessage(err, "Filens typ kunde inte ändras"));
    } finally {
      setReading(false);
    }
  }

  // One request for all files: each is reviewed against what the files
  // before it leave behind.
  const review = useCallback(async (current: HubFile[], forKey: string) => {
    setReviewing(true);
    setReviewFailed(false);
    setError(null);
    try {
      const res = await apiFetch<{ files: BatchResult[] }>("/api/v1/imports/batch-preview", {
        method: "POST",
        body: JSON.stringify({ files: current.map((file) => ({ entity: file.entity, ...requestOf(file) })) }),
      });
      const byId = new Map(current.map((file, index) => [file.id, res.files[index]]));
      setFiles((now) =>
        now.map((file) => {
          const result = byId.get(file.id);
          if (!result) return file;
          return {
            ...file,
            blocked: result.status === "blocked",
            error: result.status === "failed" ? (result.error ?? "Filen kunde inte kontrolleras") : null,
            approved: result.rows ? validApprovals(result.rows, file.approved) : file.approved,
            review: result.rows
              ? {
                  rows: result.rows,
                  changes: result.changes ?? [],
                  changeSummary: result.changeSummary ?? null,
                  willCreate: result.willCreate ?? {},
                }
              : null,
          };
        })
      );
    } catch (err) {
      setFiles((now) => now.map((file) => ({ ...file, review: null, error: null, blocked: false })));
      setReviewFailed(true);
      setError(apiErrorMessage(err, "Filerna kunde inte kontrolleras"));
    } finally {
      // Also after an error, so it is not repeated until something changes or
      // Kontrollera igen is clicked.
      setReviewed(forKey);
      setReviewing(false);
    }
  }, []);

  // Reviews by itself when the step opens and when a type, a column or a
  // choice changes. One at a time: a change during a review starts the next
  // one when it is done (the server runs every review to its end).
  useEffect(() => {
    if (step !== "Kontrollera" || files.length === 0 || waiting || busy || reviewing || reviewed === key) return;
    const timer = setTimeout(() => void review(files, key), 400);
    return () => clearTimeout(timer);
  }, [step, files, waiting, busy, reviewing, reviewed, key, review]);

  async function downloadErrors(file: HubFile) {
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/v1/imports/error-file`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          headers: file.parsed.headers,
          rows: file.parsed.rows,
          errors: (file.review?.rows ?? [])
            .filter((row) => row.errors.length > 0)
            .map((row) => ({ rowNumber: row.rowNumber, messages: row.errors })),
        }),
      });
      if (!res.ok) throw apiErrorFromBody(res.status, await res.json().catch(() => ({})), "Filen kunde inte skapas");
      const errorFileName = await saveResponse(res, "fel");
      patch(file.id, { errorFileName });
    } catch (err) {
      setError(apiErrorMessage(err, "Filen kunde inte skapas"));
    }
  }

  async function runImport() {
    setError(null);
    let failed = false;
    for (const file of files) {
      if (!onPage.current) return;
      if (failed) {
        patch(file.id, { outcome: "blocked", result: null });
        continue;
      }
      setImporting(file.name);
      try {
        const result = await apiFetch<HubCommitResponse>(`/api/v1/imports/${file.entity}/commit`, {
          method: "POST",
          body: JSON.stringify({
            ...requestOf(file),
            fileName: file.name,
            ...(file.approved.size > 0 ? { approvals: [...file.approved] } : {}),
          }),
        });
        patch(file.id, { outcome: "imported", result, error: null });
      } catch (err) {
        failed = true;
        // Errors on rows answer with the whole review: something changed
        // since it was shown.
        const body = err instanceof ApiError && isPreviewResponse(err.body) ? err.body : null;
        patch(file.id, {
          outcome: "failed",
          result: null,
          error: apiErrorMessage(err, "Importen misslyckades"),
          review: body
            ? { rows: body.rows, changes: [], changeSummary: null, willCreate: body.willCreate }
            : file.review,
        });
      }
    }
    setImporting(null);
    setStep("Resultat");
  }

  function restart() {
    setFiles([]);
    setLeftOut([]);
    setReviewed(null);
    setReviewFailed(false);
    setError(null);
    setNotice(null);
    setStep("Filer");
  }

  const hasErrors = files.some((file) => file.error !== null || file.blocked || (file.review?.rows ?? []).some((r) => r.errors.length > 0));
  const unapproved = files.reduce(
    (sum, file) => sum + (file.review?.rows ?? []).filter((row) => row.approval && !file.approved.has(row.approval.fingerprint)).length,
    0
  );
  const canImport = files.length > 0 && !waiting && !busy && fresh && !hasErrors && files.every((file) => file.review !== null);

  const shownLeftOut = leftOut.filter((part) => files.some((file) => file.source === part.source));

  const dropZone = (
    <div
      className={styles.dropZone}
      data-over={over}
      onDragOver={(e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setOver(false);
        if (!busy) void addFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <div className={styles.dropText}>
        <strong>Dra och släpp filerna här</strong>, eller välj dem. Excel (.xlsx), CSV eller en zip-fil med flera filer, alla
        sorter på en gång. I en arbetsbok läses varje blad som en egen fil. Högst 10 000 rader per blad eller fil.
      </div>
      <Button
        type="button"
        variant={files.length === 0 ? "primary" : "secondary"}
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {reading ? "Läser…" : files.length === 0 ? "Välj filer" : "Lägg till filer"}
      </Button>
      <input
        ref={inputRef}
        className={styles.hiddenInput}
        type="file"
        multiple
        accept=".csv,.txt,.xlsx,.zip"
        aria-label="Välj filer"
        onChange={(e) => void addFiles(Array.from(e.target.files ?? []))}
      />
    </div>
  );

  const typeSelect = (file: HubFile) => (
    <Select
      aria-label={`Vad ${file.name} innehåller`}
      value={file.entity ?? ""}
      disabled={busy}
      onChange={(e) => void changeType(file, e.target.value)}
    >
      {file.entity === null && <option value="">Välj typ …</option>}
      {IMPORT_CATALOG.map((group) => (
        <optgroup key={group.title} label={group.title}>
          {group.types.map((type) => (
            <option key={type.entity} value={type.entity}>
              {type.label}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );

  const reviewCard = (file: HubFile) => {
    const config = importConfig(file.entity);
    const problem = fileProblem(file);
    const unread = unreadColumns(file.parsed.headers, file.mapping);
    const rows = file.review?.rows ?? [];
    const counts = reviewCounts(rows, file.review?.changeSummary ?? null);
    const bad = file.error !== null || counts.error > 0;
    // The ticks come once the errors are gone: until then nothing in
    // the file can be saved.
    const approvable = counts.error === 0 && rows.some((row) => row.approval);
    const willCreate = Object.entries(file.review?.willCreate ?? {}).filter(([, codes]) => codes.length > 0);
    const mappingTable = config && (
      <MappingTable
        entity={config.entity}
        compact
        parsed={file.parsed}
        fields={config.fields}
        mapping={file.mapping}
        onChange={(header, field) => patch(file.id, { mapping: { ...file.mapping, [header]: field } })}
      />
    );
    return (
      <div
        key={file.id}
        className={styles.card}
        data-tone={problem ? "ask" : bad ? "bad" : file.review && fresh ? "ok" : undefined}
        aria-busy={reviewing}
      >
        <div className={styles.cardHead}>
          <span className={styles.fileName}>{file.name}</span>
          <span className={styles.meta}>{rowCountText(file.parsed.meta.rowCount)}</span>
          <span className={styles.headActions}>
            {typeSelect(file)}
            <Button
              type="button"
              size="small"
              variant="ghost"
              disabled={busy}
              onClick={() => setFiles((current) => current.filter((f) => f.id !== file.id))}
            >
              Ta bort
            </Button>
          </span>
        </div>

        {problem ? (
          <>
            <FormNotice>{problem}</FormNotice>
            {mappingTable}
          </>
        ) : (
          config && (
            <>
              {!file.review && !file.error && !file.blocked && (
                <FormHint>{reviewFailed && fresh ? "Inte kontrollerad." : "Kontrollerar …"}</FormHint>
              )}
              {file.blocked && <FormHint>Kontrolleras när felen i filen ovanför är rättade.</FormHint>}
              <FormError>{file.error}</FormError>
              {file.review && (
                <>
                  <p className={styles.headline}>
                    {approvable
                      ? approvalHeadline(rows, file.approved, file.review.changeSummary)
                      : reviewHeadline(counts, file.review.changeSummary)}
                  </p>
                  {counts.error > 0 && (
                    <FormActions>
                      <Button type="button" variant="secondary" onClick={() => void downloadErrors(file)}>
                        Ladda ned filen med felen
                      </Button>
                      <FormHint>Rätta raderna och släpp filen här igen. Den ersätter den gamla.</FormHint>
                    </FormActions>
                  )}
                  {willCreate.length > 0 && (
                    <FormHint>
                      Skapas samtidigt:{" "}
                      {willCreate.map(([k, codes]) => `${REGISTER_LABELS[k] ?? k} (${codes.length}): ${formatCodes(codes)}`).join(" · ")}
                    </FormHint>
                  )}
                  {approvable && (
                    <ApprovalTable
                      id={file.id}
                      rows={rows}
                      approved={file.approved}
                      disabled={busy || !fresh}
                      onChange={(approved) => patch(file.id, { approved })}
                    />
                  )}
                  <ReviewTable
                    rows={approvable ? rows.filter((row) => !row.approval) : rows}
                    changes={approvable ? [] : file.review.changes}
                    summary={approvable ? null : file.review.changeSummary}
                    keyField={keyFieldOf(config)}
                  />
                </>
              )}
              {unread.length > 0 && <FormHint>Läses inte: {unread.join(", ")}.</FormHint>}
              <details className={styles.details} inert={importing !== null}>
                <summary>Ändra kolumner</summary>
                {mappingTable}
              </details>
              <details className={styles.details} inert={importing !== null}>
                <summary>Val för filen</summary>
                <div className={styles.detailsBody}>
                  {config.notice && <FormNotice>{config.notice}</FormNotice>}
                  <ImportOptionsPanel
                    idPrefix={`${file.id}-`}
                    state={file.options}
                    onChange={(options) => patch(file.id, { options })}
                    skipExistingHint={config.skipExistingHint}
                    extraOptions={config.extraOptions}
                  />
                </div>
              </details>
            </>
          )
        )}
      </div>
    );
  };

  const resultCard = (file: HubFile) => {
    const config = importConfig(file.entity)!;
    const summary = file.result?.changeSummary ?? null;
    const rows = file.review?.rows ?? [];
    return (
      <div key={file.id} className={styles.card} data-tone={file.outcome === "imported" ? "ok" : file.outcome === "failed" ? "bad" : "ask"}>
        <div className={styles.cardHead}>
          <span className={styles.fileName}>{file.name}</span>
          <span className={styles.meta}>
            {importTypeLabel(file.entity)} ·{" "}
            {file.outcome === "imported" ? "importerad" : file.outcome === "failed" ? "inte importerad" : "inte importerad, väntar på filen ovanför"}
          </span>
        </div>
        {file.outcome === "imported" && file.result && (
          <ResultSummary
            compact
            entity={config.entity}
            title={file.name}
            fields={config.fields}
            mapping={file.mapping}
            result={file.result}
            headline={summary ? resultHeadline(summary, file.result.skipped) : undefined}
            onError={setError}
          />
        )}
        {file.outcome === "failed" && (
          <>
            <FormError>{file.error}</FormError>
            {rows.some((row) => row.errors.length > 0) && (
              <ReviewTable rows={rows.filter((row) => row.errors.length > 0)} changes={[]} summary={null} keyField={keyFieldOf(config)} />
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <section aria-label="Importera" className={styles.body}>
      <ol className={wizardStyles.steps} style={{ margin: 0 }}>
        {STEPS.map((s, i) => (
          <li key={s} data-active={s === step} data-done={STEPS.indexOf(step) > i} aria-current={s === step ? "step" : undefined}>
            {s}
          </li>
        ))}
      </ol>

      <FormError>{error}</FormError>
      {notice && step !== "Resultat" && (
        <div role="status">
          <FormHint style={{ margin: 0 }}>{notice}</FormHint>
        </div>
      )}

      {/* Named as long as something of the upload is still there. */}
      {step !== "Resultat" && shownLeftOut.length > 0 && (
        <FormNotice>
          <strong>Läses inte:</strong>
          <ul className={styles.leftOut}>
            {shownLeftOut.map((part) => (
              <li key={`${part.source}/${part.name}`}>
                {part.name}. {part.reason}.
              </li>
            ))}
          </ul>
        </FormNotice>
      )}

      {step === "Filer" && (
        <>
          {dropZone}
          <FormHint>
            {isImportType(typ) ? (
              <>
                Saknar du en fil för {importTypeLabel(typ).toLowerCase()}?{" "}
                <Link href={`/system/import/mallar?typ=${typ}`}>Ladda ned mallen eller exportera det som finns</Link>.
              </>
            ) : (
              <>
                Mallar och färdiga filer med det som redan finns ligger under{" "}
                <Link href="/system/import/mallar">Mallar och export</Link>.
              </>
            )}{" "}
            Inget sparas förrän du har sett vad som ändras.
          </FormHint>
          {files.map((file) => (
            <div key={file.id} className={styles.card} data-tone={file.entity ? "ok" : "ask"}>
              <div className={styles.cardHead}>
                <span className={styles.fileName}>{file.name}</span>
                <span className={styles.meta}>
                  {file.entity ? importTypeLabel(file.entity) : "Känns inte igen — välj typ i nästa steg"} ·{" "}
                  {rowCountText(file.parsed.meta.rowCount)}
                </span>
                <span className={styles.headActions}>
                  <Button
                    type="button"
                    size="small"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => setFiles((current) => current.filter((f) => f.id !== file.id))}
                  >
                    Ta bort
                  </Button>
                </span>
              </div>
            </div>
          ))}
          {files.length > 0 && (
            <FormActions>
              <Button
                type="button"
                disabled={busy}
                onClick={() => {
                  // Checked anew each time: the register may have changed.
                  setReviewed(null);
                  setStep("Kontrollera");
                }}
              >
                Kontrollera
              </Button>
            </FormActions>
          )}
        </>
      )}

      {step === "Kontrollera" && (
        <>
          {split(files, unchangedReview).loud.map(reviewCard)}
          <QuietFiles files={split(files, unchangedReview).quiet} heading="Inget ändras" card={reviewCard} />

          {dropZone}

          <div className={styles.footer}>
            <Button type="button" disabled={!canImport} onClick={() => void runImport()}>
              {importing ? `Importerar ${importing} …` : files.length > 1 ? `Importera ${files.length} filer` : "Importera"}
            </Button>
            {reviewFailed && fresh && files.length > 0 && (
              <Button type="button" variant="secondary" onClick={() => setReviewed(null)}>
                Kontrollera igen
              </Button>
            )}
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setStep("Filer")}>
              Tillbaka
            </Button>
            <span className={styles.meta} role="status">
              {files.length === 0
                ? "Inga filer kvar."
                : waiting
                  ? "En fil väntar på ditt val."
                  : !fresh
                    ? "Kontrollerar filerna …"
                    : reviewFailed
                      ? "Filerna är inte kontrollerade. Inget är sparat."
                      : hasErrors
                        ? "Rätta felen eller ta bort filen, så går det att importera."
                        : unapproved > 0
                          ? `${unapproved === 1 ? "1 leverantörs betaluppgifter är inte godkända" : `${unapproved.toLocaleString("sv-SE")} leverantörers betaluppgifter är inte godkända`} och sparas inte.`
                          : "Inget är sparat än."}
            </span>
          </div>
        </>
      )}

      {step === "Resultat" && (
        <>
          <p className={wizardStyles.resultHeadline}>
            {files.every((file) => file.outcome === "imported")
              ? "Importen är klar."
              : "Importen stannade. Filerna före felet är importerade, resten är inte det."}
          </p>
          {split(files, unchangedResult).loud.map(resultCard)}
          <QuietFiles files={split(files, unchangedResult).quiet} heading="Inget ändrades" card={resultCard} />
          <FormActions>
            <Button type="button" onClick={restart}>
              Importera fler filer
            </Button>
            <Link href="/system/import/logg" className={`${buttonStyles.button} ${buttonStyles.secondary}`}>
              Visa loggen
            </Link>
          </FormActions>
        </>
      )}
    </section>
  );
}

"use client";

import { formatFileSize } from "../../lib/articleFiles";
import { documentFileContext, type DocumentFile } from "../../lib/documentFiles";
import { ArticleFileLink } from "../articles/ArticleFileLink";
import { Button } from "../ui/Button";
import { Checkbox } from "../ui/Field";
import styles from "./DocumentFileList.module.css";

// Filer på dokument: tick the files that follow this ONE printout or mail.
// The same list in the print dialog and the send dialog. A file's name opens
// it — openHref where the reader may not open the article card's files (the
// TO's own route for the workshop).
export function DocumentFileList({
  files,
  selected,
  onChange,
  mode,
  openHref,
}: {
  files: DocumentFile[];
  selected: ReadonlySet<string>;
  onChange: (selected: Set<string>) => void;
  mode: "print" | "mail";
  openHref?: (file: DocumentFile) => string;
}) {
  const possible = (file: DocumentFile) => mode === "mail" || file.printable;
  const free = files.filter((file) => possible(file) && !file.locked);
  const ticked = (file: DocumentFile) => possible(file) && (file.locked || selected.has(file.fileId));

  function toggle(file: DocumentFile, on: boolean) {
    const next = new Set(selected);
    if (on) next.add(file.fileId);
    else next.delete(file.fileId);
    onChange(next);
  }

  return (
    <div>
      <div className={styles.head}>
        <span className={styles.headText} aria-live="polite">
          {files.filter(ticked).length} av {files.length} {files.length === 1 ? "fil" : "filer"} följer med
        </span>
        {free.length > 1 && (
          <>
            <Button type="button" variant="ghost" size="small" onClick={() => onChange(new Set([...selected, ...free.map((f) => f.fileId)]))}>
              Välj alla
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="small"
              onClick={() => onChange(new Set([...selected].filter((id) => !free.some((f) => f.fileId === id))))}
            >
              Välj inga
            </Button>
          </>
        )}
      </div>
      <ul className={styles.list} aria-label="Filer">
        {files.map((file) => {
          const inputId = `document-file-${mode}-${file.fileId}`;
          return (
            <li key={file.fileId} className={styles.item}>
              <Checkbox
                id={inputId}
                aria-label={`${file.filename}, ${documentFileContext(file)}`}
                checked={ticked(file)}
                disabled={file.locked || !possible(file)}
                onChange={(e) => toggle(file, e.target.checked)}
              />
              <span className={styles.texts}>
                <FileName file={file} openHref={openHref} />
                <label htmlFor={inputId} className={styles.context}>
                  {documentFileContext(file)} · {formatFileSize(file.sizeBytes)}
                  {file.locked && " · Legorad, följer alltid med"}
                  {!possible(file) && " · En DXF kan inte skrivas ut, bara mejlas"}
                </label>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FileName({ file, openHref }: { file: DocumentFile; openHref?: (file: DocumentFile) => string }) {
  if (openHref) {
    return (
      <a href={openHref(file)} target="_blank" rel="noopener noreferrer" className={styles.name}>
        {file.filename}
      </a>
    );
  }
  // A lego operation's own file has no article file to open here.
  if (file.articleId === null) return <span className={styles.name}>{file.filename}</span>;
  return (
    <ArticleFileLink
      articleId={file.articleId}
      file={{ id: file.fileId, filename: file.filename, contentType: file.contentType }}
      className={styles.name}
    />
  );
}

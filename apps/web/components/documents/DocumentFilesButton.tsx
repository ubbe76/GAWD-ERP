"use client";

import { useState } from "react";
import {
  chosenKeys,
  DOCUMENT_FILE_QUERY_MAX,
  filesFollowText,
  pdfHrefWithFiles,
  preselectedIds,
  printableFiles,
  type DocumentFile,
} from "../../lib/documentFiles";
import { Button } from "../ui/Button";
import buttonStyles from "../ui/Button.module.css";
import { FormActions, FormError, FormHint } from "../ui/Form";
import { Modal } from "../ui/Modal";
import { DocumentFileList } from "./DocumentFileList";
import { PrintButton } from "./PrintButton";
import { useDocumentFiles } from "./useDocumentFiles";

// "3 filer följer med utskriften · Ändra" beside a document's Skriv ut: Skriv ut takes
// the files the article cards have chosen; here one printout gets another
// choice, which is saved nowhere. Shown only when there is a file to choose.
export function DocumentFilesButton({
  filesHref,
  pdfHref,
  title,
  version,
  size,
  openHref,
}: {
  // GET …/document-files.
  filesHref: string;
  pdfHref: string;
  // The dialog's title, e.g. "Filer till TO-1024".
  title: string;
  // Read again when it changes (the order's rows).
  version?: string;
  size?: "default" | "small";
  openHref?: (file: DocumentFile) => string;
}) {
  const [open, setOpen] = useState(false);
  const { files } = useDocumentFiles(filesHref, version);
  if (!files || printableFiles(files).length === 0) return null;
  return (
    <>
      <Button type="button" variant="ghost" size={size} onClick={() => setOpen(true)}>
        {filesFollowText(preselectedIds(printableFiles(files)).size)} · Ändra
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        <FilesDialog filesHref={filesHref} pdfHref={pdfHref} openHref={openHref} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}

// Reads the list itself when it opens: the ticks on the article card may
// have changed since the order's card was shown.
function FilesDialog({ filesHref, ...rest }: { filesHref: string; pdfHref: string; openHref?: (file: DocumentFile) => string; onClose: () => void }) {
  const { status, files } = useDocumentFiles(filesHref);
  if (status === "error") return <FormError>Kunde inte hämta filerna.</FormError>;
  if (!files) return <p>Hämtar filerna…</p>;
  return <FileChoice files={files} {...rest} />;
}

function FileChoice({
  files,
  pdfHref,
  openHref,
  onClose,
}: {
  files: DocumentFile[];
  pdfHref: string;
  openHref?: (file: DocumentFile) => string;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => preselectedIds(files));
  const href = pdfHrefWithFiles(pdfHref, files, selected);
  const tooMany = href !== pdfHref && chosenKeys(printableFiles(files), selected).length > DOCUMENT_FILE_QUERY_MAX;
  return (
    <>
      <DocumentFileList files={files} selected={selected} onChange={setSelected} mode="print" openHref={openHref} />
      <FormHint style={{ margin: "10px 0 16px" }}>
        Gäller bara den här utskriften. Vad som följer med av sig självt väljer du på artikelkortet, under Filer.
      </FormHint>
      {tooMany && <FormError>Välj högst {DOCUMENT_FILE_QUERY_MAX} filer till en utskrift.</FormError>}
      <FormActions>
        {!tooMany && (
          <>
            <PrintButton href={href} variant="primary" size="default" />
            <a href={href} download className={`${buttonStyles.button} ${buttonStyles.secondary}`}>
              Ladda ner PDF
            </a>
          </>
        )}
        <Button type="button" variant="ghost" onClick={onClose}>
          Stäng
        </Button>
      </FormActions>
    </>
  );
}

"use client";

import { confirmDelete, confirmDialog } from "../../lib/confirm";
import { useEffect, useRef, useState } from "react";
import { Table } from "../ui/Table";
import { Button } from "../ui/Button";
import { apiFetch } from "../../lib/api";
import { Checkbox } from "../ui/Field";
import { useCan } from "../PermissionsProvider";
import { articleImagesPath, canBecomeImage, type ArticleImage } from "../../lib/articleImages";
import { ARTICLE_FILE_ACCEPT, formatFileSize, isDxfFile, uploadArticleFile } from "../../lib/articleFiles";
import {
  FILE_DOCUMENT_AREAS,
  FILE_DOCUMENT_AREA_FIELDS,
  FILE_DOCUMENT_AREA_LABELS,
  type FileDocumentArea,
} from "../../lib/documentFiles";
import { ArticleFileLink } from "./ArticleFileLink";
import { ProductImages } from "./ProductImages";
import type { ArticleFile } from "../../lib/types";
import { FormError } from "../ui/Form";
import { RowMenu } from "../ui/RowMenu";
import { SectionHeading } from "../ui/SectionHeading";
import { formatStockholmDate } from "../../lib/date";
import { apiErrorMessage } from "../../lib/errorMessages";

// What each checkbox means: its tooltip and its name for a screen reader.
const AREA_HINTS: Record<FileDocumentArea, string> = {
  manufacturing: "Skrivs ut med tillverkningsordern",
  purchase: "Följer med förfrågan och inköpsorder, på utskriften och i mejlet",
  sales: "Följer med offert och orderbekräftelse, på utskriften och i mejlet",
};

// Ritningar och andra filer kopplade till artikeln (PDF/JPEG/PNG, and DXF
// for a plåtdetalj). The three checkboxes say which documents each file
// follows, on the printout and in the mail (Filer på dokument); a drawing
// revision's file has its drawing number's choice, so the next revision
// inherits it. The product pictures (Produktbilder) are a list of their own
// above: they are for customers and never follow a document.
export function FilerTab({ articleId }: { articleId: string }) {
  const canEdit = useCan()(["artiklar"]);
  const [files, setFiles] = useState<ArticleFile[]>([]);
  const [images, setImages] = useState<ArticleImage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function load() {
    try {
      setFiles(await apiFetch<ArticleFile[]>(`/api/v1/articles/${articleId}/files`));
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte hämta filerna"));
    }
  }

  async function loadImages() {
    try {
      setImages(await apiFetch<ArticleImage[]>(articleImagesPath(articleId)));
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte hämta produktbilderna"));
    }
  }

  useEffect(() => {
    void load();
    void loadImages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [articleId]);

  async function upload(file: File) {
    setError(null);
    setPending(true);
    setUploading(true);
    try {
      await uploadArticleFile(articleId, file);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "Uppladdningen misslyckades"));
    } finally {
      setPending(false);
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function setFollows(file: ArticleFile, area: FileDocumentArea, follows: boolean) {
    const field = FILE_DOCUMENT_AREA_FIELDS[area];
    setError(null);
    setPending(true);
    try {
      await apiFetch(`/api/v1/articles/${articleId}/files/${file.id}`, {
        method: "PATCH",
        body: JSON.stringify({ [field]: follows }),
      });
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte spara valet"));
    } finally {
      setPending(false);
    }
  }

  async function makeProductImage(file: ArticleFile) {
    const question =
      `Flytta ${file.filename} till Produktbilder? Filen försvinner då från listan här. Den följer inte längre med på ` +
      "utskrifter och i mejl, och är inte längre vald på någon operation.";
    if (!(await confirmDialog(question, { confirmLabel: "Flytta" }))) return;
    setError(null);
    setPending(true);
    try {
      setImages(
        await apiFetch<ArticleImage[]>(`${articleImagesPath(articleId)}/from-file`, {
          method: "POST",
          body: JSON.stringify({ fileId: file.id }),
        })
      );
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte flytta bilden"));
    } finally {
      setPending(false);
    }
  }

  async function remove(file: ArticleFile) {
    if (!(await confirmDelete(`Ta bort ${file.filename}?`))) return;
    setError(null);
    setPending(true);
    try {
      await apiFetch(`/api/v1/articles/${articleId}/files/${file.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte ta bort filen"));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <ProductImages articleId={articleId} images={images} canEdit={canEdit} onChange={setImages} onReload={loadImages} />

      <SectionHeading spaced>Ritningar och andra filer</SectionHeading>
      <p style={{ marginTop: 0 }}>
        Ritningar och andra filer kopplade till artikeln: PDF, JPEG, PNG och DXF, max 20 MB per fil. Kryssa i vilka
        dokument varje fil ska följa med: <strong>Tillverkning</strong> är tillverkningsordern, <strong>Inköp</strong>{" "}
        förfrågan och inköpsordern, <strong>Försäljning</strong> offerten och orderbekräftelsen. Valet gäller både
        utskriften och mejlet och kan ändras för en enskild utskrift på ordern.
      </p>
      <p>
        En ritnings val hör till ritningsnumret, så nästa revision får samma. Bara den gällande revisionens fil följer
        med. En DXF kan inte skrivas ut, men följer med i mejl.
      </p>

      <div style={{ display: "flex", gap: 12, alignItems: "center", margin: "16px 0" }}>
        <input
          ref={inputRef}
          type="file"
          accept={ARTICLE_FILE_ACCEPT}
          aria-label="Välj fil att ladda upp"
          disabled={pending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
          }}
        />
        {uploading && <span>Laddar upp…</span>}
      </div>

      <FormError>{error}</FormError>

      {files.length > 0 ? (
        <Table<ArticleFile>
          columns={[
            { key: "filename", label: "Filnamn", width: "1fr" },
            { key: "drawing", label: "Ritning", width: "minmax(172px, 220px)" },
            ...FILE_DOCUMENT_AREAS.map((area) => ({ key: area, label: FILE_DOCUMENT_AREA_LABELS[area], width: "92px" })),
            { key: "contentType", label: "Typ", width: "70px" },
            { key: "sizeBytes", label: "Storlek", width: "90px", align: "right" },
            { key: "createdAt", label: "Uppladdad", width: "110px" },
            { key: "id", label: "", width: "136px", align: "right" },
          ]}
          rows={files}
          renderCell={(file, key) => {
            switch (key) {
              case "manufacturing":
              case "purchase":
              case "sales":
                // An older revision's file never follows a document, and a DXF
                // can't be printed with the tillverkningsorder.
                if (file.revisionActive === false || (key === "manufacturing" && isDxfFile(file))) {
                  return <span style={{ color: "var(--color-text-muted)" }}>–</span>;
                }
                return (
                  <Checkbox
                    aria-label={`${file.filename}: ${AREA_HINTS[key]}`}
                    title={AREA_HINTS[key]}
                    checked={file[FILE_DOCUMENT_AREA_FIELDS[key]]}
                    disabled={pending || !canEdit}
                    onChange={(e) => void setFollows(file, key, e.target.checked)}
                  />
                );
              case "filename":
                // A DXF opens Nav's drawing of it (no browser shows one).
                return <ArticleFileLink articleId={articleId} file={file} style={{ fontWeight: 600, color: "inherit" }} />;
              case "drawing":
                // A drawing revision's file: which one, and whether it is the
                // one in force (an older revision's never rides along).
                return file.drawingNumber ? (
                  <span>
                    {file.drawingNumber} rev {file.revision}
                    <span style={{ color: "var(--color-text-secondary)" }}>
                      {file.revisionActive ? " · gällande" : " · äldre"}
                    </span>
                  </span>
                ) : (
                  <span style={{ color: "var(--color-text-muted)" }}>–</span>
                );
              case "contentType":
                return file.contentType.replace("application/", "").replace("image/", "").toUpperCase();
              case "sizeBytes":
                return formatFileSize(file.sizeBytes);
              case "createdAt":
                return formatStockholmDate(file.createdAt);
              case "id":
                return (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Button type="button" size="small" variant="danger" disabled={pending} onClick={() => remove(file)}>
                      Ta bort
                    </Button>
                    {canEdit && canBecomeImage(file) && (
                      <RowMenu
                        label={`Fler åtgärder för ${file.filename}`}
                        items={[{ label: "Flytta till Produktbilder", disabled: pending, onSelect: () => void makeProductImage(file) }]}
                      />
                    )}
                  </span>
                );
              default:
                return null;
            }
          }}
        />
      ) : (
        <p>Inga filer uppladdade än.</p>
      )}
    </div>
  );
}

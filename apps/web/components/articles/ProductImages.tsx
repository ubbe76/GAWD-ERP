"use client";

import { useRef, useState } from "react";
import { apiFetch } from "../../lib/api";
import {
  ARTICLE_IMAGE_ACCEPT,
  ARTICLE_IMAGES_MAX,
  articleImageHref,
  articleImagesPath,
  moveImage,
  uploadArticleImage,
  type ArticleImage,
} from "../../lib/articleImages";
import { confirmDelete } from "../../lib/confirm";
import { apiErrorMessage } from "../../lib/errorMessages";
import { Button } from "../ui/Button";
import { FormError } from "../ui/Form";
import { RowMenu } from "../ui/RowMenu";
import { SectionHeading } from "../ui/SectionHeading";
import styles from "./ProductImages.module.css";

// Produktbilder — the pictures customers see, apart from the drawings and the
// other files. Every write answers with the whole list, so the order on the
// screen is always the one that is saved. `images` is null until it is read.
export function ProductImages({
  articleId,
  images,
  canEdit,
  onChange,
  onReload,
}: {
  articleId: string;
  images: ArticleImage[] | null;
  canEdit: boolean;
  onChange: (images: ArticleImage[]) => void;
  onReload: () => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"saving" | "uploading" | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // One unusable picture doesn't stop the others.
  async function upload(list: FileList) {
    const files = Array.from(list);
    const errors: string[] = [];
    setError(null);
    setBusy("uploading");
    for (const file of files) {
      try {
        onChange(await uploadArticleImage(articleId, file));
      } catch (err) {
        const text = apiErrorMessage(err, "Uppladdningen misslyckades");
        errors.push(files.length > 1 ? `${file.name}: ${text}` : text);
      }
    }
    if (errors.length > 0) setError(errors.join(" "));
    setBusy(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function save(request: () => Promise<ArticleImage[]>, fallback: string) {
    setError(null);
    setBusy("saving");
    try {
      onChange(await request());
    } catch (err) {
      // Someone else may have changed the pictures: show what there is now.
      await onReload();
      setError(apiErrorMessage(err, fallback));
    } finally {
      setBusy(null);
    }
  }

  const move = (id: string, to: number) =>
    save(
      () =>
        apiFetch<ArticleImage[]>(`${articleImagesPath(articleId)}/order`, {
          method: "PUT",
          body: JSON.stringify({ imageIds: moveImage((images ?? []).map((image) => image.id), id, to) }),
        }),
      "Kunde inte ändra ordningen"
    );

  async function remove(image: ArticleImage) {
    if (!(await confirmDelete(`Ta bort produktbilden ${image.filename}?`))) return;
    await save(
      () => apiFetch<ArticleImage[]>(`${articleImagesPath(articleId)}/${image.id}`, { method: "DELETE" }),
      "Kunde inte ta bort bilden"
    );
  }

  return (
    <section aria-labelledby="produktbilder">
      <SectionHeading headingId="produktbilder">Produktbilder</SectionHeading>
      <p style={{ marginTop: 0 }}>
        Bilderna som kunderna ser, till exempel i en webbutik. Den första är <strong>huvudbilden</strong>. De följer aldrig
        med på utskrifter eller i mejl. JPEG eller PNG, högst 20 MB per bild och {ARTICLE_IMAGES_MAX} bilder per artikel.
      </p>

      {canEdit && (
        <div className={styles.upload}>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ARTICLE_IMAGE_ACCEPT}
            aria-label="Välj produktbilder att ladda upp"
            disabled={busy !== null}
            onChange={(e) => {
              if (e.target.files?.length) void upload(e.target.files);
            }}
          />
          {busy === "uploading" && <span>Laddar upp…</span>}
        </div>
      )}

      <FormError>{error}</FormError>

      {images?.length === 0 && <p>Inga produktbilder än.</p>}
      {images && images.length > 0 && (
        <ol className={styles.grid}>
          {images.map((image, index) => (
            <li key={image.id} className={styles.item}>
              <a
                className={styles.picture}
                href={articleImageHref(articleId, image.id)}
                target="_blank"
                rel="noopener noreferrer"
                title={`Öppna ${image.filename}`}
              >
                <img src={articleImageHref(articleId, image.id)} alt={`Produktbild ${index + 1}: ${image.filename}`} loading="lazy" />
              </a>
              <div className={styles.caption}>
                <span className={index === 0 ? styles.main : styles.place}>{index === 0 ? "Huvudbild" : `Bild ${index + 1}`}</span>
                <span className={styles.name} title={image.filename}>
                  {image.filename}
                </span>
              </div>
              {canEdit && (
                <div className={styles.actions}>
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    disabled={busy !== null || index === 0}
                    aria-label={`Flytta ${image.filename} ett steg framåt`}
                    title="Flytta ett steg framåt"
                    onClick={() => void move(image.id, index - 1)}
                  >
                    ←
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    disabled={busy !== null || index === images.length - 1}
                    aria-label={`Flytta ${image.filename} ett steg bakåt`}
                    title="Flytta ett steg bakåt"
                    onClick={() => void move(image.id, index + 1)}
                  >
                    →
                  </Button>
                  <RowMenu
                    label={`Fler åtgärder för ${image.filename}`}
                    items={[
                      index > 0 && { label: "Gör till huvudbild", disabled: busy !== null, onSelect: () => void move(image.id, 0) },
                      { label: "Ta bort", danger: true, disabled: busy !== null, onSelect: () => void remove(image) },
                    ]}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

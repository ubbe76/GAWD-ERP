import type { DocumentFile, FileDocumentArea } from "@navet/shared";
import { isPrintableFile, type DrawingFileMeta } from "../repository/drawing-files.js";

// Filer på dokument (2026-12-24): which of the files that CAN follow an
// order's document do follow it. Pure — the order modules gather the
// candidates (drawing-files.ts), this decides, and only the chosen files'
// bytes are read. One implementation for the TO, the inquiry, the purchase
// order, the quote and the order confirmation, on paper and by e-mail.

const PRESELECTED: Record<FileDocumentArea, (file: DrawingFileMeta) => boolean> = {
  manufacturing: (file) => file.withManufacturing,
  purchase: (file) => file.withPurchase,
  sales: (file) => file.withSales,
};

export function toDocumentFile(
  file: DrawingFileMeta,
  article: { id: string; articleNumber: string },
  area: FileDocumentArea,
  locked = false
): DocumentFile {
  return {
    key: file.key,
    fileId: file.id,
    articleId: article.id,
    articleNumber: article.articleNumber,
    filename: file.filename,
    contentType: file.contentType,
    sizeBytes: file.sizeBytes,
    drawingNumber: file.drawingNumber,
    revision: file.revision,
    preselected: locked || PRESELECTED[area](file),
    printable: isPrintableFile(file),
    locked,
  };
}

// "preselected" — the article cards' choice (a printout nobody changed).
// "all" — every file: Skicka om of a mail logged before 0260, when Bifoga
// ritningar took them all. keys — exactly these; a key that matches no file
// is refused, or left out for Skicka om (the file has been removed since).
export type DocumentFileSelection = "preselected" | "all" | { keys: readonly string[]; missing: "refuse" | "skip" };

export class DocumentFileMissingError extends Error {
  constructor(count: number) {
    super(
      count === 1
        ? "En vald fil finns inte längre på artikeln — öppna listan igen och välj på nytt."
        : `${count} valda filer finns inte längre på artiklarna — öppna listan igen och välj på nytt.`
    );
    this.name = "DocumentFileMissingError";
  }
}

// Locked files are always in. The candidates' order is kept.
export function selectDocumentFiles(files: readonly DocumentFile[], selection: DocumentFileSelection): DocumentFile[] {
  if (selection === "all") return [...files];
  if (selection === "preselected") return files.filter((file) => file.locked || file.preselected);
  const wanted = new Set(selection.keys);
  if (selection.missing === "refuse") {
    const known = new Set(files.map((file) => file.key));
    const missing = [...wanted].filter((key) => !known.has(key)).length;
    if (missing > 0) throw new DocumentFileMissingError(missing);
  }
  return files.filter((file) => file.locked || wanted.has(file.key));
}

// ?files= of a document's PDF: omitted = the preselected ones.
export function printFileSelection(keys: readonly string[] | undefined): DocumentFileSelection {
  return keys === undefined ? "preselected" : { keys, missing: "refuse" };
}

// The send dialog's choice; without one attachDrawings decides.
export function mailFileSelection(input: { attachDrawings: boolean; fileKeys?: readonly string[] }): DocumentFileSelection {
  if (input.fileKeys !== undefined) return { keys: input.fileKeys, missing: "refuse" };
  return input.attachDrawings ? "preselected" : { keys: [], missing: "refuse" };
}

// Skicka om: the logged choice; a row from before 0260 only says all or none.
export function resendFileSelection(entry: { attachDrawings: boolean; attachedFiles: readonly string[] | null }): DocumentFileSelection {
  if (entry.attachedFiles !== null) return { keys: entry.attachedFiles, missing: "skip" };
  return entry.attachDrawings ? "all" : { keys: [], missing: "skip" };
}

// What the e-mail log remembers: the choice, not the locked files — a lego
// row's drawing follows a resend anyway.
export function loggedFileKeys(chosen: readonly DocumentFile[]): string[] {
  return [...new Set(chosen.filter((file) => !file.locked).map((file) => file.key))];
}

// The chosen files with their bytes. A file deleted between the choice and
// the read is left out — there is nothing left to print or send.
export function withContents(files: readonly DocumentFile[], contents: ReadonlyMap<string, Buffer>) {
  return files.flatMap((file) => {
    const data = contents.get(file.fileId);
    return data ? [{ filename: file.filename, contentType: file.contentType, data }] : [];
  });
}

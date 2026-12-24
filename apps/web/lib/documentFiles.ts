// Filer på dokument: the files of an order's articles that can follow its
// printout or mail — mirrors DocumentFile in packages/shared/src/document-files.ts
// (the web cannot import @navet/shared) and holds the dialogs' pure rules.

export interface DocumentFile {
  // The drawing's id for a revision's file, the file's own for a loose one.
  key: string;
  fileId: string;
  // null = a lego operation's own file.
  articleId: string | null;
  articleNumber: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  drawingNumber: string | null;
  revision: string | null;
  // The article card's choice (fliken Filer).
  preselected: boolean;
  // A DXF follows a mail but can't be printed.
  printable: boolean;
  // A lego row's drawing: always sent and printed.
  locked: boolean;
}

// Mirrors FILE_DOCUMENT_AREAS, in the same order: Tillverkning = the
// tillverkningsorder, Inköp = förfrågan and inköpsorder, Försäljning = offert
// and orderbekräftelse.
export const FILE_DOCUMENT_AREA_LABELS = {
  manufacturing: "Tillverkning",
  purchase: "Inköp",
  sales: "Försäljning",
} as const;
export type FileDocumentArea = keyof typeof FILE_DOCUMENT_AREA_LABELS;
export const FILE_DOCUMENT_AREAS = Object.keys(FILE_DOCUMENT_AREA_LABELS) as FileDocumentArea[];

// The area's field on an article file (PATCH /articles/:id/files/:fileId).
export const FILE_DOCUMENT_AREA_FIELDS = {
  manufacturing: "withManufacturing",
  purchase: "withPurchase",
  sales: "withSales",
} as const satisfies Record<FileDocumentArea, string>;

// ?files= on a PDF takes at most this many keys (the shared
// DOCUMENT_FILE_QUERY_MAX — they travel in the URL).
export const DOCUMENT_FILE_QUERY_MAX = 300;

// The files a printout can hold; a mail takes them all.
export const printableFiles = (files: readonly DocumentFile[]): DocumentFile[] => files.filter((file) => file.printable);

// What is ticked when a dialog opens, by file id.
export const preselectedIds = (files: readonly DocumentFile[]): Set<string> =>
  new Set(files.filter((file) => file.locked || file.preselected).map((file) => file.fileId));

// The chosen files' keys, without the locked ones — they follow anyway.
export const chosenKeys = (files: readonly DocumentFile[], selected: ReadonlySet<string>): string[] => [
  ...new Set(files.filter((file) => !file.locked && selected.has(file.fileId)).map((file) => file.key)),
];

// The PDF's address with the choice of ONE printout: unchanged = the plain
// address, so the server takes the article cards' choice as it is then.
export function pdfHrefWithFiles(href: string, files: readonly DocumentFile[], selected: ReadonlySet<string>): string {
  const candidates = printableFiles(files);
  const keys = chosenKeys(candidates, selected);
  const standard = chosenKeys(candidates, preselectedIds(candidates));
  if (keys.length === standard.length && keys.every((key) => standard.includes(key))) return href;
  return `${href}${href.includes("?") ? "&" : "?"}files=${keys.length === 0 ? "none" : keys.join(",")}`;
}

// "3 filer följer med utskriften" beside Skriv ut — the mail may take more
// (a DXF), so the text says which.
export function filesFollowText(count: number): string {
  if (count === 0) return "Inga filer följer med utskriften";
  return `${count} ${count === 1 ? "fil" : "filer"} följer med utskriften`;
}

// The line under a file's name: article, drawing and revision.
export function documentFileContext(file: DocumentFile): string {
  if (!file.drawingNumber) return file.articleNumber;
  return `${file.articleNumber} · Ritning ${file.drawingNumber}${file.revision ? ` rev ${file.revision}` : ""}`;
}

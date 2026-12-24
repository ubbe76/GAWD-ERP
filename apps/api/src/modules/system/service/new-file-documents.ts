import { DEFAULT_NEW_FILE_DOCUMENTS, FILE_DOCUMENT_AREAS, type FileDocumentArea } from "@navet/shared";

// Nya filer (System → Inställningar): the documents a new article file or
// drawing follows until someone changes it on the article card. A leaf: the
// settings page writes it, the article module and the import read it.
export const NEW_FILE_DOCUMENTS_KEY = "new_file_documents";

// Never set = the default; otherwise the stored list in the catalog's order.
// A broken value reads as the default.
export function decodeNewFileDocuments(raw: string | null | undefined): FileDocumentArea[] {
  if (raw === null || raw === undefined) return [...DEFAULT_NEW_FILE_DOCUMENTS];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_NEW_FILE_DOCUMENTS];
    return FILE_DOCUMENT_AREAS.filter((area) => parsed.includes(area));
  } catch {
    return [...DEFAULT_NEW_FILE_DOCUMENTS];
  }
}

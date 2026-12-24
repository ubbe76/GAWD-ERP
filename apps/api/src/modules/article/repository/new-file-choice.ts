import { eq } from "drizzle-orm";
import { systemSettings, type Db, type Tx } from "@navet/db";
import { decodeNewFileDocuments, NEW_FILE_DOCUMENTS_KEY } from "../../system/service/new-file-documents.js";

// The three ticks a new file or drawing starts with (Filer på dokument,
// 0260). Every writer of a NEW article_files/article_drawings row reads it
// here — the upload, Ny ritning and the drawing import. Kopiera från copies
// the source's ticks instead.
export async function newFileChoice(dbc: Db | Tx) {
  const [row] = await dbc
    .select({ value: systemSettings.value })
    .from(systemSettings)
    .where(eq(systemSettings.key, NEW_FILE_DOCUMENTS_KEY));
  const areas = decodeNewFileDocuments(row?.value);
  return {
    withManufacturing: areas.includes("manufacturing"),
    withPurchase: areas.includes("purchase"),
    withSales: areas.includes("sales"),
  };
}

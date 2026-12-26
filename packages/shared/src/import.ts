import { z } from "zod";
import { articleTypeSchema } from "./article.js";
import { listQuerySchema } from "./list.js";

// CSV/xlsx import (Monitor G5): the file is uploaded ONCE to
// POST /imports/:entity/parse; preview and commit then re-send the parsed
// rows as JSON together with the column mapping — the client never
// re-uploads the file.

// "bom" = artikelstruktur, "routing" = operationer. Both are create-only by
// default: a row that already exists is an error, not an update — unless
// skipExisting is set, which turns it into a skipped row instead. The
// routing import can additionally opt in to updateExisting (below).
// "customerContacts"/"customerDeliveryAddresses" (and their supplier
// mirrors) are also create-only, but unconditionally so — a matching row is
// ALWAYS skipped, never an error, with or without skipExisting (see
// customer-contacts.ts/customer-delivery-addresses.ts and the supplier-*
// siblings).
export const importEntitySchema = z.enum([
  "articles",
  "customers",
  "suppliers",
  "bom",
  "routing",
  "customerContacts",
  "customerDeliveryAddresses",
  "supplierContacts",
  "supplierDeliveryAddresses",
  // Monitor G5 Produktionsgruppslista: resources (Monitor's Produktionsgrupp),
  // lego resources (subcontract work centers) and production groups
  // (Monitor's Avdelning). Create-or-update by code, no number series.
  "workCenters",
  "legoWorkCenters",
  "productionGroups",
  // Monitor G5 article sub-exports, all upserts by key: alternative units
  // (Artikellista Enheter), the supplier catalog with price breaks (Prislista
  // Inköp, plain and stafflat) and customer prices (Prislista Försäljning).
  "articleUnits",
  "supplierPrices",
  "customerPrices",
  // Lagersaldon (#3): the balance per article and location AFTER the import —
  // the difference to today's balance is booked as a stock adjustment.
  "stockBalances",
  // Import och export samlat, steg 1: the lagerplats register, the articles'
  // alternative places and the price lists' rows.
  "stockLocations",
  "articleLocations",
  "priceListPrices",
  // Betaluppgifter: the suppliers' bankgiro, account numbers … — a file type
  // of its own, written only for the suppliers the user approves (approvals).
  "supplierPayments",
  // Import och export samlat, steg 3: the grunddata registers, the materials,
  // the employees and the two dimensions — upserts on the register's code
  // (materials: the benämning).
  "units",
  "articleCodes",
  "packageTypes",
  "deliveryTerms",
  "paymentTerms",
  "carriers",
  "quoteLossReasons",
  "deviationReasons",
  "articleGroups",
  "materials",
  "employees",
  "costCenters",
  "projects",
  // Mätinstrument: an upsert on the number; the last calibration and the
  // holder become history rows through the register's own writers.
  "measuringInstruments",
]);
export type ImportEntity = z.infer<typeof importEntitySchema>;

// The files whose export is narrowed by the article selection (Kopierade,
// artikelnummer, varugrupp, artikeltyp): the files keyed on an article
// number. Mirrored in apps/web/lib/importEntities.ts.
export const ARTICLE_BOUND_EXPORT_ENTITIES: ImportEntity[] = [
  "articles",
  "articleUnits",
  "articleLocations",
  "routing",
  "bom",
  "supplierPrices",
  "priceListPrices",
  "customerPrices",
  "stockBalances",
];

// The order the import files are committed in, however they are dropped —
// each type after the ones it needs: partners
// before their contacts, addresses and prices, resources before the
// operations, the places before the articles that name them, the articles
// before everything keyed on an article number, and the balances last. The
// grunddata comes first: the partner and article files name its codes (and
// would create a missing one with nothing but its code), a varugrupp its
// kostnadsställe. The employees name resources, an instrument its holder, a
// project its customer.
// Mirrored in apps/web/lib/importEntities.ts.
export const IMPORT_COMMIT_ORDER: ImportEntity[] = [
  "costCenters",
  "units",
  "articleCodes",
  "packageTypes",
  "deliveryTerms",
  "paymentTerms",
  "carriers",
  "quoteLossReasons",
  "deviationReasons",
  "materials",
  "articleGroups",
  "suppliers",
  "supplierContacts",
  "supplierDeliveryAddresses",
  // After the suppliers: the country and address decide the rules for a
  // payee abroad.
  "supplierPayments",
  "productionGroups",
  "workCenters",
  "legoWorkCenters",
  "employees",
  "measuringInstruments",
  "stockLocations",
  "articles",
  "articleUnits",
  "articleLocations",
  "routing",
  "bom",
  "supplierPrices",
  "priceListPrices",
  "customers",
  "customerContacts",
  "customerDeliveryAddresses",
  "projects",
  "customerPrices",
  "stockBalances",
];

// CSV-header -> target-field name, or null = "importera inte". The KEY ORDER
// is the column order: key i of the mapping addresses column i of every row
// array (JSON objects preserve key order; the wizard builds the mapping from
// the parse response's headers in order).
export const importMappingSchema = z.record(z.string(), z.string().nullable());
export type ImportMapping = z.infer<typeof importMappingSchema>;

export const importCommitSchema = z.object({
  mapping: importMappingSchema,
  rows: z.array(z.array(z.string())).max(10000),
  defaults: z
    .object({ articleType: z.enum(["manufactured", "purchased", "service"]).optional() })
    .optional(),
  // "Hoppa över rader som redan finns": a row whose record already exists is
  // left completely alone — no update (articles/customers/suppliers), no row
  // error (bom/routing) — and reported back as skipped. Optional and additive:
  // omitted or false means today's behaviour, so the external configurator and
  // every existing caller are unaffected. NOT under `defaults` — that object
  // holds field values for new records, this is an import setting.
  skipExisting: z.boolean().optional(),
  // "Skapa saknade artiklar" — bara strukturimporten (bom) läser den. En
  // komponent som inte finns i artikelregistret skapas ur radens egna
  // kolumner i stället för att bli ett radfel. BEFINTLIGA artiklar rörs
  // aldrig; den ÖVERORDNADE artikeln skapas aldrig, eftersom filen varken
  // bär artikeltyp eller enhet för den. De fyra andra entiteterna ignorerar
  // flaggan tyst — samma linje som defaults.articleType. Optional och
  // additiv, så konfiguratorn och alla befintliga anrop är opåverkade.
  createMissingArticles: z.boolean().optional(),
  // "Skriv ut kommentaren på arbetskortet" — bara operationsimporten
  // (routing) läser den. Monitors Operationslista bär instruktionstexten men
  // ingen kolumn för om den ska ut på papperet, så valet gäller hela filen i
  // stället för raden. Av som standard, precis som kryssrutan på
  // artikelkortets operation. Övriga entiteter ignorerar flaggan tyst.
  printCommentOnWorkCard: z.boolean().optional(),
  // "Uppdatera befintliga operationer" (routing) / "Uppdatera befintliga
  // strukturrader" (bom — antal, enhet, operationskoppling när kolumnen är
  // mappad och Pos.) — bara de två importerna läser den. En operation som redan finns (artikel + sekvensnr) får
  // resurs, tider, tidsenhet, Kalkyl och de textfält filen fyller i
  // överskrivna i stället för att bli ett radfel. Snapshoten på
  // mo_operations (frisläppta TO) rörs aldrig — samma regel som PATCH på
  // artikelkortet. Utesluter skipExisting (båda ⇒ 400). Av som standard, så
  // konfiguratorn och alla befintliga anrop är opåverkade.
  updateExisting: z.boolean().optional(),
  // "Sätt som förvald leveransadress" — bara leveransadressimporterna
  // (customerDeliveryAddresses/supplierDeliveryAddresses) läser den. Standard TRUE när den utelämnas:
  // en importerad rad blir kundens förvalda leveransadress om kunden ännu
  // saknar en (i databasen eller bland tidigare rader i samma fil), annars
  // en varning och raden blir icke-förvald. Övriga entiteter ignorerar
  // flaggan tyst — samma linje som createMissingArticles/
  // printCommentOnWorkCard. Optional och additiv, så konfiguratorn och alla
  // befintliga anrop är opåverkade.
  setAsDefault: z.boolean().optional(),
  // The name of the file the rows came from, for the import log
  // (import_log.file_name). Read by commit only; a call without it is logged
  // without a name. Never used to decide anything.
  fileName: z.string().trim().max(255).optional(),
  // Read by supplierPayments' commit only: the fingerprints (ImportApproval)
  // of the suppliers the user ticked in the review. A supplier whose
  // fingerprint is missing — or no longer matches what is stored — is not
  // written; without the field nothing is.
  approvals: z.array(z.string().regex(/^[0-9a-f]{64}$/)).max(10000).optional(),
});
export type ImportCommitInput = z.infer<typeof importCommitSchema>;

// POST /imports/batch-preview — the multi-file wizard's preview: every file
// with its entity, in the order the wizard will commit them. The server
// plans and executes the files one after the other inside ONE transaction
// that is always rolled back, so each file is previewed against the state
// the earlier files leave behind (the contacts see the customers the Lista
// file creates) — and nothing is written.
export const MAX_IMPORT_BATCH_FILES = 60;
export const importBatchPreviewSchema = z.object({
  files: z
    .array(importCommitSchema.extend({ entity: importEntitySchema }))
    .min(1)
    .max(MAX_IMPORT_BATCH_FILES),
});
export type ImportBatchPreviewInput = z.infer<typeof importBatchPreviewSchema>;

// The most rows the page takes of ONE file. More than the importers run at
// once (10 000): the server runs such a file in rounds.
export const IMPORT_MAX_ROWS = 200_000;

// POST /imports/runs/preview and /imports/runs/commit — the page's review and
// import, run in the background on the server: the answer is the run's id,
// and GET /imports/runs/:runId says how far it has come. The files are in the
// order they are to be run; `fileName` and `approvals` are commit's.
export const importRunSchema = z.object({
  files: z
    .array(
      importCommitSchema.extend({
        entity: importEntitySchema,
        rows: z.array(z.array(z.string())).max(IMPORT_MAX_ROWS),
      })
    )
    .min(1)
    .max(MAX_IMPORT_BATCH_FILES),
});
export type ImportRunInput = z.infer<typeof importRunSchema>;

export type ImportRunKind = "preview" | "commit";
export type ImportRunState = "queued" | "running" | "done" | "failed" | "stopped";
export interface ImportRunProgress {
  /** The file being run (index in the request) and the rows of it that are done. */
  file: number;
  fileRowsDone: number;
  /** All files together. */
  rowsDone: number;
  rowsTotal: number;
}

// GET /imports/:entity/fields — one entry per mappable field, in the
// wizard's field order. `header` is the column heading the Excel template
// uses (always recognised by the entity's own alias dictionary), `label` the
// wizard's field name, and `required` what the wizard marks with *. The
// mapping step shows `description`, the template's Instruktioner sheet and
// the manual chapter Importmallar show all of it.
export interface ImportFieldHelp {
  field: string;
  label: string;
  required: boolean;
  header: string;
  description: string;
  example: string;
}

// GET /imports/:entity/export (#35) — the register as an import file: the
// template's columns, written so that the import reads back the same values.
// The article-bound entities (ARTICLE_BOUND_EXPORT_ENTITIES) follow a selection
// of articles — the article register's own filters (Kopierat, article number
// from/to in byte order, varugrupp, type, active only); without any of them
// the whole register. The partner and resource entities take `activeOnly`
// only. More than IMPORT_EXPORT_MAX_ROWS rows come as a .zip of files of at
// most that many rows each, which the import takes all at once.
export const IMPORT_EXPORT_MAX_ROWS = 10_000;
export const importExportFormatSchema = z.enum(["csv", "xlsx"]);
export type ImportExportFormat = z.infer<typeof importExportFormatSchema>;
const queryFlag = z.enum(["true", "false"]).transform((v) => v === "true");
const articleNumberBound = z.string().trim().min(1).max(50);
export const importExportQuerySchema = z
  .object({
    format: importExportFormatSchema.default("xlsx"),
    copied: queryFlag.optional(),
    articleNumberFrom: articleNumberBound.optional(),
    articleNumberTo: articleNumberBound.optional(),
    groupId: z.string().uuid().optional(),
    type: articleTypeSchema.optional(),
    activeOnly: queryFlag.optional(),
  })
  .strict();
export type ImportExportQuery = z.infer<typeof importExportQuerySchema>;

// The article selection of an export, as the article register resolves it.
export interface ImportExportArticleSelection {
  copied?: boolean;
  articleNumberFrom?: string;
  articleNumberTo?: string;
  groupId?: string;
  type?: z.infer<typeof articleTypeSchema>;
  activeOnly?: boolean;
}

// --- Gammalt → nytt, loggen, felfilen, export av flera typer (steg 2) --------

// What a file changes, read from the entity's own export before and after the
// run (import-changes.ts): one entry per export row that was added, changed
// or removed. `key` is the row's identity as the export writes it (the
// article number; the article and the sequence number …). A changed row
// lists the fields that differ; a created or removed row lists its filled
// cells. Values are shown as the export writes them (decimal comma), null =
// an empty cell.
export type ImportChangeKind = "created" | "changed" | "removed";
export interface ImportChangeField {
  field: string;
  /** The column heading of the import file (the template's). */
  label: string;
  before: string | null;
  after: string | null;
}
// A row that is written only when the user approves it (supplierPayments):
// the preview's row carries what would change and the fingerprint of exactly
// that change — the stored values, the file's and what the rules look at —
// which commit wants back in `approvals`.
export interface ImportApproval {
  fingerprint: string;
  /** Something is stored already: the change replaces it, or adds to it. */
  replaces: boolean;
  fields: ImportChangeField[];
}
export interface ImportChange {
  kind: ImportChangeKind;
  key: string[];
  fields: ImportChangeField[];
}
// Counts over ALL rows of the export that belong to the file's keys — the
// list of changes is capped (IMPORT_CHANGES_MAX), the counts are not.
export interface ImportChangeSummary {
  created: number;
  changed: number;
  removed: number;
  unchanged: number;
}
export const IMPORT_CHANGES_MAX = 1000;

// GET /imports/log — one row per committed file, newest first.
export const importLogListQuerySchema = listQuerySchema.extend({ entity: importEntitySchema.optional() });
export type ImportLogListQuery = z.infer<typeof importLogListQuerySchema>;

// GET /imports/log/:id/changes — the logged changes as a file.
export const importLogChangesQuerySchema = z.object({ format: importExportFormatSchema.default("xlsx") }).strict();

// The list of changes is removed from a log row after this many months (it
// can hold personal data); the row with its counts stays.
export const IMPORT_LOG_CHANGES_MONTHS = 12;

// POST /imports/error-file — the file's own columns and rows as the parse
// step returned them, and the row errors of the preview (rowNumber as the
// preview gives it: the heading row is 1, the first data row 2). Answers
// with an .xlsx whose first column, IMPORT_ERROR_COLUMN, carries each row's
// errors; every row is there, in file order. The column is dropped when a
// file is read (parse and detect), so the corrected file goes straight back.
export const IMPORT_ERROR_COLUMN = "Fel i gawd";
export const importErrorFileSchema = z.object({
  fileName: z.string().trim().max(255).optional(),
  headers: z.array(z.string().max(1000)).min(1).max(1000),
  rows: z.array(z.array(z.string())).max(IMPORT_MAX_ROWS),
  errors: z
    .array(
      z.object({
        rowNumber: z.number().int().min(2).max(IMPORT_MAX_ROWS + 1),
        messages: z.array(z.string().max(2000)).max(100),
      })
    )
    .max(IMPORT_MAX_ROWS),
});
export type ImportErrorFileInput = z.infer<typeof importErrorFileSchema>;

// "articles,bom" -> the types, each once and in the order given.
const importEntityList = z
  .string()
  .max(2000)
  .transform((value) => value.split(",").map((part) => part.trim()).filter((part) => part !== ""))
  .pipe(z.array(importEntitySchema).min(1).max(100))
  .transform((entities) => [...new Set(entities)]);

// GET /imports/export?entities=articles,bom — several registers at once: one
// entity answers with its file (as /imports/:entity/export), several with
// one workbook, a sheet per entity (CSV: a .zip of one file per entity). The
// selection is importExportQuerySchema's.
export const importExportManyQuerySchema = importExportQuerySchema.extend({ entities: importEntityList }).strict();
export type ImportExportManyQuery = z.infer<typeof importExportManyQuerySchema>;

// GET /imports/template?entities=customers,articles — the empty templates as
// one workbook with a sheet per type (one type: its own template).
export const importTemplateQuerySchema = z.object({ entities: importEntityList }).strict();

// POST /imports/:entity/mapping — the headings of a file that is already
// read, mapped as another type's.
export const importHeadersSchema = z.object({ headers: z.array(z.string().max(1000)).min(1).max(1000) });

import { inArray, sql, type SQL } from "drizzle-orm";
import { articleFiles, type Db, type Tx } from "@navet/db";

// Ritningsfilerna (spec private/superpowers/specs/2026-11-09-ritningar-revisioner-filer-design.md):
// the ONE rule for which of an article's files ride along on their own — the
// TO printout, the lego mail, the terminal and the order mails all read it
// here. A file is either loose (article_files.drawing_revision_id null, the
// Filer tab) or a drawing revision's. Loose files always count; a drawing
// revision's file counts when the revision is the one in force:
//   - for an order with a revision snapshot (mo_drawing_revisions): the
//     snapshot's revision of each drawing;
//   - otherwise (no order, or an order without a snapshot): the drawing's
//     active revision.
// An operation with chosen documents — drawings (routing_operation_drawings)
// and/or loose files (routing_operation_article_files) — gets exactly those;
// with none chosen, all. Files on other revisions are never sent or printed
// by themselves — the Revisioner tab opens them.
//
// Filer på dokument (0260): among the files in force, WHICH follow a printout
// or a mail by default is the choice on the article card — with_manufacturing/
// with_purchase/with_sales on the drawing for a revision's file, on the file
// for a loose one (effectiveChoice below). It never decides what is in force:
// the terminal, an operation's documents and a lego row's drawing read the
// files in force whatever is ticked.

type Conn = Db | Tx;

export interface DrawingFileRef {
  articleId: string;
  // The order whose snapshot decides the revisions; null = the current ones.
  moId?: string | null;
  // The operation whose chosen drawings and files narrow the set; null = all.
  routingOperationId?: string | null;
}

export interface DrawingFileMeta {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  // null for a loose file.
  drawingNumber: string | null;
  revision: string | null;
  // The file's key on a document (packages/shared document-files.ts): the
  // drawing's id, or the file's own for a loose one.
  key: string;
  withManufacturing: boolean;
  withPurchase: boolean;
  withSales: boolean;
}

// A file in force with its article — the files of several articles at once.
export interface ArticleDrawingFile extends DrawingFileMeta {
  articleId: string;
  articleNumber: string;
}

// article_drawings aliased `d` (null for a loose file), article_files `f`.
const effectiveChoice = sql`
  coalesce(d.id, f.id) AS key,
  coalesce(d.with_manufacturing, f.with_manufacturing) AS "withManufacturing",
  coalesce(d.with_purchase, f.with_purchase) AS "withPurchase",
  coalesce(d.with_sales, f.with_sales) AS "withSales"`;

// What a printed page and the terminal's screen can show. A DXF (a
// plåtdetalj's flat pattern, 2026-12-04) is a loose file that rides along in
// the mails — to the laser supplier too — but never on the TO printout or the
// terminal.
const PRINTABLE_FILE_TYPES: readonly string[] = ["application/pdf", "image/jpeg", "image/png"];
export const isPrintableFile = (file: { contentType: string }): boolean => PRINTABLE_FILE_TYPES.includes(file.contentType);

// The file is loose or its revision is active (no order in play): the
// orders' files, Kopiera från's files. Raw SQL over article_files aliased `f`.
export const currentArticleFileSql = sql`(f.drawing_revision_id IS NULL OR EXISTS (
  SELECT 1 FROM article_drawing_revisions cr WHERE cr.id = f.drawing_revision_id AND cr.is_active))`;

// The revisions in force for the reference: drawing → revision (null when
// the drawing has none), in drawing-number order.
function revisionsInForceSql(ref: DrawingFileRef): SQL {
  const snapshot = ref.moId
    ? sql`SELECT s.drawing_id, s.drawing_revision_id
          FROM mo_drawing_revisions s
          JOIN manufacturing_orders mo ON mo.id = s.manufacturing_order_id
          WHERE s.manufacturing_order_id = ${ref.moId} AND mo.revisions_snapshot_at IS NOT NULL AND s.drawing_id IS NOT NULL`
    : null;
  const current = sql`SELECT d.id AS drawing_id, r.id AS drawing_revision_id
          FROM article_drawings d
          LEFT JOIN article_drawing_revisions r ON r.drawing_id = d.id AND r.is_active
          WHERE d.article_id = ${ref.articleId}`;
  if (!snapshot) return current;
  // The snapshot when the order has one, otherwise the current revisions.
  return sql`${snapshot}
          UNION ALL
          ${current} AND NOT EXISTS (
            SELECT 1 FROM manufacturing_orders mo2 WHERE mo2.id = ${ref.moId} AND mo2.revisions_snapshot_at IS NOT NULL)`;
}

// Names and sizes only — the bytes of the files that are really needed come
// from articleFileContents.
export async function drawingFiles(db: Conn, ref: DrawingFileRef): Promise<DrawingFileMeta[]> {
  // An operation's chosen documents: drawings (routing_operation_drawings)
  // and loose files (routing_operation_article_files — only while the file is
  // still loose). With any chosen, the operation gets exactly them; with none,
  // everything.
  let narrowed = sql``;
  let loose = sql``;
  if (ref.routingOperationId) {
    const chosenDrawings = sql`(SELECT cd.drawing_id FROM routing_operation_drawings cd WHERE cd.routing_operation_id = ${ref.routingOperationId})`;
    const chosenFiles = sql`(SELECT cf.article_file_id FROM routing_operation_article_files cf
      JOIN article_files lf ON lf.id = cf.article_file_id AND lf.drawing_revision_id IS NULL
      WHERE cf.routing_operation_id = ${ref.routingOperationId})`;
    const anyChosen = sql`(EXISTS ${chosenDrawings} OR EXISTS ${chosenFiles})`;
    narrowed = sql`AND (NOT ${anyChosen} OR rf.drawing_id IN ${chosenDrawings})`;
    loose = sql`AND (NOT ${anyChosen} OR f.id IN ${chosenFiles})`;
  }
  const result = await db.execute(sql`
    WITH rf AS (${revisionsInForceSql(ref)}), force AS (
      SELECT f.id AS file_id, r.revision, r.drawing_id
      FROM rf
      JOIN article_files f ON f.drawing_revision_id = rf.drawing_revision_id AND f.article_id = ${ref.articleId}
      JOIN article_drawing_revisions r ON r.id = f.drawing_revision_id
      WHERE TRUE ${narrowed}
      UNION ALL
      SELECT f.id, NULL, NULL
      FROM article_files f
      WHERE f.article_id = ${ref.articleId} AND f.drawing_revision_id IS NULL ${loose}
    )
    SELECT f.id, f.filename, f.content_type AS "contentType", f.size_bytes AS "sizeBytes",
           d.drawing_number AS "drawingNumber", force.revision, ${effectiveChoice}
    FROM force
    JOIN article_files f ON f.id = force.file_id
    LEFT JOIN article_drawings d ON d.id = force.drawing_id
    ORDER BY d.drawing_number NULLS LAST, f.filename, f.id`);
  // postgres-js: the result is the row array.
  return [...result] as unknown as DrawingFileMeta[];
}

// The files in force of several articles, no order's snapshot in play — an
// order's files outside the TO. In the articles' given order (an order's row
// order), each article once.
export async function currentFilesOfArticles(db: Conn, articleIds: readonly string[]): Promise<ArticleDrawingFile[]> {
  const order = new Map([...new Set(articleIds)].map((id, index) => [id, index]));
  if (order.size === 0) return [];
  const ids = sql.join([...order.keys()].map((id) => sql`${id}::uuid`), sql`, `);
  const result = await db.execute(sql`
    SELECT f.id, f.article_id AS "articleId", a.article_number AS "articleNumber", f.filename,
           f.content_type AS "contentType", f.size_bytes AS "sizeBytes",
           d.drawing_number AS "drawingNumber", r.revision, ${effectiveChoice}
    FROM article_files f
    JOIN articles a ON a.id = f.article_id
    LEFT JOIN article_drawing_revisions r ON r.id = f.drawing_revision_id
    LEFT JOIN article_drawings d ON d.id = r.drawing_id
    WHERE f.article_id IN (${ids}) AND ${currentArticleFileSql}
    ORDER BY d.drawing_number NULLS LAST, f.filename, f.id`);
  const rows = [...result] as unknown as ArticleDrawingFile[];
  // Array.prototype.sort is stable: the SQL order stands within an article.
  return rows.sort((a, b) => order.get(a.articleId)! - order.get(b.articleId)!);
}

// The bytes, by file id — only for files about to be printed or sent.
export async function articleFileContents(db: Conn, fileIds: readonly string[]): Promise<Map<string, Buffer>> {
  if (fileIds.length === 0) return new Map();
  const rows = await db
    .select({ id: articleFiles.id, data: articleFiles.data })
    .from(articleFiles)
    .where(inArray(articleFiles.id, [...new Set(fileIds)]));
  return new Map(rows.map((row) => [row.id, row.data]));
}

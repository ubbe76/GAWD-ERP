import { inArray, sql } from "drizzle-orm";
import { articles, articleUnits, units, type Db } from "@navet/db";
import type { DrawingBomArticle } from "@navet/shared";
import type { BomCandidate, BomLookupKeys } from "../service/drawing-bom/match.js";

// Läs in från ritning — the register lookups for a parts list's rows. Reads
// only; the reviewed rows are written by the article repository's addBomRows.

// Every article any of the printed numbers or names may mean, with what
// matched. match.ts decides.
export async function drawingBomCandidates(db: Db, keys: BomLookupKeys): Promise<BomCandidate[]> {
  if (keys.numbers.length === 0 && keys.names.length === 0) return [];
  const list = (values: string[]) =>
    values.length === 0
      ? sql`(NULL)`
      : sql`(${sql.join(
          values.map((v) => sql`${v}`),
          sql`, `
        )})`;
  const numbers = list(keys.numbers);
  const result = await db.execute(sql`
    SELECT a.id AS "articleId", 'number' AS via, a.article_number AS value, a.active FROM articles a WHERE upper(a.article_number) IN ${numbers}
    UNION ALL
    SELECT a.id, 'compact', a.article_number, a.active FROM articles a
    WHERE upper(regexp_replace(a.article_number, '[[:space:]_./-]', '', 'g')) IN ${list(keys.compact)}
    UNION ALL
    SELECT a.id, 'drawing', d.drawing_number, a.active FROM article_drawings d JOIN articles a ON a.id = d.article_id
    WHERE upper(trim(d.drawing_number)) IN ${numbers}
    UNION ALL
    SELECT a.id, 'supplier', s.supplier_article_number, a.active FROM article_suppliers s JOIN articles a ON a.id = s.article_id
    WHERE upper(trim(s.supplier_article_number)) IN ${numbers}
    UNION ALL
    SELECT a.id, 'customer', c.customer_article_number, a.active FROM customer_article_numbers c JOIN articles a ON a.id = c.article_id
    WHERE upper(trim(c.customer_article_number)) IN ${numbers}
    UNION ALL
    SELECT a.id, 'name', a.name, a.active FROM articles a WHERE lower(trim(a.name)) IN ${list(keys.names)}`);
  return [...result] as unknown as BomCandidate[];
}

export async function drawingBomArticles(db: Db, ids: string[]): Promise<Map<string, DrawingBomArticle>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({
      id: articles.id,
      articleNumber: articles.articleNumber,
      name: articles.name,
      type: articles.type,
      active: articles.active,
      unitCode: units.code,
    })
    .from(articles)
    .innerJoin(units, sql`${units.id} = ${articles.unitId}`)
    .where(inArray(articles.id, ids));
  const alternatives = await db
    .select({ articleId: articleUnits.articleId, unitId: articleUnits.unitId, code: units.code, factor: articleUnits.quantityPerBase })
    .from(articleUnits)
    .innerJoin(units, sql`${units.id} = ${articleUnits.unitId}`)
    .where(inArray(articleUnits.articleId, ids))
    .orderBy(units.code);
  return new Map(
    rows.map(({ unitCode, ...article }) => [
      article.id,
      {
        ...article,
        units: [
          { unitId: "", code: unitCode, factor: 1 },
          ...alternatives.filter((u) => u.articleId === article.id).map((u) => ({ unitId: u.unitId, code: u.code, factor: Number(u.factor) })),
        ],
      },
    ])
  );
}

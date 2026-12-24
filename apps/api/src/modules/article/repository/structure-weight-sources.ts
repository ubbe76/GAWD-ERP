import { eq, inArray, sql } from "drizzle-orm";
import { articles, materials, units, type Db, type Tx } from "@navet/db";
import type { StructureWeightBomRow, StructureWeightComponent } from "../service/structure-weight.js";

// What structureWeightRows needs (Räkna ut ur strukturen): every structure row
// reachable from the article, and the components' weight, form and material.
// Two queries however deep the structure is. Kalkyl rows are left out with
// everything under them — they are priced, never built in. UNION (not ALL)
// visits each article once, so the walk ends even on a structure that loops.
export async function structureWeightSources(
  db: Db | Tx,
  articleId: string
): Promise<{ rows: StructureWeightBomRow[]; components: StructureWeightComponent[] }> {
  const result = await db.execute(sql`
    WITH RECURSIVE reach(id) AS (
      SELECT ${articleId}::uuid
      UNION
      SELECT b.component_article_id FROM bom_components b JOIN reach r ON b.parent_article_id = r.id WHERE NOT b.costing_only
    )
    SELECT b.id, b.parent_article_id, b.component_article_id, b.quantity, b.unit_factor, u.code AS unit_code
    FROM bom_components b JOIN reach r ON r.id = b.parent_article_id LEFT JOIN units u ON u.id = b.unit_id
    WHERE NOT b.costing_only
    ORDER BY b.created_at, b.id`);
  const rows = (
    [...result] as {
      id: string;
      parent_article_id: string;
      component_article_id: string;
      quantity: string;
      unit_factor: string | null;
      unit_code: string | null;
    }[]
  ).map((row) => ({
    id: row.id,
    parentArticleId: row.parent_article_id,
    componentArticleId: row.component_article_id,
    quantity: Number(row.quantity),
    unitCode: row.unit_code,
    unitFactor: row.unit_factor,
  }));
  const ids = [...new Set(rows.map((row) => row.componentArticleId))];
  if (ids.length === 0) return { rows, components: [] };

  const components = await db
    .select({
      articleId: articles.id,
      articleNumber: articles.articleNumber,
      name: articles.name,
      type: articles.type,
      weight: articles.weight,
      weightPerMeter: articles.weightPerMeter,
      profile: articles.profile,
      baseUnitCode: units.code,
      physicalDensity: materials.physicalDensity,
      tradeDensity: materials.tradeDensity,
    })
    .from(articles)
    .innerJoin(units, eq(units.id, articles.unitId))
    .leftJoin(materials, eq(materials.id, articles.materialId))
    .where(inArray(articles.id, ids));

  const number = (value: string | null) => (value === null ? null : Number(value));
  return {
    rows,
    components: components.map(({ type, ...component }) => ({
      ...component,
      isService: type === "service",
      weight: number(component.weight),
      weightPerMeter: number(component.weightPerMeter),
      physicalDensity: number(component.physicalDensity),
      tradeDensity: number(component.tradeDensity),
    })),
  };
}

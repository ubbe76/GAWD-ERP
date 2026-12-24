import { articleRealWeight, isMassUnit, toUnitQuantity, weightPerUnit, type StructureWeightRow } from "@navet/shared";

// Vikten ur strukturen (Allmänt → Räkna ut ur strukturen). Pure: the
// structure's rows and the components' own facts in, the parts with what each
// weighs out. The web adds up the ones the user keeps (lib/structureWeight.ts).
//
// What a part weighs — ONE order, the first that gives a figure:
//  1. the row's quantity is in kg, g or t: the quantity is the weight,
//  2. the part's own Vikt (kg) — what the user has set wins over anything
//     computed,
//  3. its material and form (the real weight, like Använd som vikt),
//  4. its own structure, by the same rules — a fantomartikel or a subassembly
//     nobody has weighed yet.
// None of them ⇒ the part has no weight and the list warns. A stored 0 counts
// as no weight, as the freight's kolliförslag reads it: an import often
// brings 0 where the other system had none.
//
// Kalkyl rows are never built in and not among `rows` here; a tjänst weighs
// nothing and is left out rather than missing.

export interface StructureWeightBomRow {
  id: string;
  parentArticleId: string;
  componentArticleId: string;
  // In the component's base unit, per base unit of the parent.
  quantity: number;
  // The unit the row is shown in (null = the component's base unit).
  unitCode: string | null;
  unitFactor: string | null;
}

export interface StructureWeightComponent {
  articleId: string;
  articleNumber: string;
  name: string;
  isService: boolean;
  weight: number | null;
  weightPerMeter: number | null;
  profile: unknown;
  baseUnitCode: string;
  physicalDensity: number | null;
  tradeDensity: number | null;
}

const NO_FORM = { perMeter: null, perSquareMeter: null, perPiece: null };

export function structureWeightRows(
  rootArticleId: string,
  bomRows: readonly StructureWeightBomRow[],
  components: readonly StructureWeightComponent[]
): StructureWeightRow[] {
  const componentById = new Map(components.map((c) => [c.articleId, c]));
  const rowsByParent = new Map<string, StructureWeightBomRow[]>();
  for (const row of bomRows) {
    if (componentById.get(row.componentArticleId)?.isService !== false) continue;
    const siblings = rowsByParent.get(row.parentArticleId);
    if (siblings) siblings.push(row);
    else rowsByParent.set(row.parentArticleId, [row]);
  }

  function partsOf(parentId: string, path: ReadonlySet<string>): StructureWeightRow[] {
    if (path.has(parentId)) throw new Error(`Cyclic BOM detected at article ${parentId} — this should be impossible`);
    const nextPath = new Set(path).add(parentId);
    return (rowsByParent.get(parentId) ?? []).map((row) => part(row, componentById.get(row.componentArticleId)!, nextPath));
  }

  function part(row: StructureWeightBomRow, component: StructureWeightComponent, path: ReadonlySet<string>): StructureWeightRow {
    const unitCode = row.unitCode ?? component.baseUnitCode;
    const quantity = row.unitCode === null ? row.quantity : toUnitQuantity(row.quantity, row.unitFactor);
    const base = {
      bomRowId: row.id,
      articleId: component.articleId,
      articleNumber: component.articleNumber,
      name: component.name,
      quantity,
      unitCode,
      baseQuantity: row.quantity,
      children: [],
    };
    if (isMassUnit(unitCode)) return { ...base, source: "quantity", weight: quantity * weightPerUnit(NO_FORM, unitCode)! };
    // Shown in st or m, stocked in kg: the base quantity is the weight.
    if (isMassUnit(component.baseUnitCode)) {
      return { ...base, source: "quantity", weight: row.quantity * weightPerUnit(NO_FORM, component.baseUnitCode)! };
    }
    if (component.weight !== null && component.weight > 0) {
      return { ...base, source: "own", weight: row.quantity * component.weight };
    }
    const byForm = articleRealWeight({
      profile: component.profile,
      weightPerMeter: component.weightPerMeter,
      baseUnitCode: component.baseUnitCode,
      source: { physicalDensity: component.physicalDensity, tradeDensity: component.tradeDensity },
    });
    if (byForm !== null) return { ...base, source: "form", weight: row.quantity * byForm };
    // With parts of its own the ones without a weight are named instead of it.
    const children = partsOf(component.articleId, path);
    if (children.length > 0) return { ...base, source: "structure", weight: null, children };
    return { ...base, source: null, weight: null };
  }

  return partsOf(rootArticleId, new Set());
}

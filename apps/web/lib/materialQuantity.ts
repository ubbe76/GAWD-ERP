// A TO material row's quantities as people read them — the mobile TO card and
// Rapportera on the computer and in the mobile part. Only pure imports
// (format, units) and types, so the API suite loads it
// (web-mobile-manufacturing-order.test.ts).
import { formatQuantity } from "./format";
import { toUnitQuantity } from "./units";
import type { MOMaterialConsumption } from "./types";

// A base-unit quantity in the material row's own unit, as the desktop card
// shows it ("12 kg").
export function materialQuantityText(baseQuantity: number, row: Pick<MOMaterialConsumption, "unitFactor" | "unitCode">): string {
  return `${formatQuantity(toUnitQuantity(baseQuantity, row.unitFactor))} ${row.unitCode}`;
}

// Förbrukat: everything planned is drawn (a row planned at 0 never is).
export function isMaterialConsumed(row: Pick<MOMaterialConsumption, "quantityPlanned" | "quantityConsumed">): boolean {
  const planned = Number(row.quantityPlanned);
  return planned > 0 && Number(row.quantityConsumed) >= planned;
}

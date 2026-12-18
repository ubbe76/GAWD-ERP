// Materialets läge på TO-kortet (2026-12-18): one label per Material row and
// a summary in the group's heading and the shortcut row — "is the input
// ready?" at a glance. Read from the card's coverage (pegging, Täcks av) with
// the API's own rule for Material saknas / Material sent / Halvfabrikat sent
// (materialStateOf in planning.service.ts): a service component is never
// judged, anything uncovered is Saknas, a late allocation is Sent, and an
// undated supply is never late. Pure — tested in web-material-readiness.test.ts.

import { formatQuantity } from "./format";
import { shortDate } from "./planning";
import { toUnitQuantity, type UnitFactor } from "./units";
import type { CoverageMaterial } from "./types";

// The colour the label, the row's edge and the group's top take:
// ok = finns, wait = kommer i tid, late = kommer sent, bad = saknas.
export type ReadinessTone = "ok" | "wait" | "late" | "bad";

export type ReadinessKind = "consumed" | "stock" | "coming" | "undated" | "late" | "missing";

export interface Readiness {
  kind: ReadinessKind;
  tone: ReadinessTone;
  label: string;
}

export interface ReadinessSummary {
  tone: ReadinessTone | null;
  text: string;
}

interface MaterialRowLike {
  quantityPlanned: string | number;
  quantityConsumed: string | number;
  unitFactor: UnitFactor;
  unitCode: string;
}

// The row's label. null = nothing to say: a service component, a row the
// coverage does not list (a closed order) or coverage not read (yet).
export function materialRowReadiness(row: MaterialRowLike, material: CoverageMaterial | null): Readiness | null {
  const planned = Number(row.quantityPlanned);
  // Everything drawn: the coverage no longer lists the row (it covers what is
  // left), so this is read off the row itself.
  if (planned > 0 && Number(row.quantityConsumed) >= planned) return { kind: "consumed", tone: "ok", label: "Förbrukat" };
  if (!material || material.articleType === "service") return null;
  if (material.uncovered > 0) {
    // Coverage counts in the component's base unit; the row shows its own.
    const missing = formatQuantity(toUnitQuantity(material.uncovered, row.unitFactor));
    return { kind: "missing", tone: "bad", label: `Saknas ${missing} ${row.unitCode}` };
  }
  if (material.allocations.some((a) => a.late)) return { kind: "late", tone: "late", label: "Sent" };
  const orders = material.allocations.filter((a) => a.kind !== "stock");
  if (orders.length === 0) return { kind: "stock", tone: "ok", label: "I lager" };
  if (orders.some((a) => a.undated || a.readyDate === null)) return { kind: "undated", tone: "wait", label: "Datum saknas" };
  const last = orders.map((a) => a.readyDate as string).sort().at(-1) as string;
  return { kind: "coming", tone: "wait", label: `Kommer ${shortDate(last)}` };
}

// The Material group's summary — the worst row decides the colour. null when
// no row has a label (no coverage, only services, a closed order).
export function materialSummary(rows: readonly (Readiness | null)[]): ReadinessSummary | null {
  const known = rows.filter((r): r is Readiness => r !== null);
  if (known.length === 0) return null;
  const total = known.length;
  const count = (tone: ReadinessTone) => known.filter((r) => r.tone === tone).length;
  if (count("bad") > 0) return { tone: "bad", text: `${count("bad")} av ${total} saknas` };
  if (count("late") > 0) return { tone: "late", text: `${count("late")} av ${total} kommer sent` };
  if (count("wait") > 0) return { tone: "wait", text: `${count("ok")} av ${total} finns · ${count("wait")} kommer` };
  if (known.every((r) => r.kind === "consumed")) return { tone: "ok", text: "Allt material förbrukat" };
  return { tone: "ok", text: "Allt material finns" };
}

// The Operationer group's summary: green when every operation is done, blue
// once one is, no colour before that.
export function operationsSummary(operations: readonly { status: string }[]): ReadinessSummary | null {
  if (operations.length === 0) return null;
  const done = operations.filter((o) => o.status === "done").length;
  return {
    tone: done === operations.length ? "ok" : done > 0 ? "wait" : null,
    text: `${done} av ${operations.length} klara`,
  };
}

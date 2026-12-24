import { round2 } from "@navet/shared";

// Stycklistan på ritningen — the values in its cells. Pure.

const MAX_QUANTITY = 9_999_999;

// The ways a drawing says "pieces".
const PIECE_UNITS = new Set(["st", "stk", "styck", "stycken", "pc", "pcs", "ea", "each", "stück", "x"]);

export interface BomQuantity {
  quantity: number;
  // The unit as printed, lower case; null = none printed. "st" for every
  // way of saying pieces.
  unit: string | null;
}

// "2", "2 st", "2x", "x2", "1,5 m", "1 250". A dash, "AR" (as required) or
// any other text is null: the quantity is then left for the user.
export function parseBomQuantity(raw: string): BomQuantity | null {
  const text = raw.replace(/\u00a0/g, " ").trim().toLowerCase();
  const match = /^(?:x ?)?(\d{1,3}(?: \d{3})+|\d+)(?:[.,](\d+))? ?([a-zåäöü]{0,8})\.?$/u.exec(text);
  if (!match) return null;
  const quantity = Number(`${match[1]!.replace(/ /g, "")}.${match[2] ?? "0"}`);
  if (!(quantity > 0) || quantity > MAX_QUANTITY) return null;
  const unit = match[3]!;
  return { quantity, unit: unit === "" ? null : PIECE_UNITS.has(unit) ? "st" : unit };
}

// The unit column's text, in the same form.
export function parseBomUnit(raw: string): string | null {
  const text = raw.trim().toLowerCase().replace(/\.$/, "");
  if (!/^[a-zåäöü0-9²³]{1,10}$/u.test(text)) return null;
  return PIECE_UNITS.has(text) ? "st" : text;
}

const LENGTH_IN_MM: Record<string, number> = { "": 1, mm: 1, cm: 10, dm: 100, m: 1000 };

// The length column in millimetres (a drawing's lengths are, unless it says
// otherwise): "1250", "1 250 mm", "L=1250", "1,25 m".
export function parseLengthMm(raw: string): number | null {
  const text = raw.replace(/\u00a0/g, " ").trim().toLowerCase().replace(/^l ?= ?/, "");
  const match = /^(\d{1,3}(?: \d{3})+|\d+)(?:[.,](\d+))? ?(mm|cm|dm|m)?$/.exec(text);
  if (!match) return null;
  const mm = Number(`${match[1]!.replace(/ /g, "")}.${match[2] ?? "0"}`) * LENGTH_IN_MM[match[3] ?? ""]!;
  return mm > 0 && mm <= 1_000_000 ? round2(mm) : null;
}

// A cell's text: one line, a lone dash is empty, cut at `max`.
export function cellText(raw: string, max: number): string | null {
  const text = raw.replace(/\s+/g, " ").trim();
  return text === "" || /^[-–—.]+$/.test(text) ? null : text.slice(0, max).trim();
}

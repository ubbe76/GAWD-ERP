import { ALERT_DIGEST_ALWAYS_KINDS, type AlertKind } from "./alerts";

// The boxes under Ta med (Aviseringar, Daglig sammanställning via e-post).
// kinds is what the user has saved; null = every kind, also new ones.

export const alwaysInDigest = (kind: AlertKind): boolean => ALERT_DIGEST_ALWAYS_KINDS.includes(kind);

export const inDigest = (kind: AlertKind, kinds: readonly AlertKind[] | null): boolean =>
  alwaysInDigest(kind) || kinds === null || kinds.includes(kind);

// What to save when a box is clicked. visible = the boxes on the page.
export function toggledDigestKinds(kind: AlertKind, kinds: readonly AlertKind[] | null, visible: readonly AlertKind[]): AlertKind[] | null {
  const current = visible.filter((k) => inDigest(k, kinds));
  const next = current.includes(kind) ? current.filter((k) => k !== kind) : [...current, kind];
  return next.length === visible.length ? null : next;
}

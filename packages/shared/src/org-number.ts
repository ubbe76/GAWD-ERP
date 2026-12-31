import { isLuhnValid } from "./banking.js";

// Organisationsnummer: ten digits, the last a Luhn check digit. A sole
// trader's is the person's personnummer.

// Ten digits (a leading century — 16 for a legal person, 19/20 for a person —
// is dropped), null when it is anything else.
export function normalizeOrgNumber(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && (digits.startsWith("16") || digits.startsWith("19") || digits.startsWith("20"))) return digits.slice(2);
  return null;
}

export function isValidOrgNumber(digits: string): boolean {
  return /^\d{10}$/.test(digits) && isLuhnValid(digits);
}

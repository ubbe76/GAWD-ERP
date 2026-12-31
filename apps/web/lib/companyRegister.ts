// Företagsregistret (packages/shared/src/company-register.ts): SCB's answer
// and how it is held against what the card says.

export interface CompanyRegisterHit {
  registerId: string;
  orgNumber: string;
  name: string;
  address: string | null;
  postalCode: string | null;
  city: string | null;
  active: boolean;
}

export interface CompanyRegisterCompany extends CompanyRegisterHit {
  vatRegistered: boolean;
  vatNumber: string | null;
  fSkatt: boolean;
  warnings: string[];
}

export interface CompanyRegisterAnswer {
  orgNumber: string | null;
  numberError: string | null;
  configured: boolean;
  company: CompanyRegisterCompany | null;
  hits: CompanyRegisterHit[];
  more: boolean;
}

export interface PostalAddress {
  address: string | null;
  postalCode: string | null;
  city: string | null;
}

export type Comparison = "same" | "different" | "missing";

const words = (text: string) =>
  text
    .toLocaleLowerCase("sv")
    .replace(/\(publ\.?\)/g, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const LEGAL_FORMS: Record<string, string> = {
  ab: "ab",
  aktiebolag: "ab",
  aktiebolaget: "ab",
  hb: "hb",
  handelsbolag: "hb",
  handelsbolaget: "hb",
  kb: "kb",
  kommanditbolag: "kb",
  kommanditbolaget: "kb",
};

// "Aktiebolaget Exempel", "Exempel AB" and "EXEMPEL AKTIEBOLAG (publ)" are one
// name: case, punctuation and how and where the legal form is written do not
// count, the words' order does.
function nameKey(name: string): string {
  const all = words(name);
  const forms = all.flatMap((w) => LEGAL_FORMS[w] ?? []).sort();
  return `${all.filter((w) => !LEGAL_FORMS[w]).join(" ")}|${[...new Set(forms)].join(" ")}`;
}

export function compareNames(card: string | null, register: string): Comparison {
  if (!card?.trim()) return "missing";
  return nameKey(card) === nameKey(register) ? "same" : "different";
}

export function addressText(a: PostalAddress): string {
  return [a.address?.replace(/\s*\n\s*/g, ", "), [a.postalCode, a.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

const addressKey = (a: PostalAddress) =>
  `${words(a.address ?? "").join(" ")}|${(a.postalCode ?? "").replace(/\D/g, "")}|${words(a.city ?? "").join(" ")}`;

// Any of the card's addresses will do: SCB has the postal address, a customer
// card both a visiting address and an invoice address.
export function compareAddresses(card: PostalAddress[], register: PostalAddress): Comparison {
  const filled = card.filter((a) => addressText(a) !== "");
  if (filled.length === 0) return "missing";
  return filled.some((a) => addressKey(a) === addressKey(register)) ? "same" : "different";
}

// Organisations- and VAT-nummer: spaces, hyphens and case aside, and a leading
// century (16, 19, 20) on ten digits.
export function compareNumbers(card: string | null, register: string): Comparison {
  const key = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^(16|19|20)(?=\d{10}$)/, "");
  if (!card?.trim()) return "missing";
  return key(card) === key(register) ? "same" : "different";
}

export const COMPARISON_LABELS: Record<Comparison, string> = {
  same: "Stämmer",
  different: "Skiljer",
  missing: "Saknas på kortet",
};

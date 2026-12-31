import { z } from "zod";
import { isValidOrgNumber, normalizeOrgNumber, type CompanyRegisterCompany, type CompanyRegisterHit } from "@navet/shared";
import { fromCapitals } from "./capitals.js";

// Företagsregistret — how a search text is read and how SCB's answer becomes
// gawd's. Pure: no DB, no network.

export type CompanyQuery =
  | { kind: "name"; name: string }
  // registerIds: SCB's twelve-digit ids to try, in order.
  | { kind: "number"; orgNumber: string; registerIds: string[] }
  | { kind: "bad-number"; error: string };

const formatOrgNumber = (digits: string) => `${digits.slice(0, 6)}-${digits.slice(6)}`;

export const NUMBER_ERRORS = {
  length: "Ett organisationsnummer har tio siffror.",
  checkDigit: "Kontrollsiffran stämmer inte. Kontrollera att numret är rätt avskrivet.",
} as const;

// Six digits or more and nothing else but spaces, hyphens and a plus is a
// number; a Swedish VAT number (SE…01) is its organisationsnummer. Anything
// else is a name.
export function parseCompanyQuery(text: string): CompanyQuery {
  const compact = text.replace(/[\s.-]/g, "");
  const vat = /^SE(\d{10})01$/i.exec(compact)?.[1];
  const digits = vat ?? compact.replace(/\+/g, "");
  if (!vat && (!/^[\d+]+$/.test(compact) || digits.length < 6)) return { kind: "name", name: text.trim() };
  const orgNumber = normalizeOrgNumber(digits);
  if (orgNumber === null) return { kind: "bad-number", error: NUMBER_ERRORS.length };
  if (!isValidOrgNumber(orgNumber)) return { kind: "bad-number", error: NUMBER_ERRORS.checkDigit };
  // The third digit is at least 2 in every legal person's number; below that
  // it is a month, so a personnummer whose century may not be written.
  const registerIds =
    digits.length === 12 ? [digits] : orgNumber[2]! >= "2" ? [`16${orgNumber}`] : [`19${orgNumber}`, `20${orgNumber}`];
  return { kind: "number", orgNumber: formatOrgNumber(orgNumber), registerIds };
}

// A name SCB can be asked for: two letters or digits at least. The name is a
// path segment, and "..", which URLs resolve, would ask for the whole register.
export function isSearchableName(name: string): boolean {
  return (name.match(/[\p{L}\p{N}]/gu) ?? []).length >= 2;
}

const LEGAL_FORMS: { short: string; last: string; first: string }[] = [
  { short: "AB", last: "Aktiebolag", first: "Aktiebolaget" },
  { short: "HB", last: "Handelsbolag", first: "Handelsbolaget" },
  { short: "KB", last: "Kommanditbolag", first: "Kommanditbolaget" },
];

// SCB matches how the registered name begins, letter for letter, so "Exempel
// AB" does not find "Exempel Aktiebolag". Both spellings are asked for, and
// the name without its legal form (`wider`) only when neither is there.
export function nameVariants(name: string): { spellings: string[]; wider: string | null } {
  const plain = name.replace(/\s*\(publ\.?\)\s*$/i, "").replace(/\s+/g, " ").trim();
  for (const { short, last, first } of LEGAL_FORMS) {
    const ending = new RegExp(`^(.+) (?:${short}|${last})$`, "i").exec(plain)?.[1];
    if (ending) return { spellings: [`${ending} ${short}`, `${ending} ${last}`], wider: isSearchableName(ending) ? ending : null };
    const beginning = new RegExp(`^(?:${short}|${first}) (.+)$`, "i").exec(plain)?.[1];
    if (beginning) return { spellings: [`${short} ${beginning}`, `${first} ${beginning}`], wider: isSearchableName(beginning) ? beginning : null };
  }
  return { spellings: [plain], wider: null };
}

// Codes come as numbers or text (SCB's own documents disagree), and an empty
// text means none.
const code = z.union([z.string(), z.number()]).nullish().transform((v) => String(v ?? "").trim());
const text = z.string().nullish().transform((v) => (v ?? "").replace(/\s+/g, " ").trim() || null);

const hitSchema = z.object({
  peOrgNr: z.string().regex(/^\d{12}$/),
  namn: z.string().trim().min(1),
  postAdress: z.object({ gatuAdress: text, coAdress: text, postNr: text, postOrt: text }).nullish(),
  ftgStat: code,
});
const companySchema = hitSchema.extend({ momsStat: code, fSkattStat: code, bolStat: code });
export const hitListSchema = z.object({
  jes: z.array(hitSchema),
  pagination: z.object({ hasMore: z.boolean().nullish() }).nullish(),
});

// BolStat, SCB:s variabelbeskrivning 2026-10-09. Left out: 0 (normalläge) and
// the codes that say an earlier state is over (ackord 12–13, konkurs upphävd
// 24, likvidation upphör 34–35, ombildning förfallen 78, rekonstruktion 81–82,
// resolution 86–87).
const BOLAGSVERKET_STATES: Record<string, string> = {
  "11": "Ackordsförhandling är inledd.",
  "20": "Företaget är i konkurs.",
  "21": "Konkursen är avslutad.",
  "22": "Konkursen är avslutad med överskott.",
  "31": "Likvidationen är avslutad.",
  "32": "Företaget är i likvidation.",
  "33": "Företaget är i likvidation.",
  "40": "En fusion är inledd.",
  "41": "Företaget är upplöst genom fusion.",
  "45": "En fusion är tillåten.",
  "49": "En fusion pågår.",
  "75": "Företaget ska ombildas.",
  "76": "Företaget har tillstånd till ombildning.",
  "80": "Företagsrekonstruktion är inledd.",
  "85": "Resolution är inledd.",
  "90": "En delning pågår.",
  "91": "Företaget är upplöst genom delning.",
  "99": "Företaget håller på att övertas av ett annat bolag.",
};
const DISSOLVED = new Set(["36", "37", "50", "51", "52", "53", "54", "60", "61", "62", "63", "64", "70", "71", "73", "74", "77"]);

function warningsFor(company: z.output<typeof companySchema>): string[] {
  const warnings: string[] = [];
  const state = DISSOLVED.has(company.bolStat) ? "Företaget är avregistrerat hos Bolagsverket." : BOLAGSVERKET_STATES[company.bolStat];
  if (state) warnings.push(state);
  if (company.ftgStat !== "1") {
    warnings.push("Företaget är inte verksamt: det är varken registrerat för moms, F-skatt eller som arbetsgivare.");
  }
  return warnings;
}

// 1 = registered, 3 = registered through a representative.
const isVatRegistered = (momsStat: string) => momsStat === "1" || momsStat === "3";

export function toHit(raw: z.output<typeof hitSchema>): CompanyRegisterHit {
  const post = raw.postAdress;
  const postalCode = post?.postNr ?? null;
  return {
    registerId: raw.peOrgNr,
    orgNumber: formatOrgNumber(raw.peOrgNr.slice(2)),
    name: fromCapitals(raw.namn.replace(/\s+/g, " ")),
    address: [post?.coAdress, post?.gatuAdress].flatMap((line) => (line ? [fromCapitals(line)] : [])).join("\n") || null,
    postalCode: postalCode && /^\d{5}$/.test(postalCode) ? `${postalCode.slice(0, 3)} ${postalCode.slice(3)}` : postalCode,
    city: post?.postOrt ? fromCapitals(post.postOrt) : null,
    active: raw.ftgStat === "1",
  };
}

export function toCompany(answer: unknown): CompanyRegisterCompany | null {
  const parsed = companySchema.safeParse(answer);
  if (!parsed.success) return null;
  const vatRegistered = isVatRegistered(parsed.data.momsStat);
  return {
    ...toHit(parsed.data),
    vatRegistered,
    vatNumber: vatRegistered ? `SE${parsed.data.peOrgNr.slice(2)}01` : null,
    fSkatt: parsed.data.fSkattStat === "1",
    warnings: warningsFor(parsed.data),
  };
}

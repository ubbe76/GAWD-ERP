import { z } from "zod";

// Företagsregistret: a lookup in SCB:s allmänna företagsregister, by name or
// organisationsnummer. Nothing of the answer is stored.

export const companyRegisterSearchSchema = z.object({ q: z.string().trim().min(2).max(200) });
// registerId of a hit.
export const companyRegisterCompanySchema = z.object({ number: z.string().regex(/^\d{12}$/) });

// "" keeps the stored key (the form never sees it), null removes it.
export const updateCompanyRegisterSettingsSchema = z.object({ apiKey: z.string().trim().max(200).nullable() }).strict();
export type UpdateCompanyRegisterSettingsInput = z.infer<typeof updateCompanyRegisterSettingsSchema>;

export interface CompanyRegisterSettingsView {
  apiKeySet: boolean;
}

export interface CompanyRegisterHit {
  // SCB's twelve digits: 16 + organisationsnummer, or a sole trader's
  // personnummer with its century. The key of the one-company lookup.
  registerId: string;
  // NNNNNN-NNNN.
  orgNumber: string;
  name: string;
  // Postadress (c/o and street on their own lines).
  address: string | null;
  postalCode: string | null;
  city: string | null;
  // Registered for VAT, F-skatt or as an employer (SCB's "verksamt").
  active: boolean;
}

export interface CompanyRegisterCompany extends CompanyRegisterHit {
  vatRegistered: boolean;
  // SE + the organisationsnummer + 01, only for a VAT-registered company.
  vatNumber: string | null;
  fSkatt: boolean;
  // What to look at before doing business, in Swedish: konkurs, likvidation,
  // avregistrerat, inte verksamt. Moms and F-skatt are facts, not warnings:
  // a customer needs neither.
  warnings: string[];
}

export interface CompanyRegisterAnswer {
  // The searched organisationsnummer (NNNNNN-NNNN), null for a name search.
  orgNumber: string | null;
  // Why the number cannot be right (length, check digit) — then nothing was
  // looked up.
  numberError: string | null;
  // false = no API key saved; only the number itself was checked.
  configured: boolean;
  company: CompanyRegisterCompany | null;
  hits: CompanyRegisterHit[];
  // There are more names than were fetched.
  more: boolean;
}

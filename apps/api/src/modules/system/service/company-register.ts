import type { Db } from "@navet/db";
import type {
  CompanyRegisterAnswer,
  CompanyRegisterCompany,
  CompanyRegisterHit,
  CompanyRegisterSettingsView,
  UpdateCompanyRegisterSettingsInput,
} from "@navet/shared";
import type { AuditWriter } from "../repository/audit.repository.js";
import { COMPANY_REGISTER_KEY, readCompanyRegisterKey, writeCompanyRegisterKey } from "../repository/company-register.js";
import { hitListSchema, isSearchableName, nameVariants, parseCompanyQuery, toCompany, toHit } from "./company-register-answer.js";
import { OLD_COPY } from "./old-copy.js";

// Företagsregistret — the only file that calls SCB:s allmänna företagsregister
// (https://apiafr.scb.se/openapi.json, free, a personal key, five calls a
// second, updated nightly around 04:00). The searched text is all that leaves
// gawd, and only when someone presses Sök.

export const SCB_BASE_URL = "https://apiafr.scb.se/v1";
const TIMEOUT_MS = 10_000;
const NAME_LIMIT = 50;

export const COMPANY_REGISTER_MESSAGES = {
  unavailable: "SCB:s företagsregister svarar inte just nu. Försök igen om en stund.",
  "rate-limited": "SCB:s företagsregister tar inte emot fler sökningar just nu. Försök igen om en stund.",
  unauthorized: "SCB godkände inte API-nyckeln. En administratör kan byta den under System → Företagsregistret.",
  unexpected: "SCB:s företagsregister gav ett oväntat svar. Försök igen om en stund.",
} as const;
export type CompanyRegisterFailure = keyof typeof COMPANY_REGISTER_MESSAGES;

// 502 company-register-unavailable, or 409 for a key SCB refused.
export class CompanyRegisterUnavailableError extends Error {
  constructor(public reason: CompanyRegisterFailure) {
    super(COMPANY_REGISTER_MESSAGES[reason]);
    this.name = "CompanyRegisterUnavailableError";
  }
}

export interface CompanyRegisterServiceDeps {
  db: Db;
  audit?: AuditWriter;
  // Injected by every test — the suite must never call SCB.
  fetch?: typeof fetch;
  timeoutMs?: number;
  log?: (entry: { status: number; detail: string }) => void;
}

export function createCompanyRegisterService(deps: CompanyRegisterServiceDeps) {
  const { db } = deps;
  const audit: AuditWriter = deps.audit ?? { log: async () => {} };
  // Call-time lookup of the global, so the test setup's guard applies.
  const doFetch: typeof fetch = deps.fetch ?? ((input, init) => globalThis.fetch(input, init));
  // The path is never logged: it holds the searched name or number, which for
  // a sole trader is a personnummer. Nor err.message, which can echo a header.
  const log = deps.log ?? ((entry) => console.warn("SCB:s företagsregister request failed", entry));

  function fail(reason: CompanyRegisterFailure, status: number, detail: string): never {
    log({ status, detail });
    throw new CompanyRegisterUnavailableError(reason);
  }

  // null = 404, no such company.
  async function get(path: string, apiKey: string): Promise<unknown> {
    // An old copy has no way out: a call would only wait for the timeout.
    if (OLD_COPY) throw new CompanyRegisterUnavailableError("unavailable");
    let res: Response;
    let text: string;
    try {
      res = await doFetch(`${SCB_BASE_URL}${path}`, {
        headers: { "X-API-Key": apiKey, Accept: "application/json" },
        // A redirect would carry the key along to another host.
        redirect: "error",
        signal: AbortSignal.timeout(deps.timeoutMs ?? TIMEOUT_MS),
      });
      text = await res.text();
    } catch (err) {
      const e = (err ?? {}) as { name?: unknown; cause?: { code?: unknown } | null };
      return fail("unavailable", 0, [e.name, e.cause?.code].filter((v) => typeof v === "string").join(" "));
    }
    if (res.status === 404) return null;
    if (res.status === 401 || res.status === 403) return fail("unauthorized", res.status, "key refused");
    if (res.status === 429) return fail("rate-limited", res.status, "too many requests");
    if (res.status >= 500) return fail("unavailable", res.status, "server error");
    if (!res.ok) return fail("unexpected", res.status, "refused");
    try {
      return JSON.parse(text);
    } catch {
      return fail("unexpected", res.status, "not JSON");
    }
  }

  async function company(registerId: string, apiKey: string): Promise<CompanyRegisterCompany | null> {
    const answer = await get(`/juridiskaenheter/${registerId}/full`, apiKey);
    return answer === null ? null : (toCompany(answer) ?? fail("unexpected", 200, "unknown company form"));
  }

  async function companiesNamed(name: string, apiKey: string): Promise<{ hits: CompanyRegisterHit[]; more: boolean }> {
    const list = await get(`/juridiskaenheter/namn/${encodeURIComponent(name)}?limit=${NAME_LIMIT}`, apiKey);
    if (list === null) return { hits: [], more: false };
    const parsed = hitListSchema.safeParse(list);
    if (!parsed.success) return fail("unexpected", 200, "unknown list form");
    return { hits: parsed.data.jes.map(toHit), more: parsed.data.pagination?.hasMore ?? false };
  }

  const service = {
    async search(text: string): Promise<CompanyRegisterAnswer> {
      const query = parseCompanyQuery(text);
      const apiKey = await readCompanyRegisterKey(db);
      const answer: CompanyRegisterAnswer = {
        orgNumber: query.kind === "number" ? query.orgNumber : null,
        numberError: query.kind === "bad-number" ? query.error : null,
        configured: apiKey !== null,
        company: null,
        hits: [],
        more: false,
      };
      if (apiKey === null || query.kind === "bad-number") return answer;
      if (query.kind === "number") {
        for (const registerId of query.registerIds) {
          answer.company = await company(registerId, apiKey);
          if (answer.company) break;
        }
        return answer;
      }
      if (!isSearchableName(query.name)) return answer;
      const { spellings, wider } = nameVariants(query.name);
      let lists = await Promise.all(spellings.map((name) => companiesNamed(name, apiKey)));
      if (wider && lists.every((list) => list.hits.length === 0)) lists = [await companiesNamed(wider, apiKey)];
      // Companies still in business first, then by name.
      answer.hits = lists
        .flatMap((list) => list.hits)
        .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "sv"));
      answer.more = lists.some((list) => list.more);
      return answer;
    },

    // One company of a name search. null = not there (any more).
    async getCompany(registerId: string): Promise<CompanyRegisterCompany | null> {
      const apiKey = await readCompanyRegisterKey(db);
      return apiKey === null ? null : company(registerId, apiKey);
    },

    async viewSettings(): Promise<CompanyRegisterSettingsView> {
      return { apiKeySet: (await readCompanyRegisterKey(db)) !== null };
    },

    // The audit trail records the setting's name, never its value.
    async updateSettings(input: UpdateCompanyRegisterSettingsInput, userId: string | null): Promise<CompanyRegisterSettingsView> {
      if (input.apiKey !== "") {
        await writeCompanyRegisterKey(db, input.apiKey);
        await audit.log({
          entityType: "company_register_settings",
          entityId: null,
          action: "updated",
          detail: { keys: [COMPANY_REGISTER_KEY] },
          userId,
        });
      }
      return service.viewSettings();
    },
  };
  return service;
}

export type CompanyRegisterService = ReturnType<typeof createCompanyRegisterService>;

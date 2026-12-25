import type Anthropic from "@anthropic-ai/sdk";
import { INVOICE_SCAN_AI_LATEST, INVOICE_SCAN_AI_TESTED, type InvoiceScanAiLine, type InvoiceScanAiModel } from "@navet/shared";
import { InvoiceInterpreterError } from "./invoice-interpreter.js";

// Senaste Opus/Sonnet/Haiku (2026-12-24): which model a call goes to. A model
// ID is a pinned version and there is no alias for the newest, so the newest
// is looked up in Anthropic's model list — and since a new model may refuse a
// request the older ones took, the versions Nav is tested with stand behind it.

export type ModelInfo = Pick<Anthropic.ModelInfo, "id" | "line" | "lifecycle" | "capabilities">;

export function lineOfSetting(setting: InvoiceScanAiModel): InvoiceScanAiLine | null {
  return setting in INVOICE_SCAN_AI_LATEST ? INVOICE_SCAN_AI_LATEST[setting as keyof typeof INVOICE_SCAN_AI_LATEST] : null;
}

// The list has the newest first. Only a model open to everyone that reads
// both PDF and photos and answers in a fixed format will do.
export function newestModel(models: readonly ModelInfo[], line: InvoiceScanAiLine): string | null {
  const usable = models.find(
    (m) =>
      m.line === line &&
      m.lifecycle === "active" &&
      m.capabilities?.pdf_input?.supported === true &&
      m.capabilities.image_input?.supported === true &&
      m.capabilities.structured_outputs?.supported === true
  );
  return usable?.id ?? null;
}

// The models to try, in order. A chosen version stands alone.
export function modelCandidates(setting: InvoiceScanAiModel, models: readonly ModelInfo[], refused: ReadonlySet<string> = new Set()): string[] {
  const line = lineOfSetting(setting);
  if (line === null) return [setting];
  const newest = newestModel(models, line);
  const all = [...new Set([...(newest ? [newest] : []), ...INVOICE_SCAN_AI_TESTED[line]])];
  const open = all.filter((id) => !refused.has(id));
  return open.length > 0 ? open : all;
}

const isTested = (id: string) => Object.values(INVOICE_SCAN_AI_TESTED).some((ids) => (ids as readonly string[]).includes(id));

// The model turned the request down: the key can't use it, or it doesn't take
// the call as Nav makes it (Opus 5.6 answers 400 to an account without data
// retention).
const refusedRequest = (err: unknown) =>
  err instanceof InvoiceInterpreterError && (err.kind === "model_unavailable" || err.kind === "bad_request");

// Whether the next model is worth a try. An unreadable answer counts only from
// a model Nav is not tested with. A wrong key, an overload, a refusal to read
// the file or a too long answer would be the same with the next one.
export function tryNextModel(err: unknown, model: string): boolean {
  return refusedRequest(err) || (err instanceof InvoiceInterpreterError && err.kind === "invalid_response" && !isTested(model));
}

export const MODEL_LIST_TTL_MS = 6 * 60 * 60 * 1000;

// The model list per API key, kept in memory, and the models that turned a
// request down since it was read. One per key: the companies in an
// installation share the directory and may have a key each.
export function createModelDirectory(now: () => number = Date.now) {
  const lists = new Map<string, { readAt: number; models: ModelInfo[]; refused: Set<string> }>();
  const isOld = (list: { readAt: number }) => now() - list.readAt >= MODEL_LIST_TTL_MS;

  return {
    // `list` is asked at most every sixth hour. Without an answer the list
    // read before stands, else the tested models, and the next call asks again.
    async candidates(setting: InvoiceScanAiModel, apiKey: string, list: () => Promise<ModelInfo[]>): Promise<string[]> {
      if (lineOfSetting(setting) === null) return [setting];
      let known = lists.get(apiKey);
      if (!known || isOld(known)) {
        try {
          known = { readAt: now(), models: await list(), refused: new Set() };
          // A key that was replaced leaves nothing behind.
          if (!lists.has(apiKey)) for (const [key, other] of lists) if (isOld(other)) lists.delete(key);
          lists.set(apiKey, known);
        } catch {
          if (!known) return modelCandidates(setting, []);
        }
      }
      return modelCandidates(setting, known.models, known.refused);
    },

    // Runs `call` on the candidates in order. A model that turned the request
    // down is skipped from then on, but only when a later one took the same
    // request — otherwise it was the file.
    async run<T>(candidates: readonly string[], apiKey: string, call: (model: string) => Promise<T>): Promise<T> {
      const refused: string[] = [];
      for (const [index, model] of candidates.entries()) {
        try {
          const answer = await call(model);
          for (const id of refused) lists.get(apiKey)?.refused.add(id);
          return answer;
        } catch (err) {
          if (index === candidates.length - 1 || !tryNextModel(err, model)) throw err;
          if (refusedRequest(err)) refused.push(model);
        }
      }
      throw new InvoiceInterpreterError("model_unavailable");
    },
  };
}

export type ModelDirectory = ReturnType<typeof createModelDirectory>;

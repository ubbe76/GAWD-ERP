import { describe, expect, it } from "vitest";
import { INVOICE_SCAN_AI_LATEST, INVOICE_SCAN_AI_MODELS, INVOICE_SCAN_AI_TESTED, type InvoiceScanAiModel } from "@navet/shared";
import { createClaudeInterpreter } from "../src/modules/purchase/service/invoice-scan/claude-interpreter.js";
import {
  createModelDirectory,
  MODEL_LIST_TTL_MS,
  modelCandidates,
  newestModel,
  tryNextModel,
  type ModelInfo,
} from "../src/modules/purchase/service/invoice-scan/claude-models.js";
import { InvoiceInterpreterError, type InvoiceInterpreterErrorKind } from "../src/modules/purchase/service/invoice-scan/invoice-interpreter.js";
import {
  aiModelName,
  INVOICE_SCAN_AI_LATEST_LABELS,
  INVOICE_SCAN_AI_VERSIONS,
  interpretedByText,
} from "../../web/lib/invoiceScan.js";

// Senaste Opus/Sonnet/Haiku: which model a call goes to, the reserve behind it
// and the second try after schema_enforcement_failed — against a fake fetch
// that plays both the model list and the calls. Never the network.

const yes = { supported: true };
const no = { supported: false };
function model(id: string, line: string, over: { lifecycle?: string; pdf?: boolean; image?: boolean; format?: boolean } = {}) {
  return {
    type: "model",
    id,
    line,
    display_name: id,
    lifecycle: over.lifecycle ?? "active",
    created_at: "2026-12-01T00:00:00Z",
    capabilities: {
      pdf_input: over.pdf === false ? no : yes,
      image_input: over.image === false ? no : yes,
      structured_outputs: over.format === false ? no : yes,
    },
  };
}
const infos = (...models: ReturnType<typeof model>[]) => models as unknown as ModelInfo[];

// Newest first, as the API sends it. 6.0 is made up: a model Nav has never seen.
const LIST = [
  model("claude-opus-6-0", "opus"),
  model("claude-sonnet-5-6", "sonnet"),
  model("claude-opus-5-6", "opus"),
  model("claude-haiku-5-5", "haiku"),
  model("claude-opus-5-5", "opus"),
  model("claude-sonnet-5-5", "sonnet"),
];

describe("newestModel and modelCandidates", () => {
  it("takes the first of the line that is open to all and reads PDF, photo and a fixed format", () => {
    expect(newestModel(infos(...LIST), "opus")).toBe("claude-opus-6-0");
    expect(newestModel(infos(...LIST), "haiku")).toBe("claude-haiku-5-5");
    for (const over of [{ lifecycle: "deprecated" }, { lifecycle: "retired" }, { pdf: false }, { image: false }, { format: false }]) {
      expect(newestModel(infos(model("claude-opus-6-0", "opus", over), ...LIST.slice(1)), "opus")).toBe("claude-opus-5-6");
    }
    const unknown = { ...model("claude-opus-6-0", "opus"), capabilities: null } as unknown as ModelInfo;
    expect(newestModel([unknown], "opus")).toBeNull();
    expect(newestModel([], "opus")).toBeNull();
  });

  it("puts the tested versions behind the newest, and a chosen version alone", () => {
    expect(modelCandidates("latest-opus", infos(...LIST))).toEqual(["claude-opus-6-0", "claude-opus-5-6", "claude-opus-5-5"]);
    expect(modelCandidates("latest-sonnet", infos(...LIST))).toEqual(["claude-sonnet-5-6", "claude-sonnet-5-5"]);
    expect(modelCandidates("latest-opus", [])).toEqual(["claude-opus-5-6", "claude-opus-5-5"]);
    expect(modelCandidates("claude-opus-5-5", infos(...LIST))).toEqual(["claude-opus-5-5"]);
    expect(modelCandidates("latest-opus", infos(...LIST), new Set(["claude-opus-6-0"]))).toEqual(["claude-opus-5-6", "claude-opus-5-5"]);
    // Every one refused before: all of them again, never none.
    expect(modelCandidates("latest-haiku", infos(...LIST), new Set(["claude-haiku-5-5"]))).toEqual(["claude-haiku-5-5"]);
  });

  it("goes on only when the model, not the call, was the reason", () => {
    const next = (kind: InvoiceInterpreterErrorKind, id: string) => tryNextModel(new InvoiceInterpreterError(kind), id);
    for (const id of ["claude-opus-6-0", "claude-opus-5-6"]) {
      expect(next("model_unavailable", id)).toBe(true);
      expect(next("bad_request", id)).toBe(true);
      for (const kind of ["unauthorized", "rate_limited", "unavailable", "refusal", "truncated", "unexpected"] as const) expect(next(kind, id)).toBe(false);
    }
    expect(next("invalid_response", "claude-opus-6-0")).toBe(true);
    expect(next("invalid_response", "claude-opus-5-6")).toBe(false);
    expect(tryNextModel(new Error("x"), "claude-opus-6-0")).toBe(false);
  });
});

describe("the calls", () => {
  const file = { contentType: "application/pdf" as const, data: Buffer.from("%PDF-1.7 test") };
  const ROWS = JSON.stringify({
    rows: [{ position: "1", articleNumber: "7001", name: "Del", quantity: 2, unit: "st", lengthMm: 0, material: "", confidence: "high" }],
  });
  type Answer = { status: number } | { stop: string; text?: string; by?: string };
  const ok: Answer = { stop: "end_turn" };

  // `answers` per model, one per call (the last one repeats). `list` null = the
  // model list can't be read.
  function api(answers: Record<string, Answer[]>, list: unknown[] | null = LIST) {
    const calls: string[] = [];
    const bodies: Record<string, unknown>[] = [];
    let lists = 0;
    const state = { list };
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "request-id": "req_test" } });
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/v1/models")) {
        lists += 1;
        if (state.list === null) return json(500, { type: "error", error: { type: "api_error", message: "down" } });
        return json(200, { data: state.list, has_more: false, first_id: null, last_id: null });
      }
      const body = JSON.parse(String(init?.body)) as { model: string };
      const earlier = calls.filter((id) => id === body.model).length;
      calls.push(body.model);
      bodies.push(body as unknown as Record<string, unknown>);
      const own = answers[body.model] ?? [ok];
      const answer = own[Math.min(earlier, own.length - 1)]!;
      if ("status" in answer) return json(answer.status, { type: "error", error: { type: "invalid_request_error", message: "no" } });
      return json(200, {
        id: "msg",
        type: "message",
        role: "assistant",
        model: answer.by ?? body.model,
        content: [{ type: "text", text: answer.text ?? ROWS }],
        stop_reason: answer.stop,
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      });
    }) as typeof fetch;
    return { fetchImpl, calls, bodies, state, lists: () => lists };
  }

  function interpreter(fake: ReturnType<typeof api>, setting: InvoiceScanAiModel, directory = createModelDirectory(), apiKey = "sk-test") {
    return createClaudeInterpreter({ apiKey, model: setting }, { fetch: fake.fetchImpl, directory });
  }

  it("sends Senaste Opus to the newest model and says which it was", async () => {
    const fake = api({});
    expect(await interpreter(fake, "latest-opus").interpretDrawingBom(file)).toMatchObject({ model: "claude-opus-6-0", truncated: false, rows: [{ articleNumber: "7001" }] });
    expect(fake.calls).toEqual(["claude-opus-6-0"]);
    expect(await interpreter(fake, "latest-opus").testConnection()).toBe("claude-opus-6-0");
  });

  it("never asks for the list, or another model, for a chosen version", async () => {
    const fake = api({ "claude-opus-5-6": [{ status: 400 }] });
    await expect(interpreter(fake, "claude-opus-5-6").interpretDrawingBom(file)).rejects.toMatchObject({ kind: "bad_request" });
    expect(fake.calls).toEqual(["claude-opus-5-6"]);
    expect(fake.lists()).toBe(0);
  });

  it("leaves the refusal fallback out for Senaste Haiku", async () => {
    const fake = api({});
    await interpreter(fake, "latest-haiku").interpretDrawingBom(file);
    await interpreter(fake, "latest-sonnet").interpretDrawingBom(file);
    expect(fake.bodies[0]).not.toHaveProperty("fallbacks");
    expect(fake.bodies[1]).toMatchObject({ model: "claude-sonnet-5-6", fallbacks: "default" });
  });

  it("names the model that answered when Anthropic changed it after a refusal", async () => {
    const fake = api({ "claude-opus-6-0": [{ stop: "end_turn", by: "claude-opus-5-5" }] });
    expect((await interpreter(fake, "latest-opus").interpretDrawingBom(file)).model).toBe("claude-opus-5-5");
  });

  it("falls back to the tested models when the newest turns the call down, and skips it until the list is read again", async () => {
    let now = 0;
    const directory = createModelDirectory(() => now);
    const fake = api({ "claude-opus-6-0": [{ status: 400 }], "claude-opus-5-6": [{ status: 404 }] });
    expect((await interpreter(fake, "latest-opus", directory).interpretDrawingBom(file)).model).toBe("claude-opus-5-5");
    expect(fake.calls).toEqual(["claude-opus-6-0", "claude-opus-5-6", "claude-opus-5-5"]);
    await interpreter(fake, "latest-opus", directory).interpretDrawingBom(file);
    expect(fake.calls.slice(3)).toEqual(["claude-opus-5-5"]);
    expect(fake.lists()).toBe(1);

    now = MODEL_LIST_TTL_MS;
    await interpreter(fake, "latest-opus", directory).interpretDrawingBom(file);
    expect(fake.lists()).toBe(2);
    expect(fake.calls.slice(4)).toEqual(["claude-opus-6-0", "claude-opus-5-6", "claude-opus-5-5"]);
  });

  it("does not hold a file every model turned down against them", async () => {
    const directory = createModelDirectory();
    const fake = api({ "claude-sonnet-5-6": [{ status: 400 }, ok], "claude-sonnet-5-5": [{ status: 400 }] });
    await expect(interpreter(fake, "latest-sonnet", directory).interpretDrawingBom(file)).rejects.toMatchObject({ kind: "bad_request" });
    expect((await interpreter(fake, "latest-sonnet", directory).interpretDrawingBom(file)).model).toBe("claude-sonnet-5-6");
  });

  it("does not try another model after a wrong key", async () => {
    const fake = api({ "claude-opus-6-0": [{ status: 401 }] });
    await expect(interpreter(fake, "latest-opus").interpretDrawingBom(file)).rejects.toMatchObject({ kind: "unauthorized" });
    expect(fake.calls).toEqual(["claude-opus-6-0"]);
  });

  it("uses the tested models while the list can't be read, and asks again the next time", async () => {
    const directory = createModelDirectory();
    const fake = api({}, null);
    expect((await interpreter(fake, "latest-opus", directory).interpretDrawingBom(file)).model).toBe("claude-opus-5-6");
    expect(fake.lists()).toBe(1);
    fake.state.list = LIST;
    expect((await interpreter(fake, "latest-opus", directory).interpretDrawingBom(file)).model).toBe("claude-opus-6-0");
  });

  it("keeps the list it has when a later reading fails, but never another key's", async () => {
    let now = 0;
    const directory = createModelDirectory(() => now);
    const fake = api({});
    await interpreter(fake, "latest-opus", directory).interpretDrawingBom(file);
    now = MODEL_LIST_TTL_MS;
    fake.state.list = null;
    expect((await interpreter(fake, "latest-opus", directory).interpretDrawingBom(file)).model).toBe("claude-opus-6-0");
    expect((await interpreter(fake, "latest-opus", directory, "sk-other").interpretDrawingBom(file)).model).toBe("claude-opus-5-6");
  });

  it("keeps one list, and its refused models, per API key", async () => {
    // Two companies with a key each, taking turns.
    const directory = createModelDirectory();
    const one = api({ "claude-opus-6-0": [{ status: 400 }] });
    const two = api({}, LIST.slice(1));
    const read = (fake: ReturnType<typeof api>, apiKey: string) => interpreter(fake, "latest-opus", directory, apiKey).interpretDrawingBom(file);
    for (let turn = 0; turn < 3; turn++) {
      expect((await read(one, "sk-one")).model).toBe("claude-opus-5-6");
      expect((await read(two, "sk-two")).model).toBe("claude-opus-5-6");
    }
    expect([one.lists(), two.lists()]).toEqual([1, 1]);
    // The refusal was remembered for the first key, and only there.
    expect(one.calls).toEqual(["claude-opus-6-0", "claude-opus-5-6", "claude-opus-5-6", "claude-opus-5-6"]);
    const three = api({});
    expect((await read(three, "sk-three")).model).toBe("claude-opus-6-0");
  });

  it("drops the lists that are too old when another key comes", async () => {
    let now = 0;
    const directory = createModelDirectory(() => now);
    const list = async () => infos(...LIST);
    const down = async () => Promise.reject(new Error("down"));
    const newest = async (apiKey: string, read: () => Promise<ModelInfo[]>) => (await directory.candidates("latest-opus", apiKey, read))[0];
    await newest("sk-replaced", list);
    now = MODEL_LIST_TTL_MS / 2;
    await newest("sk-in-use", list);
    now = MODEL_LIST_TTL_MS;
    // Reading a key's own list again drops nobody's.
    await newest("sk-in-use", list);
    expect(await newest("sk-replaced", down)).toBe("claude-opus-6-0");
    await newest("sk-new", list);
    // Gone: with the list out of reach only the tested models are left.
    expect(await newest("sk-replaced", down)).toBe("claude-opus-5-6");
    expect(await newest("sk-in-use", down)).toBe("claude-opus-6-0");
  });

  it("asks once more after schema_enforcement_failed", async () => {
    const stopped: Answer = { stop: "schema_enforcement_failed", text: '{"rows":[' };
    const again = api({ "claude-opus-5-6": [stopped, ok] });
    expect((await interpreter(again, "claude-opus-5-6").interpretDrawingBom(file)).model).toBe("claude-opus-5-6");
    expect(again.calls).toHaveLength(2);

    const twice = api({ "claude-opus-5-6": [stopped] });
    await expect(interpreter(twice, "claude-opus-5-6").interpretDrawingBom(file)).rejects.toMatchObject({ kind: "invalid_response" });
    expect(twice.calls).toHaveLength(2);

    // A model Nav is not tested with: the next one takes over.
    const untested = api({ "claude-opus-6-0": [stopped] });
    expect((await interpreter(untested, "latest-opus").interpretDrawingBom(file)).model).toBe("claude-opus-5-6");
    expect(untested.calls).toEqual(["claude-opus-6-0", "claude-opus-6-0", "claude-opus-5-6"]);
  });
});

describe("the web's mirror", () => {
  it("offers the same choices as the API takes", () => {
    expect([...Object.keys(INVOICE_SCAN_AI_LATEST_LABELS), ...INVOICE_SCAN_AI_VERSIONS]).toEqual([...INVOICE_SCAN_AI_MODELS]);
    expect(Object.keys(INVOICE_SCAN_AI_LATEST)).toEqual(Object.keys(INVOICE_SCAN_AI_LATEST_LABELS));
    expect(Object.values(INVOICE_SCAN_AI_TESTED).flat()).toEqual([...INVOICE_SCAN_AI_VERSIONS]);
  });

  it("writes a model's name", () => {
    expect(aiModelName("claude-opus-5-6")).toBe("Claude Opus 5.6");
    expect(aiModelName("claude-opus-6")).toBe("Claude Opus 6");
    expect(aiModelName("claude-3-5-sonnet-20241022")).toBe("claude-3-5-sonnet-20241022");
    expect(interpretedByText({ interpretedBy: "ai", aiModel: "claude-sonnet-5-6" })).toBe("Tolkad av AI (Claude Sonnet 5.6)");
    expect(interpretedByText({ interpretedBy: "ai", aiModel: null })).toBe("Tolkad av AI");
    expect(interpretedByText({ interpretedBy: "rules", aiModel: null })).toBe("Tolkad av reglerna");
  });
});

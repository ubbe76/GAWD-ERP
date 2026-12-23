import type { FastifyInstance } from "fastify";
import { importRunSchema } from "@navet/shared";
import { requireRole } from "../../auth/middleware/auth.middleware.js";
import { errorBody } from "../../system/service/error-body.js";
import type { ErrorAnswer, ImportRuns } from "../service/import-runs.js";
import {
  ImportConflictError,
  ImportInterruptedError,
  ImportMappingError,
  ImportRegisterConflictError,
  ImportStoppedError,
  ImportValidationError,
} from "../service/import.service.js";

// Every file of the page at once: detect's bound on their text
// (MAX_IMPORT_TEXT_BYTES) and what JSON adds to it.
const IMPORT_RUN_BODY_LIMIT = 64 * 1024 * 1024;

export class ImportRunNotFoundError extends Error {
  constructor() {
    super("Importen finns inte kvar på servern");
    this.name = "ImportRunNotFoundError";
  }
}

// An import's own errors as the API answers them; null = another one. The
// preview-shaped payload rides along with a row error, so the client can
// show exactly which rows blocked the import.
export function importErrorAnswer(err: unknown): { status: number; body: ErrorAnswer } | null {
  if (err instanceof ImportValidationError) return { status: 400, body: { ...errorBody(err), ...err.payload } };
  if (err instanceof ImportMappingError) return { status: 400, body: errorBody(err) };
  if (err instanceof ImportConflictError || err instanceof ImportRegisterConflictError || err instanceof ImportStoppedError) {
    return { status: 409, body: errorBody(err) };
  }
  return null;
}

// For the runs: a file that stopped half-way also says why, as the API would
// have answered that error on its own (`other` = the global handler's rules).
export function importRunErrorAnswer(err: unknown, other: (err: unknown) => ErrorAnswer): ErrorAnswer {
  if (!(err instanceof ImportInterruptedError)) return importErrorAnswer(err)?.body ?? other(err);
  const { error, code, ...payload } = importErrorAnswer(err.cause)?.body ?? other(err.cause);
  return { ...errorBody(err), ...payload, savedRows: err.savedRows, totalRows: err.totalRows, reason: { error, code } };
}

// The page's review and import in the background (service/import-runs.ts).
// A run belongs to the user who started it.
export async function importRunRoutes(app: FastifyInstance, opts: { runs: ImportRuns }) {
  const { runs } = opts;

  app.post("/imports/runs/preview", { preHandler: requireRole("admin"), bodyLimit: IMPORT_RUN_BODY_LIMIT }, async (req, reply) =>
    reply.code(202).send(runs.start("preview", req.user!.id, importRunSchema.parse(req.body).files))
  );

  app.post("/imports/runs/commit", { preHandler: requireRole("admin"), bodyLimit: IMPORT_RUN_BODY_LIMIT }, async (req, reply) =>
    reply.code(202).send(runs.start("commit", req.user!.id, importRunSchema.parse(req.body).files))
  );

  // The import the user started and has not seen the end of, or null.
  app.get("/imports/runs/current", { preHandler: requireRole("admin") }, async (req) => ({ run: runs.current(req.user!.id) }));

  app.get<{ Params: { runId: string } }>("/imports/runs/:runId", { preHandler: requireRole("admin") }, async (req, reply) => {
    const run = runs.get(req.user!.id, req.params.runId);
    return run ?? reply.code(404).send(errorBody(new ImportRunNotFoundError()));
  });

  // Stops a run before its next part; one that is over has been shown.
  app.delete<{ Params: { runId: string } }>("/imports/runs/:runId", { preHandler: requireRole("admin") }, async (req, reply) => {
    if (!runs.end(req.user!.id, req.params.runId)) return reply.code(404).send(errorBody(new ImportRunNotFoundError()));
    return reply.code(204).send();
  });
}

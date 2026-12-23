import type { FastifyInstance } from "fastify";
import { importErrorFileSchema, importLogChangesQuerySchema, importLogListQuerySchema } from "@navet/shared";
import { requireRole } from "../../auth/middleware/auth.middleware.js";
import { contentDisposition } from "../../system/service/content-disposition.js";
import { errorBody } from "../../system/service/error-body.js";
import { XLSX_CONTENT_TYPE } from "../../system/service/table-export.js";
import { buildImportErrorFile } from "../service/error-file.js";
import {
  ImportLogChangesPurgedError,
  ImportLogNotFoundError,
  type ImportLogService,
} from "../service/import-log.service.js";

// The file's rows come back as JSON, as in preview and commit.
const IMPORT_ERROR_FILE_BODY_LIMIT = 64 * 1024 * 1024;

// Importloggen and the error file (Importera och exportera). Admin-only like
// the import itself. The static segments "log" and "error-file" never meet
// /imports/:entity/…: no import entity may carry those names
// (import-log.routes.test.ts).
export async function importLogRoutes(app: FastifyInstance, opts: { service: ImportLogService }) {
  const { service } = opts;

  // Listmönstret: ?search= (the file name) &entity= &limit= &offset=.
  app.get("/imports/log", { preHandler: requireRole("admin") }, async (req) => {
    return service.list(importLogListQuerySchema.parse(req.query));
  });

  app.get<{ Params: { id: string } }>("/imports/log/:id", { preHandler: requireRole("admin") }, async (req, reply) => {
    try {
      return await service.get(req.params.id);
    } catch (err) {
      if (err instanceof ImportLogNotFoundError) return reply.code(404).send(errorBody(err));
      throw err;
    }
  });

  // The logged changes as a file: ?format=csv|xlsx (Excel by default).
  app.get<{ Params: { id: string } }>(
    "/imports/log/:id/changes",
    { preHandler: requireRole("admin") },
    async (req, reply) => {
      const { format } = importLogChangesQuerySchema.parse(req.query);
      try {
        const file = await service.changesFile(req.params.id, format);
        reply.header("Content-Type", file.contentType);
        reply.header("Content-Disposition", contentDisposition(file.filename));
        return reply.send(file.content);
      } catch (err) {
        if (err instanceof ImportLogNotFoundError) return reply.code(404).send(errorBody(err));
        // 410 Gone: the row is there, its list of changes is not.
        if (err instanceof ImportLogChangesPurgedError) return reply.code(410).send(errorBody(err));
        throw err;
      }
    }
  );

  // Ladda ned filen med felen: the file's rows with the row errors in a
  // first column (error-file.ts). Computes and answers, writes nothing.
  app.post(
    "/imports/error-file",
    { preHandler: requireRole("admin"), bodyLimit: IMPORT_ERROR_FILE_BODY_LIMIT, config: { readOnlySafe: true } },
    async (req, reply) => {
      const file = buildImportErrorFile(importErrorFileSchema.parse(req.body));
      reply.header("Content-Type", XLSX_CONTENT_TYPE);
      reply.header("Content-Disposition", contentDisposition(file.filename));
      return reply.send(file.content);
    }
  );
}

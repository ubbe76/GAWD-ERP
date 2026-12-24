import { interpretDrawingBomSchema } from "@navet/shared";
import type { FastifyInstance } from "fastify";
import { errorBody } from "../../system/service/error-body.js";
import { ArticleFileNotFoundError, InvalidFileTypeError } from "../service/article.service.js";
import { DrawingBomAiNotConfiguredError, type DrawingBomService } from "../service/drawing-bom/drawing-bom.service.js";

// Läs in från ritning (Beredning): the parts list on the drawing as a
// proposal. Stores nothing, but engine "ai" sends the file to the AI service —
// so it is a write in the permissions' eyes (Artiklar, not a read-only
// account). The reviewed list is written by POST /articles/:id/bom/batch.
export async function drawingBomRoutes(app: FastifyInstance, opts: { service: DrawingBomService }) {
  app.post<{ Params: { id: string; fileId: string } }>("/articles/:id/files/:fileId/structure-proposal", async (req, reply) => {
    const { engine } = interpretDrawingBomSchema.parse(req.body ?? {});
    try {
      return await opts.service.propose(req.params.id, req.params.fileId, engine);
    } catch (err) {
      if (err instanceof ArticleFileNotFoundError) return reply.code(404).send(errorBody(err));
      if (err instanceof InvalidFileTypeError) return reply.code(400).send(errorBody(err));
      if (err instanceof DrawingBomAiNotConfiguredError) return reply.code(409).send(errorBody(err));
      throw err;
    }
  });
}

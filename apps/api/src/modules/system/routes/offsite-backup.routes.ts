import type { FastifyInstance } from "fastify";
import { offsiteElsewhereSchema } from "@navet/shared";
import { errorBody } from "../service/error-body.js";
import { OffsiteNotElsewhereError, type OffsiteBackupService } from "../service/offsite-backup.service.js";

// System → Säkerhetskopiering, Utanför servern (admin, set where the module is
// registered). All three answer with the whole status.
export async function offsiteBackupRoutes(app: FastifyInstance, opts: { service: OffsiteBackupService }) {
  const { service } = opts;

  app.get("/backup/offsite", async () => service.status());

  app.put("/backup/offsite/elsewhere", async (req) => {
    const { note } = offsiteElsewhereSchema.parse(req.body);
    return service.setElsewhere(note, req.user!);
  });

  app.delete("/backup/offsite/elsewhere", async (req, reply) => {
    try {
      return await service.removeElsewhere(req.user!);
    } catch (err) {
      if (err instanceof OffsiteNotElsewhereError) return reply.code(409).send(errorBody(err));
      throw err;
    }
  });
}

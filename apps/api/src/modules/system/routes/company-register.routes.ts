import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { companyRegisterSearchSchema, updateCompanyRegisterSettingsSchema } from "@navet/shared";
import { errorBody } from "../service/error-body.js";
import { CompanyRegisterUnavailableError, type CompanyRegisterService } from "../service/company-register.js";

const ADMIN = { config: { access: ["admin"] as const } };
const registerIdSchema = z.object({ number: z.string().regex(/^\d{12}$/) });

// Företagsregistret. Registered for those who may write customers or
// suppliers: every search is a call to SCB with the company's own key.
export async function companyRegisterRoutes(app: FastifyInstance, opts: { service: CompanyRegisterService }) {
  const { service } = opts;

  async function run<T>(reply: FastifyReply, fn: () => Promise<T>) {
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof CompanyRegisterUnavailableError)) throw err;
      return reply.code(err.reason === "unauthorized" ? 409 : 502).send({ ...errorBody(err), reason: err.reason });
    }
  }

  // Whether the search is offered at all.
  app.get("/company-register", async () => ({ configured: (await service.viewSettings()).apiKeySet }));

  app.get("/company-register/search", async (req, reply) => {
    const { q } = companyRegisterSearchSchema.parse(req.query);
    return run(reply, () => service.search(q));
  });

  app.get("/company-register/companies/:number", async (req, reply) => {
    const { number } = registerIdSchema.parse(req.params);
    return run(reply, async () => (await service.getCompany(number)) ?? reply.code(404).send({ error: "Company not found" }));
  });

  app.get("/company-register-settings", ADMIN, async () => service.viewSettings());
  app.patch("/company-register-settings", ADMIN, async (req) =>
    service.updateSettings(updateCompanyRegisterSettingsSchema.parse(req.body), req.user!.id)
  );
}

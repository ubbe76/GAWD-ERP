import type { FastifyInstance, FastifyReply } from "fastify";
import { companyRegisterCompanySchema, companyRegisterSearchSchema, updateCompanyRegisterSettingsSchema } from "@navet/shared";
import { errorBody } from "../service/error-body.js";
import { CompanyRegisterUnavailableError, type CompanyRegisterService } from "../service/company-register.js";

const ADMIN = { config: { access: ["admin"] as const } };
// POST, though nothing is written: what is searched for can be a personnummer,
// and an address ends up in the request log, here and in the proxy's.
const LOOKUP = { config: { access: ["forsaljning", "inkop"] as const, readOnlySafe: true as const } };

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

  app.post("/company-register/search", LOOKUP, async (req, reply) => {
    const { q } = companyRegisterSearchSchema.parse(req.body);
    return run(reply, () => service.search(q));
  });

  app.post("/company-register/company", LOOKUP, async (req, reply) => {
    const { number } = companyRegisterCompanySchema.parse(req.body);
    return run(reply, async () => (await service.getCompany(number)) ?? reply.code(404).send({ error: "Company not found" }));
  });

  app.get("/company-register-settings", ADMIN, async () => service.viewSettings());
  app.patch("/company-register-settings", ADMIN, async (req) =>
    service.updateSettings(updateCompanyRegisterSettingsSchema.parse(req.body), req.user!.id)
  );
}

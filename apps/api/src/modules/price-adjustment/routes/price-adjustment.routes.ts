import type { FastifyInstance } from "fastify";
import { createPriceAdjustmentSchema, listPriceAdjustmentsQuerySchema, previewPriceAdjustmentSchema } from "@navet/shared";
import { errorBody } from "../../system/service/error-body.js";
import {
  PriceAdjustmentDateInPastError,
  PriceAdjustmentInvalidPriceError,
  PriceAdjustmentKindForbiddenError,
  PriceAdjustmentMixedCurrenciesError,
  PriceAdjustmentNotAppliedError,
  PriceAdjustmentNotFoundError,
  PriceAdjustmentNotPlannedError,
  PriceAdjustmentStaleError,
  PriceAdjustmentTooManyError,
  type PriceAdjustmentService,
} from "../service/price-adjustment.service.js";

type Reply = { code: (n: number) => { send: (b: unknown) => unknown } };

// Prisjustering i bulk (Artiklar → Prisjustering). Registered through
// registerModule in app.ts: reads for the office (prices are office data),
// writes for any of the menus that write a price (PRICE_ADJUSTMENT_WRITE);
// the service then tests the adjustment's price kind against that kind's own
// writer's rule (403 price-adjustment-kind-forbidden).
export async function priceAdjustmentRoutes(app: FastifyInstance, opts: { service: PriceAdjustmentService }) {
  const { service } = opts;

  function adjustmentError(err: unknown, reply: Reply) {
    if (err instanceof PriceAdjustmentKindForbiddenError) return reply.code(403).send({ ...errorBody(err), kind: err.kind });
    if (err instanceof PriceAdjustmentNotFoundError) return reply.code(404).send(errorBody(err));
    // Nothing was written; the fresh preview is what the selection holds now.
    if (err instanceof PriceAdjustmentStaleError) return reply.code(409).send({ ...errorBody(err), preview: err.preview });
    if (err instanceof PriceAdjustmentNotPlannedError || err instanceof PriceAdjustmentNotAppliedError) {
      return reply.code(409).send({ ...errorBody(err), status: err.status });
    }
    if (err instanceof PriceAdjustmentMixedCurrenciesError) return reply.code(400).send({ ...errorBody(err), currencies: err.currencies });
    if (err instanceof PriceAdjustmentTooManyError) return reply.code(400).send({ ...errorBody(err), max: err.max });
    if (err instanceof PriceAdjustmentInvalidPriceError) return reply.code(400).send({ ...errorBody(err), keys: err.keys });
    if (err instanceof PriceAdjustmentDateInPastError) return reply.code(400).send(errorBody(err));
    throw err;
  }

  app.get("/price-adjustments", async (req) => service.list(listPriceAdjustmentsQuerySchema.parse(req.query)));

  // Computes and answers, writes nothing — a read-only account may preview.
  app.post("/price-adjustments/preview", { config: { readOnlySafe: true } }, async (req, reply) => {
    const input = previewPriceAdjustmentSchema.parse(req.body);
    try {
      return await service.preview(input, req.user!);
    } catch (err) {
      return adjustmentError(err, reply);
    }
  });

  app.post("/price-adjustments", async (req, reply) => {
    const input = createPriceAdjustmentSchema.parse(req.body);
    try {
      return reply.code(201).send(await service.create(input, req.user!));
    } catch (err) {
      return adjustmentError(err, reply);
    }
  });

  app.get<{ Params: { id: string } }>("/price-adjustments/:id", async (req, reply) => {
    try {
      return await service.get(req.params.id);
    } catch (err) {
      return adjustmentError(err, reply);
    }
  });

  // Genomför nu.
  app.post<{ Params: { id: string } }>("/price-adjustments/:id/apply", async (req, reply) => {
    try {
      return await service.applyNow(req.params.id, req.user!);
    } catch (err) {
      return adjustmentError(err, reply);
    }
  });

  // Avbryt.
  app.post<{ Params: { id: string } }>("/price-adjustments/:id/cancel", async (req, reply) => {
    try {
      return await service.cancel(req.params.id, req.user!);
    } catch (err) {
      return adjustmentError(err, reply);
    }
  });

  // Ångra.
  app.post<{ Params: { id: string } }>("/price-adjustments/:id/undo", async (req, reply) => {
    try {
      return await service.undo(req.params.id, req.user!);
    } catch (err) {
      return adjustmentError(err, reply);
    }
  });
}

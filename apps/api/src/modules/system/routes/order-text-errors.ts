import type { FastifyReply } from "fastify";
import { errorBody } from "../service/error-body.js";
import { OrderTextLockedError, OrderTextNotFoundError, OrderTextRowNotFoundError } from "../service/order-texts.js";

// Ordertexter (0254): the answers the text routes of both sides share —
// 404 order-text-not-found / order-text-row-not-found, 409 order-text-locked.
// Null = not one of them (the route's own mapping goes on).
export function orderTextErrorReply(err: unknown, reply: FastifyReply): FastifyReply | null {
  if (err instanceof OrderTextNotFoundError || err instanceof OrderTextRowNotFoundError) {
    return reply.code(404).send(errorBody(err));
  }
  if (err instanceof OrderTextLockedError) return reply.code(409).send(errorBody(err));
  return null;
}

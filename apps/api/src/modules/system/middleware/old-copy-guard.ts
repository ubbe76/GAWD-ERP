import type { FastifyReply, FastifyRequest } from "fastify";
import { mayChange, READ_METHODS } from "../../auth/middleware/auth.middleware.js";
import { errorBody } from "../service/error-body.js";
import { OldCopyReadOnlyError } from "../service/old-copy.js";

const API = "/api/v1";

// They change nothing in the database, and nobody gets in or out without them.
const SIGNING_IN_AND_OUT = new Set([`${API}/auth/login`, `${API}/auth/logout`]);

// Its file would be named after today and could be read in as a new copy.
const BACKUP = `${API}/backup`;

// readOnlySafe routes that promise what does not happen in a copy: a message
// that reaches somebody, a password that lasts, a plugin that answers.
function promisesTooMuch(url: string): boolean {
  return url === `${API}/me/password` || url === `${API}/plugins/:id/context` || `${url}/`.startsWith(`${API}/conversations/`);
}

// By the route's pattern, never the raw address. An unknown address has none
// and is refused like any other change.
export function refusedInOldCopy(req: FastifyRequest): boolean {
  const url = req.routeOptions.url ?? "";
  // Whatever the method: a HEAD starts the dump too.
  if (url === BACKUP) return true;
  if (READ_METHODS.has(req.method) || SIGNING_IN_AND_OUT.has(url)) return false;
  return promisesTooMuch(url) || mayChange(req);
}

// `gawd titta`: at the root of the app, so it holds for every scope — also
// what no session check ever sees (the public webhook, OAuth clients, the
// first registration).
export async function oldCopyGuard(req: FastifyRequest, reply: FastifyReply) {
  if (refusedInOldCopy(req)) return reply.code(403).send(errorBody(new OldCopyReadOnlyError()));
}

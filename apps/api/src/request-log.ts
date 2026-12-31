// What the API writes in its log. What somebody searched for is never there:
// it can be a name or a personnummer, and it stands in the address
// (?search=, ?q=) and among the parameters of a query that failed.
import { DrizzleQueryError } from "drizzle-orm/errors";
import { LogController, type FastifyRequest, type FastifyServerOptions } from "fastify";

export const pathOf = (url: string): string => url.split("?", 1)[0]!;

// Drizzle's message and stack repeat every parameter; Postgres' own error and
// the SQL are what is needed to find the fault. A copy, the error itself goes
// on to its catchers as it was.
export function withoutParams(err: Error): Error {
  const cause = err.cause instanceof Error ? withoutParams(err.cause) : err.cause;
  const isQuery = err instanceof DrizzleQueryError;
  if (!isQuery && cause === err.cause) return err;
  const message = isQuery ? `Failed query: ${err.query}` : err.message;
  const copy = Object.create(Object.getPrototypeOf(err) as object, Object.getOwnPropertyDescriptors(err)) as Error & { params?: unknown };
  delete copy.params;
  const hidden = { writable: true, configurable: true, enumerable: false };
  Object.defineProperty(copy, "message", { ...hidden, value: message });
  Object.defineProperty(copy, "stack", { ...hidden, value: (err.stack ?? "").replace(err.message, () => message) });
  Object.defineProperty(copy, "cause", { ...hidden, value: cause });
  return copy;
}

function withoutParamsIn(entry: unknown): unknown {
  if (entry instanceof Error) return withoutParams(entry);
  if (entry === null || typeof entry !== "object" || !Object.values(entry).some((v) => v instanceof Error)) return entry;
  return Object.fromEntries(Object.entries(entry).map(([key, v]) => [key, v instanceof Error ? withoutParams(v) : v]));
}

// Fastify's own line writes the whole address.
class PathLogController extends LogController {
  override routeNotFound(request: FastifyRequest) {
    if (this.isLogDisabled(request)) return;
    request.log.info(`Route ${request.method}:${pathOf(request.url)} not found`);
  }
}

export const requestLog = {
  logger: {
    serializers: {
      // As Fastify's, but the address.
      req: (req: FastifyRequest) => ({
        method: req.method,
        url: pathOf(req.url),
        host: req.host,
        remoteAddress: req.ip,
        remotePort: req.socket?.remotePort,
      }),
    },
    hooks: {
      // Before pino: it takes the line's text from the error's message.
      logMethod(this: unknown, args: unknown[], method: (...args: unknown[]) => void) {
        method.apply(this, [withoutParamsIn(args[0]), ...args.slice(1)]);
      },
    },
  },
  logController: new PathLogController(),
} satisfies FastifyServerOptions;

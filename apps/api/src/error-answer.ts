// Every error no route has mapped, as the API answers it — the global error
// handler's rules, also asked by the work that is done outside a request (the
// import's runs), so an error reads the same wherever it is met.
import { ZodError } from "zod";
import { isBookkeepingLockViolation, isClosedFiscalYearViolation, isDeadlock, isEmployeeAnonymizedViolation, isNumberOutOfRange } from "./modules/system/service/db-errors.js";
import { DocumentFileMissingError } from "./modules/article/service/document-files.js";
import { StockLocationNotFoundError } from "./modules/stock/service/stock.errors.js";
import { batchErrorStatus, isSerialBalanceViolation, SERIAL_BALANCE_VIOLATED } from "./modules/stock/service/batch.errors.js";
import { backdateErrorStatus } from "./modules/stock/service/backdating.js";
import { warehouseModeErrorStatus } from "./modules/stock/service/warehouse-mode.js";
import { documentNumberTakenError, DocumentNumberTooLongError } from "./modules/system/service/number-series.js";
import { errorBody } from "./modules/system/service/error-body.js";

export interface ErrorAnswer {
  status: number;
  body: { error: string; code?: string } & Record<string, unknown>;
}

const answer = (status: number, body: ErrorAnswer["body"]): ErrorAnswer => ({ status, body });

// `log` is given the errors somebody should look at, not the user's own.
export function errorAnswer(err: unknown, log: (err: unknown) => void): ErrorAnswer {
  if (err instanceof ZodError) {
    return answer(400, { error: "Validation failed", code: "validation-failed", issues: err.issues });
  }
  // Fastify's own client faults — empty JSON body (FST_ERR_CTP_*) and
  // malformed JSON (a SyntaxError stamped with statusCode 400) — are 4xx,
  // not the 500 they used to fall through to. Domain errors never carry a
  // statusCode (they're mapped per route), so this only catches framework
  // request-parsing failures.
  const fastifyCode = (err as { code?: unknown }).code;
  const statusCode = (err as { statusCode?: unknown }).statusCode;
  if (
    (typeof fastifyCode === "string" && fastifyCode.startsWith("FST_ERR_CTP_")) ||
    (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500)
  ) {
    return answer(typeof statusCode === "number" ? statusCode : 400, {
      error: err instanceof Error ? err.message : "Invalid request",
      code: "invalid-request-body",
    });
  }
  // Databasspärren (migration 0095): a write against booked
  // räkenskapsinformation that slipped past the services' own guards.
  if (isBookkeepingLockViolation(err)) {
    log(err);
    // The closed-year triggers (migration 0105): the fix is Öppna igen
    // under Bokslut, not an omföring.
    if (isClosedFiscalYearViolation(err)) {
      return answer(409, {
        error: "Räkenskapsåret är stängt — öppna det igen under Bokslut",
        code: "fiscal-year-closed",
      });
    }
    return answer(409, {
      error: "Bokförd räkenskapsinformation kan inte ändras eller raderas",
      code: "bookkeeping-record-locked",
    });
  }
  // A chosen stock location that does not exist, from any stock writer
  // (resolveStockLocation) — inleverans, utleverans, Förbruka, justering:
  // the client's mistake, mapped once here rather than in every route.
  if (err instanceof StockLocationNotFoundError) return answer(404, errorBody(err));
  // Filer på dokument: a file chosen for a printout or mail that is gone —
  // the TO, inquiry, purchase order, quote and order confirmation alike.
  if (err instanceof DocumentFileMissingError) return answer(409, errorBody(err));
  // Batch (#8): the batch errors of every batch-aware writer (inleverans,
  // TO-rapport, justering, the article card, PATCH /settings) — mapped
  // once here, the writers live in several modules.
  // Serienummer (0215): the database guard behind the writers' rule
  // (trigger stock_transactions_serial_unit, SQLSTATE NV003) — a serial
  // number's balance would be something else than 0 or 1. Only a writer
  // that forgot the rule gets here.
  if (isSerialBalanceViolation(err)) {
    log(err);
    return answer(409, { error: SERIAL_BALANCE_VIOLATED.message, code: SERIAL_BALANCE_VIOLATED.code });
  }
  const batchStatus = batchErrorStatus(err);
  if (batchStatus !== null) return answer(batchStatus, errorBody(err as Error));
  // Bakdaterade lagerrörelser (#19): Lagerjustering and inleverans (two
  // modules) refuse a later day (400) or a day that is locked or counted
  // since (409) — mapped once, like the batch errors.
  const backdateStatus = backdateErrorStatus(err);
  if (backdateStatus !== null) return answer(backdateStatus, errorBody(err as Error));
  // Flera lager off: a second warehouse in use (stock, the saldoimport,
  // the exempeldata) or switching the setting off with several in use
  // (PATCH /settings) — mapped once.
  const warehouseModeStatus = warehouseModeErrorStatus(err);
  if (warehouseModeStatus !== null) return answer(warehouseModeStatus, errorBody(err as Error));
  // A document series whose next number is already taken (Nummerserier
  // refuses that; an import or a hand edit can still get there): the
  // create rolled back with its number, from any module — 409 with a
  // named code, mapped once here rather than in every create route.
  const numberTaken = documentNumberTakenError(err);
  if (numberTaken) {
    log(err);
    return answer(409, errorBody(numberTaken));
  }
  // …or has outgrown its column (9999 → 10000 with a long prefix).
  if (err instanceof DocumentNumberTooLongError) {
    log(err);
    return answer(409, { ...errorBody(err), number: err.number });
  }
  // GDPR (#2): the anonymized-employee guard (migration 0170).
  if (isEmployeeAnonymizedViolation(err)) {
    return answer(409, {
      error: "The employee is anonymized and cannot change",
      code: "employee-anonymized",
    });
  }
  // A number too large for its column (Postgres 22003) from any write the
  // schemas' own .max() did not stop — the client's value, not a server
  // fault. Logged: a hit means a schema is missing its bound.
  if (isNumberOutOfRange(err)) {
    log(err);
    return answer(400, { error: "A number is too large for its field", code: "number-out-of-range" });
  }
  // Stopped by Postgres in a deadlock: nothing was written, try again.
  // Logged: a pair that comes back is a lock order to look at.
  if (isDeadlock(err)) {
    log(err);
    return answer(409, { error: "The same data was changed at the same time", code: "concurrent-update" });
  }
  log(err);
  return answer(500, { error: "Internal server error", code: "internal-server-error" });
}

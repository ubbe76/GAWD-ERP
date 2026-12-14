import type { FastifyInstance } from "fastify";
import {
  createLeasingContractSchema,
  endLeasingContractSchema,
  LEASING_OBJECT_TYPE_LABELS,
  LEASING_STATUS_LABELS,
  listLeasingContractsQuerySchema,
  updateLeasingContractSchema,
  type CsvColumn,
} from "@navet/shared";
import { requirePermission } from "../../auth/middleware/permission.middleware.js";
import { registerListCsvRoute } from "../../system/routes/csv-export.js";
import { contentDisposition } from "../../system/service/content-disposition.js";
import { errorBody } from "../../system/service/error-body.js";
import {
  InvalidLeasingContractError,
  InvalidLeasingContractFileTypeError,
  InvalidLeasingEndDateError,
  LeasingContractAlreadyEndedError,
  LeasingContractFileNotFoundError,
  LeasingContractFileTooLargeError,
  LeasingContractNotEndedError,
  LeasingContractNotFoundError,
  LeasingRecurringAlreadyLinkedError,
  LeasingRecurringNotFoundError,
  LeasingSupplierNotFoundError,
  MAX_LEASING_FILE_BYTES,
  type LeasingContractListView,
  type LeasingContractService,
} from "../service/leasing-contract.service.js";

type Reply = { code: (n: number) => { send: (b: unknown) => unknown } };

// The list page's columns (Ekonomi → Leasingavtal).
const EXPORT_COLUMNS: CsvColumn<LeasingContractListView>[] = [
  { label: "Nummer", value: (r) => r.contractNumber },
  { label: "Objekt", value: (r) => r.objectName },
  { label: "Typ", value: (r) => LEASING_OBJECT_TYPE_LABELS[r.objectType] },
  { label: "Reg.-/serienummer", value: (r) => r.identifier ?? "", cell: "text" },
  { label: "Leasegivare", value: (r) => r.supplierName ?? "" },
  { label: "Leasegivarens avtalsnummer", value: (r) => r.supplierContractNumber ?? "", cell: "text" },
  { label: "Startdatum", value: (r) => r.startDate, format: "date" },
  { label: "Avtalstid (månader)", value: (r) => r.termMonths },
  { label: "Slutdatum", value: (r) => r.endDate, format: "date" },
  { label: "Sista dag att säga upp", value: (r) => r.noticeDate ?? "", format: "date" },
  { label: "Per månad", value: (r) => r.perMonth, format: "money" },
  { label: "Kvar att betala", value: (r) => r.remainingAmount, format: "money" },
  { label: "Restvärde", value: (r) => r.residualValue, format: "money" },
  { label: "Status", value: (r) => LEASING_STATUS_LABELS[r.status] },
];

// Leasingavtal. Registered through registerModule with the Ekonomi rule in
// app.ts; every route ALSO carries requirePermission("ekonomi") so the guard
// holds in mini-app tests that register this plugin directly (same
// convention as fixed-asset.routes.ts).
export async function leasingContractRoutes(app: FastifyInstance, opts: { service: LeasingContractService }) {
  const { service } = opts;
  const preHandler = requirePermission("ekonomi");
  const ekonomi = { preHandler };

  function leasingError(err: unknown, reply: Reply) {
    // Which contract already has the återkommande verifikat.
    if (err instanceof LeasingRecurringAlreadyLinkedError) {
      return reply.code(409).send({ ...errorBody(err), contractNumber: err.contractNumber });
    }
    // The field the rule broke on.
    if (err instanceof InvalidLeasingContractError) {
      return reply.code(400).send({ ...errorBody(err), field: err.field });
    }
    if (
      err instanceof LeasingContractNotFoundError ||
      err instanceof LeasingSupplierNotFoundError ||
      err instanceof LeasingRecurringNotFoundError ||
      err instanceof LeasingContractFileNotFoundError
    ) {
      return reply.code(404).send(errorBody(err));
    }
    if (err instanceof InvalidLeasingEndDateError || err instanceof InvalidLeasingContractFileTypeError) {
      return reply.code(400).send(errorBody(err));
    }
    if (err instanceof LeasingContractAlreadyEndedError || err instanceof LeasingContractNotEndedError) {
      return reply.code(409).send(errorBody(err));
    }
    throw err;
  }

  function isFileTooLarge(err: unknown): boolean {
    return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "FST_REQ_FILE_TOO_LARGE";
  }

  app.get("/leasing-contracts", ekonomi, async (req) => service.list(listLeasingContractsQuerySchema.parse(req.query)));

  registerListCsvRoute(app, {
    path: "/leasing-contracts/csv",
    preHandler,
    querySchema: listLeasingContractsQuerySchema,
    filenameBase: "leasingavtal",
    columns: EXPORT_COLUMNS,
    fetch: (query) => service.list(query),
  });

  // The card's picker: every återkommande verifikat with the contract it
  // already belongs to.
  app.get("/leasing-contracts/recurring-options", ekonomi, async () => service.recurringOptions());

  app.post("/leasing-contracts", ekonomi, async (req, reply) => {
    const input = createLeasingContractSchema.parse(req.body);
    try {
      return reply.code(201).send(await service.create(input, req.user!.id));
    } catch (err) {
      return leasingError(err, reply);
    }
  });

  app.get<{ Params: { id: string } }>("/leasing-contracts/:id", ekonomi, async (req, reply) => {
    try {
      return await service.get(req.params.id);
    } catch (err) {
      return leasingError(err, reply);
    }
  });

  app.patch<{ Params: { id: string } }>("/leasing-contracts/:id", ekonomi, async (req, reply) => {
    const input = updateLeasingContractSchema.parse(req.body);
    try {
      return await service.update(req.params.id, input, req.user!.id);
    } catch (err) {
      return leasingError(err, reply);
    }
  });

  app.delete<{ Params: { id: string } }>("/leasing-contracts/:id", ekonomi, async (req, reply) => {
    try {
      await service.delete(req.params.id, req.user!.id);
      return reply.code(204).send();
    } catch (err) {
      return leasingError(err, reply);
    }
  });

  // Avsluta avtal / Öppna igen.
  app.post<{ Params: { id: string } }>("/leasing-contracts/:id/end", ekonomi, async (req, reply) => {
    const input = endLeasingContractSchema.parse(req.body);
    try {
      return await service.end(req.params.id, input, req.user!.id);
    } catch (err) {
      return leasingError(err, reply);
    }
  });

  app.post<{ Params: { id: string } }>("/leasing-contracts/:id/reopen", ekonomi, async (req, reply) => {
    try {
      return await service.reopen(req.params.id, req.user!.id);
    } catch (err) {
      return leasingError(err, reply);
    }
  });

  // Avtalet som fil.
  app.get<{ Params: { id: string } }>("/leasing-contracts/:id/files", ekonomi, async (req, reply) => {
    try {
      return await service.listFiles(req.params.id);
    } catch (err) {
      return leasingError(err, reply);
    }
  });

  app.post<{ Params: { id: string } }>("/leasing-contracts/:id/files", ekonomi, async (req, reply) => {
    // @fastify/multipart's toBuffer() THROWS FST_REQ_FILE_TOO_LARGE (413)
    // once the limit is hit — caught here so the user gets 400
    // leasing-contract-file-too-large; the truncated check covers a stream
    // read without the throw (same as the deviation files).
    let file: Awaited<ReturnType<typeof req.file>>;
    let data: Buffer;
    try {
      file = await req.file({ limits: { fileSize: MAX_LEASING_FILE_BYTES } });
      if (!file) return reply.code(400).send({ error: "Ingen fil skickades", code: "validation-failed" });
      data = await file.toBuffer();
    } catch (err) {
      if (isFileTooLarge(err)) return reply.code(400).send(errorBody(new LeasingContractFileTooLargeError()));
      throw err;
    }
    if (file.file.truncated) return reply.code(400).send(errorBody(new LeasingContractFileTooLargeError()));
    try {
      const row = await service.addFile(req.params.id, { filename: file.filename, contentType: file.mimetype, data }, req.user!.id);
      return reply.code(201).send(row);
    } catch (err) {
      return leasingError(err, reply);
    }
  });

  app.get<{ Params: { id: string; fileId: string } }>("/leasing-contracts/:id/files/:fileId", ekonomi, async (req, reply) => {
    try {
      const file = await service.downloadFile(req.params.id, req.params.fileId);
      reply.header("Content-Type", file.contentType);
      reply.header("Content-Disposition", contentDisposition(file.filename, "inline"));
      // The type was checked against the file's signature at upload.
      reply.header("X-Content-Type-Options", "nosniff");
      return reply.send(file.data);
    } catch (err) {
      return leasingError(err, reply);
    }
  });

  app.delete<{ Params: { id: string; fileId: string } }>("/leasing-contracts/:id/files/:fileId", ekonomi, async (req, reply) => {
    try {
      await service.removeFile(req.params.id, req.params.fileId, req.user!.id);
      return reply.code(204).send();
    } catch (err) {
      return leasingError(err, reply);
    }
  });
}

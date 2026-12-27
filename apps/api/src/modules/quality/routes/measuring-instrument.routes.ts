import type { FastifyInstance, FastifyRequest } from "fastify";
import {
  assignMeasuringInstrumentSchema,
  blockMeasuringInstrumentSchema,
  createInstrumentCalibrationSchema,
  createMeasuringInstrumentSchema,
  INSTRUMENT_CALIBRATION_RESULT_LABELS,
  listMeasuringInstrumentsQuerySchema,
  MEASURING_INSTRUMENT_STATUS_LABELS,
  retireMeasuringInstrumentSchema,
  returnMeasuringInstrumentSchema,
  updateInstrumentCalibrationSchema,
  updateMeasuringInstrumentSchema,
  type CsvColumn,
} from "@navet/shared";
import { INSTRUMENT_HOLDER } from "../../auth/middleware/access-rules.js";
import { registerListCsvRoute } from "../../system/routes/csv-export.js";
import { contentDisposition } from "../../system/service/content-disposition.js";
import { errorBody } from "../../system/service/error-body.js";
import { SeriesExhaustedError } from "../../system/service/number-series.js";
import { EmployeeNotFoundError } from "../../timereport/service/timereport.service.js";
import {
  DuplicateMeasuringInstrumentNumberError,
  InstrumentAlreadyAssignedError,
  InstrumentCalibrationNotFoundError,
  InstrumentEmployeeInactiveError,
  InstrumentFileNotFoundError,
  InstrumentFileTooLargeError,
  InstrumentHolderChangedError,
  InstrumentNotAssignedError,
  InvalidInstrumentDateError,
  InvalidInstrumentFileTypeError,
  MAX_INSTRUMENT_FILE_BYTES,
  MeasuringInstrumentAlreadyBlockedError,
  MeasuringInstrumentInUseError,
  MeasuringInstrumentNotBlockedError,
  MeasuringInstrumentNotFoundError,
  MeasuringInstrumentNotRetiredError,
  MeasuringInstrumentRetiredError,
  type MeasuringInstrumentService,
  type MeasuringInstrumentView,
} from "../service/measuring-instrument.service.js";

type Reply = { code: (n: number) => { send: (b: unknown) => unknown } };
type IdParams = { Params: { id: string } };
type CalibrationParams = { Params: { id: string; calibrationId: string } };
type FileParams = { Params: { id: string; fileId: string } };

// The list page's columns and the rest of the register's own fields, under
// the import file's headings.
const EXPORT_COLUMNS: CsvColumn<MeasuringInstrumentView>[] = [
  { label: "Nummer", value: (r) => r.number, cell: "text" },
  { label: "Benämning", value: (r) => r.name },
  { label: "Typ", value: (r) => r.type },
  { label: "Tillverkare", value: (r) => r.manufacturer },
  { label: "Modell", value: (r) => r.model, cell: "text" },
  { label: "Serienummer", value: (r) => r.serialNumber, cell: "text" },
  { label: "Mätområde", value: (r) => r.measuringRange, cell: "text" },
  { label: "Upplösning", value: (r) => r.resolution, cell: "text" },
  { label: "Innehavare", value: (r) => (r.holder ? `${r.holder.employeeNumber} ${r.holder.name}${r.holder.active ? "" : " (har slutat)"}` : null), cell: "text" },
  { label: "Förvaras", value: (r) => r.location },
  { label: "Kalibreringsintervall (månader)", value: (r) => r.calibrationIntervalMonths },
  { label: "Tillåten avvikelse (±)", value: (r) => r.permittedDeviation, format: "decimal" },
  { label: "Enhet för avvikelse", value: (r) => r.deviationUnit },
  { label: "Senast kalibrerad", value: (r) => r.lastCalibratedOn, format: "date" },
  { label: "Resultat", value: (r) => (r.lastResult ? INSTRUMENT_CALIBRATION_RESULT_LABELS[r.lastResult] : null) },
  { label: "Avvikelse", value: (r) => r.lastDeviation, format: "decimal" },
  { label: "Nästa kalibrering", value: (r) => r.nextDueOn, format: "date" },
  { label: "Status", value: (r) => MEASURING_INSTRUMENT_STATUS_LABELS[r.status] },
];

// Kvalitet → Mätinstrument. Registered with registerModule({ read: office,
// write: ["kvalitet"] }) in app.ts. Tilldela, Återlämna and the employee's own
// list are also Personal & lön's (INSTRUMENT_HOLDER), from the personnel card.
export async function measuringInstrumentRoutes(app: FastifyInstance, opts: { service: MeasuringInstrumentService }) {
  const { service } = opts;

  function instrumentError(err: unknown, reply: Reply) {
    // Which day broke the rule, and the latest/earliest one it takes.
    if (err instanceof InvalidInstrumentDateError) {
      return reply.code(400).send({ ...errorBody(err), field: err.field, reason: err.reason, limit: err.limit });
    }
    if (
      err instanceof MeasuringInstrumentNotFoundError ||
      err instanceof InstrumentCalibrationNotFoundError ||
      err instanceof InstrumentFileNotFoundError
    ) {
      return reply.code(404).send(errorBody(err));
    }
    if (err instanceof InstrumentEmployeeInactiveError || err instanceof InvalidInstrumentFileTypeError) {
      return reply.code(400).send(errorBody(err));
    }
    // An employee in the body that does not exist: a bad request, not a
    // missing resource at the path.
    if (err instanceof EmployeeNotFoundError) return reply.code(400).send(errorBody(err));
    if (
      err instanceof DuplicateMeasuringInstrumentNumberError ||
      err instanceof MeasuringInstrumentInUseError ||
      err instanceof MeasuringInstrumentRetiredError ||
      err instanceof MeasuringInstrumentNotRetiredError ||
      err instanceof MeasuringInstrumentAlreadyBlockedError ||
      err instanceof MeasuringInstrumentNotBlockedError ||
      err instanceof InstrumentAlreadyAssignedError ||
      err instanceof InstrumentHolderChangedError ||
      err instanceof InstrumentNotAssignedError ||
      err instanceof SeriesExhaustedError
    ) {
      return reply.code(409).send(errorBody(err));
    }
    throw err;
  }

  // Every answer goes through the one error mapping.
  async function answer<T>(reply: Reply, work: () => Promise<T>, status = 200) {
    try {
      const body = await work();
      return status === 200 ? body : reply.code(status).send(body);
    } catch (err) {
      return instrumentError(err, reply);
    }
  }

  app.get("/measuring-instruments", async (req) => service.list(listMeasuringInstrumentsQuerySchema.parse(req.query)));

  registerListCsvRoute(app, {
    path: "/measuring-instruments/csv",
    querySchema: listMeasuringInstrumentsQuerySchema,
    filenameBase: "matinstrument",
    columns: EXPORT_COLUMNS,
    fetch: (query) => service.list(query),
  });

  // Typ and Utförd av as written before: the form's suggestions, the list's filter.
  app.get("/measuring-instruments/suggestions", async () => service.suggestions());

  app.post("/measuring-instruments", async (req, reply) => {
    const input = createMeasuringInstrumentSchema.parse(req.body);
    return answer(reply, () => service.create(input, req.user!.id), 201);
  });

  app.get<IdParams>("/measuring-instruments/:id", async (req, reply) => answer(reply, () => service.get(req.params.id)));

  app.patch<IdParams>("/measuring-instruments/:id", async (req, reply) => {
    const input = updateMeasuringInstrumentSchema.parse(req.body);
    return answer(reply, () => service.update(req.params.id, input, req.user!.id));
  });

  app.delete<IdParams>("/measuring-instruments/:id", async (req, reply) =>
    answer(reply, () => service.delete(req.params.id, req.user!.id), 204)
  );

  // Tilldela / Byt innehavare and Återlämna — each action answers with the card.
  app.post<IdParams>("/measuring-instruments/:id/assign", { config: { access: INSTRUMENT_HOLDER } }, async (req, reply) => {
    const input = assignMeasuringInstrumentSchema.parse(req.body);
    return answer(reply, () => service.assign(req.params.id, input, req.user!.id));
  });

  app.post<IdParams>("/measuring-instruments/:id/return", { config: { access: INSTRUMENT_HOLDER } }, async (req, reply) => {
    const input = returnMeasuringInstrumentSchema.parse(req.body ?? {});
    return answer(reply, () => service.return(req.params.id, input, req.user!.id));
  });

  // Personalkortets flik Mätinstrument: what the employee has and has had.
  app.get<IdParams>("/employees/:id/measuring-instruments", { config: { access: INSTRUMENT_HOLDER } }, async (req, reply) => {
    try {
      return await service.listForEmployee(req.params.id);
    } catch (err) {
      if (err instanceof EmployeeNotFoundError) return reply.code(404).send(errorBody(err));
      throw err;
    }
  });

  // Spärra / Häv spärr, Kassera / Ta i bruk igen.
  app.post<IdParams>("/measuring-instruments/:id/block", async (req, reply) => {
    const input = blockMeasuringInstrumentSchema.parse(req.body);
    return answer(reply, () => service.block(req.params.id, input, req.user!.id));
  });

  app.post<IdParams>("/measuring-instruments/:id/unblock", async (req, reply) =>
    answer(reply, () => service.unblock(req.params.id, req.user!.id))
  );

  app.post<IdParams>("/measuring-instruments/:id/retire", async (req, reply) => {
    const input = retireMeasuringInstrumentSchema.parse(req.body);
    return answer(reply, () => service.retire(req.params.id, input, req.user!.id));
  });

  app.post<IdParams>("/measuring-instruments/:id/restore", async (req, reply) =>
    answer(reply, () => service.restore(req.params.id, req.user!.id))
  );

  // Registrera kalibrering, ändra och ta bort — the card, whose status follows.
  app.post<IdParams>("/measuring-instruments/:id/calibrations", async (req, reply) => {
    const input = createInstrumentCalibrationSchema.parse(req.body);
    return answer(reply, () => service.addCalibration(req.params.id, input, req.user!.id), 201);
  });

  app.patch<CalibrationParams>("/measuring-instruments/:id/calibrations/:calibrationId", async (req, reply) => {
    const input = updateInstrumentCalibrationSchema.parse(req.body);
    return answer(reply, () => service.updateCalibration(req.params.id, req.params.calibrationId, input, req.user!.id));
  });

  app.delete<CalibrationParams>("/measuring-instruments/:id/calibrations/:calibrationId", async (req, reply) =>
    answer(reply, () => service.deleteCalibration(req.params.id, req.params.calibrationId, req.user!.id))
  );

  // Filer: the instrument's own, and a calibration's certificate.
  async function upload(req: FastifyRequest, reply: Reply, instrumentId: string, calibrationId: string | null) {
    // @fastify/multipart's toBuffer() THROWS FST_REQ_FILE_TOO_LARGE (413)
    // once the limit is hit — caught here so the user gets 400
    // instrument-file-too-large; the truncated check covers a stream read
    // without the throw (same as the deviation files).
    let file: Awaited<ReturnType<typeof req.file>>;
    let data: Buffer;
    try {
      file = await req.file({ limits: { fileSize: MAX_INSTRUMENT_FILE_BYTES } });
      if (!file) return reply.code(400).send({ error: "Ingen fil skickades", code: "validation-failed" });
      data = await file.toBuffer();
    } catch (err) {
      if (typeof err === "object" && err !== null && (err as { code?: unknown }).code === "FST_REQ_FILE_TOO_LARGE") {
        return reply.code(400).send(errorBody(new InstrumentFileTooLargeError()));
      }
      throw err;
    }
    if (file.file.truncated) return reply.code(400).send(errorBody(new InstrumentFileTooLargeError()));
    const { filename, mimetype } = file;
    return answer(reply, () => service.addFile(instrumentId, calibrationId, { filename, contentType: mimetype, data }, req.user!.id), 201);
  }

  app.post<IdParams>("/measuring-instruments/:id/files", async (req, reply) => upload(req, reply, req.params.id, null));

  app.post<CalibrationParams>("/measuring-instruments/:id/calibrations/:calibrationId/files", async (req, reply) =>
    upload(req, reply, req.params.id, req.params.calibrationId)
  );

  app.get<FileParams>("/measuring-instruments/:id/files/:fileId", async (req, reply) => {
    try {
      const file = await service.downloadFile(req.params.id, req.params.fileId);
      reply.header("Content-Type", file.contentType);
      reply.header("Content-Disposition", contentDisposition(file.filename, "inline"));
      // The type was checked against the file's signature at upload.
      reply.header("X-Content-Type-Options", "nosniff");
      return reply.send(file.data);
    } catch (err) {
      return instrumentError(err, reply);
    }
  });

  app.delete<FileParams>("/measuring-instruments/:id/files/:fileId", async (req, reply) =>
    answer(reply, () => service.removeFile(req.params.id, req.params.fileId, req.user!.id), 204)
  );
}

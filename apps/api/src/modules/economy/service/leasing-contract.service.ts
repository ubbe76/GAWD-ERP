import { createHash } from "node:crypto";
import type { Db, Tx } from "@navet/db";
import {
  leasingTermProblem,
  round2,
  type CreateLeasingContractInput,
  type EndLeasingContractInput,
  type LeasingContractDetail,
  type LeasingContractFields,
  type LeasingContractListRow,
  type LeasingContractSummary,
  type LeasingRecurring,
  type ListLeasingContractsQuery,
  type UpdateLeasingContractInput,
} from "@navet/shared";
import { hasSignature } from "../../purchase/service/invoice-scan/file-signature.js";
import type { AuditWriter } from "../../system/repository/audit.repository.js";
import { isUniqueViolation } from "../../system/service/db-errors.js";
import { stockholmToday } from "../../system/service/delivery-days.js";
import { getNextOrderNumber } from "../../system/service/number-series.js";
import * as repo from "../repository/leasing-contract.repository.js";
import { leasingHorizon } from "../repository/leasing-status.js";
import { leasingAmounts, leasingRecurringWarnings, leasingStatus, type LeasingTerms } from "./leasing-calc.js";
import {
  InvalidLeasingContractError,
  InvalidLeasingContractFileTypeError,
  InvalidLeasingEndDateError,
  LeasingContractAlreadyEndedError,
  LeasingContractFileNotFoundError,
  LeasingContractNotEndedError,
  LeasingContractNotFoundError,
  LeasingRecurringAlreadyLinkedError,
  LeasingRecurringNotFoundError,
  LeasingSupplierNotFoundError,
} from "./leasing-contract.errors.js";

// Leasingavtal (Ekonomi). The register books nothing and moves nothing: it
// keeps the contract's terms and files, derives what is paid and what is
// left from the payment plan (leasing-calc.ts) and shows the återkommande
// verifikat the contract points at. Every write locks the contract row and
// is logged in the audit log (entity leasing_contract, id = the LE number).

export * from "./leasing-contract.errors.js";

// Same types and limit as the deviation files.
export const LEASING_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export const MAX_LEASING_FILE_BYTES = 20 * 1024 * 1024;

const AUDIT_ENTITY = "leasing_contract";

export interface LeasingContractServiceDeps {
  db: Db;
  audit: AuditWriter;
  // Today as a Stockholm day; the tests pin it.
  today?: () => string;
}

// The service's answers carry Date objects where the JSON (and the shared
// types) carry ISO strings.
type WithDates<T> = Omit<T, "createdAt" | "updatedAt"> & { createdAt: Date; updatedAt: Date };
export type LeasingContractFileView = repo.LeasingContractFileRow;
export type LeasingContractView = WithDates<LeasingContractFields>;
export type LeasingContractListView = WithDates<LeasingContractListRow>;
export type LeasingContractDetailView = Omit<WithDates<LeasingContractDetail>, "files"> & { files: LeasingContractFileView[] };

function termsOf(row: repo.LeasingContractRow): LeasingTerms {
  return {
    startDate: row.startDate,
    termMonths: row.termMonths,
    paymentInterval: row.paymentInterval,
    paymentAmount: Number(row.paymentAmount),
    firstPaymentAmount: row.firstPaymentAmount === null ? null : Number(row.firstPaymentAmount),
    endedOn: row.endedOn,
  };
}

// The fields a PATCH may change, as the audit log and the diff see them.
const EDITABLE_FIELDS = [
  "objectName",
  "objectType",
  "identifier",
  "supplierId",
  "supplierContractNumber",
  "startDate",
  "termMonths",
  "paymentInterval",
  "paymentAmount",
  "firstPaymentAmount",
  "residualValue",
  "noticeMonths",
  "recurringVerificationId",
  "note",
] as const;
type EditableField = (typeof EDITABLE_FIELDS)[number];
const AMOUNT_FIELDS = new Set<EditableField>(["paymentAmount", "firstPaymentAmount", "residualValue"]);

// A stored value in the shape the input has (amounts as numbers).
function storedValue(row: repo.LeasingContractRow, field: EditableField): unknown {
  const value = row[field];
  return AMOUNT_FIELDS.has(field) && value !== null ? Number(value) : value;
}

function writeValue(field: EditableField, value: unknown): unknown {
  return AMOUNT_FIELDS.has(field) && value !== null ? String(value) : value;
}

export function createLeasingContractService(deps: LeasingContractServiceDeps) {
  const { db, audit } = deps;
  const todayFn = deps.today ?? stockholmToday;

  async function window(): Promise<{ today: string; horizon: string }> {
    const today = todayFn();
    return { today, horizon: await leasingHorizon(db, today) };
  }

  function fields(row: repo.LeasingContractWithSupplier, w: { today: string; horizon: string }) {
    const amounts = leasingAmounts(termsOf(row), w.today);
    const view: LeasingContractView = {
      id: row.id,
      contractNumber: row.contractNumber,
      objectName: row.objectName,
      objectType: row.objectType,
      identifier: row.identifier,
      supplierId: row.supplierId,
      supplierName: row.supplierName,
      supplierContractNumber: row.supplierContractNumber,
      startDate: row.startDate,
      termMonths: row.termMonths,
      paymentInterval: row.paymentInterval,
      paymentAmount: Number(row.paymentAmount),
      firstPaymentAmount: row.firstPaymentAmount === null ? null : Number(row.firstPaymentAmount),
      residualValue: Number(row.residualValue),
      noticeMonths: row.noticeMonths,
      endDate: row.endDate!,
      noticeDate: row.noticeDate,
      recurringVerificationId: row.recurringVerificationId,
      endedOn: row.endedOn,
      endOutcome: row.endOutcome,
      note: row.note,
      createdBy: row.createdBy,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      status: leasingStatus({ endDate: row.endDate!, noticeDate: row.noticeDate, endedOn: row.endedOn }, w.today, w.horizon),
      perMonth: amounts.perMonth,
      remainingAmount: amounts.remainingAmount,
      remainingPayments: amounts.remainingPayments,
    };
    return { view, amounts };
  }

  async function recurringOf(row: repo.LeasingContractRow): Promise<LeasingRecurring | null> {
    if (row.recurringVerificationId === null) return null;
    const post = await repo.findRecurring(db, row.recurringVerificationId);
    if (!post) return null;
    const runs = await repo.listRecurringRuns(db, post.id);
    const created = runs.filter((r) => r.status === "created");
    return {
      ...post,
      runs,
      bookedCount: created.length,
      bookedAmount: round2(created.reduce((sum, r) => sum + (r.amount ?? 0), 0)),
    };
  }

  async function detail(id: string): Promise<LeasingContractDetailView> {
    const row = await repo.findContract(db, id);
    if (!row) throw new LeasingContractNotFoundError(id);
    const [w, files, recurring] = await Promise.all([window(), repo.listFiles(db, id), recurringOf(row)]);
    const { view, amounts } = fields(row, w);
    return {
      ...view,
      payments: amounts.payments,
      totalCost: amounts.totalCost,
      paidAmount: amounts.paidAmount,
      files,
      recurring,
      warnings: recurring ? leasingRecurringWarnings({ startDate: row.startDate, endDate: row.endDate!, endedOn: row.endedOn }, recurring) : [],
    };
  }

  // The references a write points at. Leasegivare must exist; the
  // återkommande verifikat must exist and be free — tested here for the
  // plain answer, and by the unique index for two writers at once.
  async function assertReferences(
    executor: Db | Tx,
    refs: { supplierId?: string | null; recurringVerificationId?: string | null },
    selfId: string | null
  ): Promise<void> {
    if (refs.supplierId != null && !(await repo.supplierExists(executor, refs.supplierId))) {
      throw new LeasingSupplierNotFoundError(refs.supplierId);
    }
    if (refs.recurringVerificationId != null) {
      if (!(await repo.recurringExists(executor, refs.recurringVerificationId))) {
        throw new LeasingRecurringNotFoundError(refs.recurringVerificationId);
      }
      const holder = await repo.contractOfRecurring(executor, refs.recurringVerificationId);
      if (holder && holder.id !== selfId) throw new LeasingRecurringAlreadyLinkedError(holder.contractNumber);
    }
  }

  // The unique index answered instead of assertReferences (two writers at
  // once): name the holder from outside the failed transaction.
  async function recurringTaken(err: unknown, recurringId: string | null | undefined): Promise<never> {
    if (!isUniqueViolation(err, repo.LEASING_RECURRING_UNIQUE)) throw err;
    const holder = recurringId ? await repo.contractOfRecurring(db, recurringId) : null;
    throw new LeasingRecurringAlreadyLinkedError(holder?.contractNumber ?? null);
  }

  async function lockContract(tx: Tx, id: string): Promise<repo.LeasingContractRow> {
    const row = await repo.findContractForUpdate(tx, id);
    if (!row) throw new LeasingContractNotFoundError(id);
    return row;
  }

  return {
    async list(query: ListLeasingContractsQuery): Promise<{ rows: LeasingContractListView[]; total: number; summary: LeasingContractSummary }> {
      const w = await window();
      const [page, open] = await Promise.all([repo.listContracts(db, query, w), repo.listOpenContracts(db)]);
      const summary: LeasingContractSummary = { count: open.length, perMonth: 0, remainingAmount: 0, residualValue: 0 };
      for (const row of open) {
        const amounts = leasingAmounts(termsOf(row), w.today);
        summary.perMonth += amounts.perMonth;
        summary.remainingAmount += amounts.remainingAmount;
        summary.residualValue += Number(row.residualValue);
      }
      summary.perMonth = round2(summary.perMonth);
      summary.remainingAmount = round2(summary.remainingAmount);
      summary.residualValue = round2(summary.residualValue);
      return {
        rows: page.rows.map((row) => ({ ...fields(row, w).view, fileCount: row.fileCount })),
        total: page.total,
        summary,
      };
    },

    get: detail,

    // The card's picker: every återkommande verifikat and the contract it
    // already belongs to (null = free).
    async recurringOptions() {
      return repo.listRecurringOptions(db);
    },

    async create(input: CreateLeasingContractInput, userId: string): Promise<LeasingContractDetailView> {
      await assertReferences(db, input, null);
      let created: repo.LeasingContractRow;
      try {
        created = await db.transaction(async (tx) => {
          // Document-series convention: the number is allocated inside the
          // insert transaction so a failed insert never burns one.
          const contractNumber = await getNextOrderNumber(tx, "leasing_contract");
          return repo.insertContract(tx, {
            contractNumber,
            objectName: input.objectName,
            objectType: input.objectType,
            identifier: input.identifier ?? null,
            supplierId: input.supplierId ?? null,
            supplierContractNumber: input.supplierContractNumber ?? null,
            startDate: input.startDate,
            termMonths: input.termMonths,
            paymentInterval: input.paymentInterval,
            paymentAmount: String(input.paymentAmount),
            firstPaymentAmount: input.firstPaymentAmount == null ? null : String(input.firstPaymentAmount),
            residualValue: String(input.residualValue),
            noticeMonths: input.noticeMonths ?? null,
            recurringVerificationId: input.recurringVerificationId ?? null,
            note: input.note ?? null,
            createdBy: userId,
          });
        });
      } catch (err) {
        return recurringTaken(err, input.recurringVerificationId);
      }
      await audit.log({
        entityType: AUDIT_ENTITY,
        entityId: created.contractNumber,
        action: "created",
        detail: { objectName: created.objectName, startDate: created.startDate, termMonths: created.termMonths },
        userId,
      });
      return detail(created.id);
    },

    // PATCH is tested on the LOCKED row: the patch is merged with it and the
    // rules that span fields run on the result, so two PATCHes at once can
    // never store a combination neither of them tested.
    async update(id: string, input: UpdateLeasingContractInput, userId: string): Promise<LeasingContractDetailView> {
      let outcome: { contractNumber: string; changes: Record<string, { before: unknown; after: unknown }> };
      try {
        outcome = await db.transaction(async (tx) => {
          const existing = await lockContract(tx, id);
          const changes: Record<string, { before: unknown; after: unknown }> = {};
          const write: Record<string, unknown> = {};
          for (const field of EDITABLE_FIELDS) {
            const next = input[field];
            if (next === undefined) continue;
            const before = storedValue(existing, field);
            if (before === next) continue;
            changes[field] = { before, after: next };
            write[field] = writeValue(field, next);
          }
          if (Object.keys(changes).length === 0) return { contractNumber: existing.contractNumber, changes };
          const problem = leasingTermProblem({
            termMonths: input.termMonths ?? existing.termMonths,
            paymentInterval: input.paymentInterval ?? existing.paymentInterval,
            noticeMonths: input.noticeMonths === undefined ? existing.noticeMonths : input.noticeMonths,
          });
          if (problem) throw new InvalidLeasingContractError(problem.field, problem.message);
          const startDate = input.startDate ?? existing.startDate;
          if (existing.endedOn !== null && existing.endedOn < startDate) throw new InvalidLeasingEndDateError(startDate);
          await assertReferences(
            tx,
            {
              supplierId: "supplierId" in changes ? input.supplierId : undefined,
              recurringVerificationId: "recurringVerificationId" in changes ? input.recurringVerificationId : undefined,
            },
            id
          );
          await repo.updateContract(tx, id, write as Partial<repo.LeasingContractWrite>);
          return { contractNumber: existing.contractNumber, changes };
        });
      } catch (err) {
        return recurringTaken(err, input.recurringVerificationId);
      }
      if (Object.keys(outcome.changes).length > 0) {
        await audit.log({ entityType: AUDIT_ENTITY, entityId: outcome.contractNumber, action: "updated", detail: { changes: outcome.changes }, userId });
      }
      return detail(id);
    },

    // The files go with the contract.
    async delete(id: string, userId: string): Promise<void> {
      const removed = await db.transaction(async (tx) => {
        const existing = await lockContract(tx, id);
        const files = await repo.fileNames(tx, [id]);
        await repo.deleteContract(tx, id);
        return { existing, files };
      });
      await audit.log({
        entityType: AUDIT_ENTITY,
        entityId: removed.existing.contractNumber,
        action: "deleted",
        detail: { objectName: removed.existing.objectName, files: removed.files },
        userId,
      });
    },

    // Avsluta avtal: the day and the outcome. Nothing is left to pay after it.
    async end(id: string, input: EndLeasingContractInput, userId: string): Promise<LeasingContractDetailView> {
      const contractNumber = await db.transaction(async (tx) => {
        const existing = await lockContract(tx, id);
        if (existing.endedOn !== null) throw new LeasingContractAlreadyEndedError(existing.contractNumber);
        if (input.endedOn < existing.startDate) throw new InvalidLeasingEndDateError(existing.startDate);
        await repo.updateContract(tx, id, { endedOn: input.endedOn, endOutcome: input.outcome });
        return existing.contractNumber;
      });
      await audit.log({ entityType: AUDIT_ENTITY, entityId: contractNumber, action: "ended", detail: { endedOn: input.endedOn, outcome: input.outcome }, userId });
      return detail(id);
    },

    // Öppna igen: undo Avsluta avtal.
    async reopen(id: string, userId: string): Promise<LeasingContractDetailView> {
      const before = await db.transaction(async (tx) => {
        const existing = await lockContract(tx, id);
        if (existing.endedOn === null) throw new LeasingContractNotEndedError(existing.contractNumber);
        await repo.updateContract(tx, id, { endedOn: null, endOutcome: null });
        return existing;
      });
      await audit.log({
        entityType: AUDIT_ENTITY,
        entityId: before.contractNumber,
        action: "reopened",
        detail: { endedOn: before.endedOn, outcome: before.endOutcome },
        userId,
      });
      return detail(id);
    },

    // --- files ---

    async listFiles(id: string): Promise<LeasingContractFileView[]> {
      if (!(await repo.findContract(db, id))) throw new LeasingContractNotFoundError(id);
      return repo.listFiles(db, id);
    },

    async addFile(id: string, file: { filename: string; contentType: string; data: Buffer }, userId: string): Promise<LeasingContractFileView> {
      if (!(LEASING_FILE_TYPES as readonly string[]).includes(file.contentType) || !hasSignature(file.contentType, file.data)) {
        throw new InvalidLeasingContractFileTypeError(file.contentType);
      }
      const sha256 = createHash("sha256").update(file.data).digest("hex");
      const filename = file.filename.slice(0, 255);
      const { contractNumber, row } = await db.transaction(async (tx) => {
        const existing = await lockContract(tx, id);
        const inserted = await repo.insertFile(tx, id, { filename, contentType: file.contentType, sizeBytes: file.data.length, sha256, data: file.data }, userId);
        return { contractNumber: existing.contractNumber, row: inserted };
      });
      await audit.log({
        entityType: AUDIT_ENTITY,
        entityId: contractNumber,
        action: "file_added",
        detail: { fileId: row.id, filename, sizeBytes: row.sizeBytes, sha256 },
        userId,
      });
      return row;
    },

    async downloadFile(id: string, fileId: string) {
      const file = await repo.findFile(db, id, fileId);
      if (!file) throw new LeasingContractFileNotFoundError(fileId);
      return file;
    },

    // A wrongly uploaded file can be removed — the removal is logged.
    async removeFile(id: string, fileId: string, userId: string): Promise<void> {
      const { contractNumber, removed } = await db.transaction(async (tx) => {
        const existing = await lockContract(tx, id);
        const deleted = await repo.deleteFile(tx, id, fileId);
        if (!deleted) throw new LeasingContractFileNotFoundError(fileId);
        return { contractNumber: existing.contractNumber, removed: deleted };
      });
      await audit.log({
        entityType: AUDIT_ENTITY,
        entityId: contractNumber,
        action: "file_deleted",
        detail: { fileId, filename: removed.filename, sha256: removed.sha256 },
        userId,
      });
    },
  };
}

export type LeasingContractService = ReturnType<typeof createLeasingContractService>;

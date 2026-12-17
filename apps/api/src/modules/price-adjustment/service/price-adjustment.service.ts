import type { Db, Tx } from "@navet/db";
import {
  PRICE_ADJUSTMENT_MAX_ROWS,
  satisfiesRule,
  type CreatePriceAdjustmentInput,
  type ListPriceAdjustmentsQuery,
  type Permission,
  type PreviewPriceAdjustmentInput,
  type PriceAdjustmentDetail,
  type PriceAdjustmentKind,
  type PriceAdjustmentListRow,
  type PriceAdjustmentMethod,
  type PriceAdjustmentPreview,
  type PriceAdjustmentPreviewRow,
  type PriceAdjustmentRounding,
  type PriceAdjustmentRow,
  type PriceAdjustmentRowOutcome,
  type PriceAdjustmentRowReason,
  type PriceAdjustmentSelection,
  type PriceAdjustmentStatus,
  type UserRole,
} from "@navet/shared";
import { PRICE_ADJUSTMENT_KIND_WRITE } from "../../auth/middleware/access-rules.js";
import type { AuditWriter } from "../../system/repository/audit.repository.js";
import { stockholmToday } from "../../system/service/delivery-days.js";
import { getNextOrderNumber } from "../../system/service/number-series.js";
import * as repo from "../repository/price-adjustment.repository.js";
import { keysAlreadyPlanned, selectPrices, type SelectedPrice } from "../repository/price-selection.js";
import { writePricesInTx, type PriceWrite, type StandardCostWriterInTx } from "../repository/price-writers.js";
import { adjustPrice, priceProblem, samePrice } from "./adjust-price.js";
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
} from "./price-adjustment.errors.js";

// Prisjustering i bulk (Artiklar → Prisjustering). One adjustment changes
// many prices of ONE kind. The new prices are computed and frozen when the
// adjustment is saved; applying (at once when Gäller från is today, by the
// background job on the day otherwise, or Genomför nu) writes a price only
// while it still is the old one, and Ångra only while it still is the new
// one. Status: planned → applied | cancelled, applied → undone — every
// transition under the adjustment's row lock.

export * from "./price-adjustment.errors.js";

const AUDIT_ENTITY = "price_adjustment";

// Who is asking — req.user's role and permissions.
export interface PriceAdjustmentUser {
  id: string;
  role: UserRole;
  permissions?: readonly Permission[];
}

export interface PriceAdjustmentServiceDeps {
  db: Db;
  audit: AuditWriter;
  // The article module's standard-price writer (app.ts: writeStandardCostInTx).
  writeStandardCost: StandardCostWriterInTx;
  // Today as a Stockholm day; the tests pin it.
  today?: () => string;
  // A due adjustment the job could not apply.
  log?: (message: string, extra?: Record<string, unknown>) => void;
}

type WithDates<T> = Omit<T, "createdAt" | "appliedAt" | "cancelledAt" | "undoneAt"> & {
  createdAt: Date;
  appliedAt: Date | null;
  cancelledAt: Date | null;
  undoneAt: Date | null;
};
export type PriceAdjustmentListView = WithDates<PriceAdjustmentListRow>;
export type PriceAdjustmentDetailView = WithDates<PriceAdjustmentDetail>;

// The fields each kind reads from the selection; the rest is dropped, so the
// stored selection says exactly what was selected.
function selectionFor(kind: PriceAdjustmentKind, selection: PriceAdjustmentSelection): PriceAdjustmentSelection {
  const hasCurrency = kind === "supplier" || kind === "price_list" || kind === "customer";
  return {
    ...(selection.supplierId ? { supplierId: selection.supplierId } : {}),
    ...(selection.articleGroupIds && selection.articleGroupIds.length > 0 ? { articleGroupIds: [...new Set(selection.articleGroupIds)] } : {}),
    ...(selection.articleTypes && selection.articleTypes.length > 0 ? { articleTypes: [...new Set(selection.articleTypes)] } : {}),
    ...(selection.articleCodeId ? { articleCodeId: selection.articleCodeId } : {}),
    ...(selection.search ? { search: selection.search } : {}),
    activeOnly: selection.activeOnly,
    ...(hasCurrency && selection.currency ? { currency: selection.currency } : {}),
    ...(kind === "price_list" && selection.priceListId ? { priceListId: selection.priceListId } : {}),
    ...(kind === "customer" && selection.customerId ? { customerId: selection.customerId } : {}),
  };
}

interface Change {
  kind: PriceAdjustmentKind;
  selection: PriceAdjustmentSelection;
  method: PriceAdjustmentMethod;
  value: number;
  rounding: PriceAdjustmentRounding;
}

function assertMayWrite(user: PriceAdjustmentUser, kind: PriceAdjustmentKind): void {
  if (!satisfiesRule(user, PRICE_ADJUSTMENT_KIND_WRITE[kind])) throw new PriceAdjustmentKindForbiddenError(kind);
}

export function createPriceAdjustmentService(deps: PriceAdjustmentServiceDeps) {
  const { db, audit } = deps;
  const todayFn = deps.today ?? stockholmToday;
  const log = deps.log ?? ((message, extra) => console.error(message, extra ?? {}));

  // The ONE computation behind the preview, the stale check and the saved
  // rows: the selection's current prices with their new price.
  async function compute(executor: Db | Tx, change: Change): Promise<{ preview: PriceAdjustmentPreview; prices: Map<string, SelectedPrice> }> {
    const selected = await selectPrices(executor, change.kind, change.selection, PRICE_ADJUSTMENT_MAX_ROWS + 1);
    if (selected.length > PRICE_ADJUSTMENT_MAX_ROWS) throw new PriceAdjustmentTooManyError(PRICE_ADJUSTMENT_MAX_ROWS);
    const currencies = [...new Set(selected.map((p) => p.currency))].sort();
    // An amount applies in each row's own currency.
    if (change.method === "amount" && currencies.length > 1) throw new PriceAdjustmentMixedCurrenciesError(currencies);
    const planned = await keysAlreadyPlanned(executor, change.kind, selected.map((p) => p.key));
    const rows: PriceAdjustmentPreviewRow[] = selected.map((p) => {
      const newPrice = adjustPrice(p.price, change.method, change.value, change.rounding);
      return {
        key: p.key,
        articleId: p.articleId,
        articleNumber: p.articleNumber,
        articleName: p.articleName,
        partner: p.partner,
        fromQuantity: p.fromQuantity,
        currency: p.currency,
        oldPrice: p.price,
        newPrice,
        problem: priceProblem(newPrice),
        alreadyPlanned: planned.has(p.key),
      };
    });
    return {
      preview: { rows, currencies, alreadyPlannedCount: rows.filter((r) => r.alreadyPlanned).length },
      prices: new Map(selected.map((p) => [p.key, p])),
    };
  }

  function rowView(row: repo.PriceAdjustmentRowRecord): PriceAdjustmentRow {
    return {
      id: row.id,
      key: row.rowKey,
      articleId: row.articleId,
      articleNumber: row.articleNumber,
      articleName: row.articleName,
      partnerName: row.partnerName,
      fromQuantity: Number(row.fromQuantity),
      currency: row.currency,
      oldPrice: Number(row.oldPrice),
      newPrice: Number(row.newPrice),
      ownValue: row.ownValue === null ? null : Number(row.ownValue),
      outcome: row.outcome as PriceAdjustmentRowOutcome,
      reason: row.reason as PriceAdjustmentRowReason | null,
    };
  }

  async function listViews(records: repo.PriceAdjustmentWithNames[]): Promise<PriceAdjustmentListView[]> {
    const selections = records.map((r) => r.selection as PriceAdjustmentSelection);
    const [counts, namesOf] = await Promise.all([
      repo.rowCounts(db, records.map((r) => r.id)),
      repo.selectionNames(db, selections),
    ]);
    return records.map((r) => {
      const c = counts.get(r.id)!;
      const selection = r.selection as PriceAdjustmentSelection;
      return {
        id: r.id,
        number: r.number,
        kind: r.kind as PriceAdjustmentKind,
        method: r.method as PriceAdjustmentMethod,
        value: Number(r.value),
        rounding: r.rounding as PriceAdjustmentRounding,
        validFrom: r.validFrom,
        selection,
        selectionNames: namesOf(selection),
        status: r.status as PriceAdjustmentStatus,
        note: r.note,
        createdBy: r.createdBy,
        createdByName: r.createdByName,
        createdAt: r.createdAt,
        appliedBy: r.appliedBy,
        appliedByName: r.appliedByName,
        appliedAt: r.appliedAt,
        cancelledBy: r.cancelledBy,
        cancelledByName: r.cancelledByName,
        cancelledAt: r.cancelledAt,
        undoneBy: r.undoneBy,
        undoneByName: r.undoneByName,
        undoneAt: r.undoneAt,
        rowCount: c.pending + c.applied + c.skipped + c.undone + c.undoSkipped,
        counts: c,
      };
    });
  }

  async function detail(id: string): Promise<PriceAdjustmentDetailView> {
    const record = await repo.findAdjustment(db, id);
    if (!record) throw new PriceAdjustmentNotFoundError(id);
    const [[view], rows] = await Promise.all([listViews([record]), repo.listRows(db, id)]);
    return { ...view!, rows: rows.map(rowView) };
  }

  // Writes every row that is `from` and whose price still is what it
  // expects; the others are marked skipped with the reason. Under the
  // adjustment's lock, in the caller's transaction.
  async function writeRows(
    tx: Tx,
    adjustment: repo.PriceAdjustmentRecord,
    direction: "apply" | "undo"
  ): Promise<{ written: number; changed: number; removed: number }> {
    const from: PriceAdjustmentRowOutcome = direction === "apply" ? "pending" : "applied";
    const rows = (await repo.listRows(tx, adjustment.id)).filter((r) => r.outcome === from);
    const writes: PriceWrite[] = rows.map((r) => ({
      rowId: r.id,
      articleId: r.articleId,
      articleSupplierId: r.articleSupplierId,
      priceListId: r.priceListId,
      customerId: r.customerId,
      fromQuantity: r.fromQuantity,
      expect: direction === "apply" ? r.oldPrice : r.newPrice,
      write: direction === "apply" ? r.newPrice : r.oldPrice,
    }));
    const results = await writePricesInTx(tx, adjustment.kind as PriceAdjustmentKind, writes, deps.writeStandardCost);
    const ids = (result: "written" | "changed" | "removed") => rows.filter((r) => results.get(r.id) === result).map((r) => r.id);
    const [written, changed, removed] = [ids("written"), ids("changed"), ids("removed")];
    const skipped: PriceAdjustmentRowOutcome = direction === "apply" ? "skipped" : "undo_skipped";
    await repo.setRowOutcome(tx, written, direction === "apply" ? "applied" : "undone", null);
    await repo.setRowOutcome(tx, changed, skipped, "changed");
    await repo.setRowOutcome(tx, removed, skipped, "removed");
    return { written: written.length, changed: changed.length, removed: removed.length };
  }

  // planned → applied, on the locked adjustment. `userId` null = the job.
  async function applyLocked(tx: Tx, adjustment: repo.PriceAdjustmentRecord, userId: string | null) {
    const outcome = await writeRows(tx, adjustment, "apply");
    await repo.updateAdjustment(tx, adjustment.id, { status: "applied", appliedAt: new Date(), appliedBy: userId });
    return { applied: outcome.written, skipped: outcome.changed + outcome.removed, changed: outcome.changed, removed: outcome.removed };
  }

  async function lockOrThrow(tx: Tx, id: string): Promise<repo.PriceAdjustmentRecord> {
    const adjustment = await repo.lockAdjustment(tx, id);
    if (!adjustment) throw new PriceAdjustmentNotFoundError(id);
    return adjustment;
  }

  return {
    async list(query: ListPriceAdjustmentsQuery): Promise<{ rows: PriceAdjustmentListView[]; total: number }> {
      const page = await repo.listAdjustments(db, query);
      return { rows: await listViews(page.rows), total: page.total };
    },

    get: detail,

    // Reads only — what the selection holds now and what each price becomes.
    async preview(input: PreviewPriceAdjustmentInput, user: PriceAdjustmentUser): Promise<PriceAdjustmentPreview> {
      assertMayWrite(user, input.kind);
      return (await compute(db, { ...input, selection: selectionFor(input.kind, input.selection) })).preview;
    },

    // Saves the adjustment with the chosen rows and — with Gäller från today
    // — applies it in the same transaction. A chosen row whose price is no
    // longer the one the preview showed, or that is no longer in the
    // selection: PriceAdjustmentStaleError with a fresh preview, nothing
    // written. A row with its own change (Egen ändring) gets its new price
    // from that value, through the same adjustPrice and rounding; one equal
    // to the adjustment's value is no own change.
    async create(input: CreatePriceAdjustmentInput, user: PriceAdjustmentUser): Promise<PriceAdjustmentDetailView> {
      assertMayWrite(user, input.kind);
      const today = todayFn();
      if (input.validFrom < today) throw new PriceAdjustmentDateInPastError(today);
      const change: Change = { ...input, selection: selectionFor(input.kind, input.selection) };
      const { preview, prices } = await compute(db, change);
      const byKey = new Map(preview.rows.map((r) => [r.key, r]));
      const stale = input.rows.some((chosen) => {
        const current = byKey.get(chosen.key);
        return !current || !samePrice(current.oldPrice, chosen.oldPrice);
      });
      if (stale) throw new PriceAdjustmentStaleError(preview);
      const chosen = input.rows.map((r) => {
        const row = byKey.get(r.key)!;
        const ownValue = r.value === undefined || r.value === null || r.value === change.value ? null : r.value;
        if (ownValue === null) return { ...row, ownValue };
        const newPrice = adjustPrice(row.oldPrice, change.method, ownValue, change.rounding);
        return { ...row, ownValue, newPrice, problem: priceProblem(newPrice) };
      });
      const invalid = chosen.filter((r) => r.problem !== null);
      if (invalid.length > 0) throw new PriceAdjustmentInvalidPriceError(invalid.map((r) => r.key));

      const applyNow = input.validFrom === today;
      const { adjustment, outcome } = await db.transaction(async (tx) => {
        // Document-series convention: the number is allocated inside the
        // insert transaction so a failed insert never burns one.
        const number = await getNextOrderNumber(tx, repo.PRICE_ADJUSTMENT_SERIES);
        const created = await repo.insertAdjustment(tx, {
          number,
          kind: change.kind,
          method: change.method,
          value: String(change.value),
          rounding: change.rounding,
          validFrom: input.validFrom,
          selection: change.selection,
          status: "planned",
          note: input.note ?? null,
          createdBy: user.id,
        });
        await repo.insertRows(
          tx,
          created.id,
          chosen.map((row) => {
            const price = prices.get(row.key)!;
            return {
              rowKey: row.key,
              articleId: price.articleId,
              articleSupplierId: price.articleSupplierId,
              priceListId: price.priceListId,
              customerId: price.customerId,
              fromQuantity: String(price.fromQuantity),
              articleNumber: price.articleNumber,
              articleName: price.articleName,
              partnerName: price.partner,
              currency: price.currency,
              oldPrice: String(row.oldPrice),
              newPrice: String(row.newPrice),
              ownValue: row.ownValue === null ? null : String(row.ownValue),
            };
          })
        );
        // The prices are compared again under their row locks: one that
        // changed since the read above is skipped, not overwritten.
        return { adjustment: created, outcome: applyNow ? await applyLocked(tx, created, user.id) : null };
      });
      await audit.log({
        entityType: AUDIT_ENTITY,
        entityId: adjustment.number,
        action: "created",
        userId: user.id,
        detail: {
          kind: change.kind,
          method: change.method,
          value: change.value,
          rounding: change.rounding,
          validFrom: input.validFrom,
          selection: change.selection,
          rows: chosen.length,
          ownValueRows: chosen.filter((r) => r.ownValue !== null).length,
        },
      });
      if (outcome) {
        await audit.log({ entityType: AUDIT_ENTITY, entityId: adjustment.number, action: "applied", userId: user.id, detail: outcome });
      }
      return detail(adjustment.id);
    },

    // Genomför nu: a planned adjustment, before its day.
    async applyNow(id: string, user: PriceAdjustmentUser): Promise<PriceAdjustmentDetailView> {
      const { adjustment, outcome } = await db.transaction(async (tx) => {
        const locked = await lockOrThrow(tx, id);
        assertMayWrite(user, locked.kind as PriceAdjustmentKind);
        if (locked.status !== "planned") throw new PriceAdjustmentNotPlannedError(locked.number, locked.status as PriceAdjustmentStatus);
        return { adjustment: locked, outcome: await applyLocked(tx, locked, user.id) };
      });
      await audit.log({
        entityType: AUDIT_ENTITY,
        entityId: adjustment.number,
        action: "applied",
        userId: user.id,
        detail: { ...outcome, early: true },
      });
      return detail(id);
    },

    // Avbryt: planned → cancelled. No price is touched.
    async cancel(id: string, user: PriceAdjustmentUser): Promise<PriceAdjustmentDetailView> {
      const adjustment = await db.transaction(async (tx) => {
        const locked = await lockOrThrow(tx, id);
        assertMayWrite(user, locked.kind as PriceAdjustmentKind);
        if (locked.status !== "planned") throw new PriceAdjustmentNotPlannedError(locked.number, locked.status as PriceAdjustmentStatus);
        await repo.updateAdjustment(tx, id, { status: "cancelled", cancelledAt: new Date(), cancelledBy: user.id });
        return locked;
      });
      await audit.log({ entityType: AUDIT_ENTITY, entityId: adjustment.number, action: "cancelled", userId: user.id });
      return detail(id);
    },

    // Ångra: applied → undone. Each applied row goes back to its old price
    // while the price still is the one the adjustment set; the others stay
    // (undo_skipped).
    async undo(id: string, user: PriceAdjustmentUser): Promise<PriceAdjustmentDetailView> {
      const { adjustment, outcome } = await db.transaction(async (tx) => {
        const locked = await lockOrThrow(tx, id);
        assertMayWrite(user, locked.kind as PriceAdjustmentKind);
        if (locked.status !== "applied") throw new PriceAdjustmentNotAppliedError(locked.number, locked.status as PriceAdjustmentStatus);
        const written = await writeRows(tx, locked, "undo");
        await repo.updateAdjustment(tx, id, { status: "undone", undoneAt: new Date(), undoneBy: user.id });
        return {
          adjustment: locked,
          outcome: { undone: written.written, skipped: written.changed + written.removed, changed: written.changed, removed: written.removed },
        };
      });
      await audit.log({ entityType: AUDIT_ENTITY, entityId: adjustment.number, action: "undone", userId: user.id, detail: outcome });
      return detail(id);
    },

    // The background job (server.ts, every five minutes): every planned
    // adjustment whose Gäller från has come, one at a time, each in its own
    // transaction. FOR UPDATE SKIP LOCKED + the status condition is the
    // reservation — two processes never apply the same one. A failure is
    // logged and the next one is taken.
    async runDue(): Promise<{ applied: string[]; failed: string[] }> {
      const today = todayFn();
      const applied: string[] = [];
      const failed: string[] = [];
      const failedIds: string[] = [];
      for (;;) {
        let current: repo.PriceAdjustmentRecord | null = null;
        try {
          const done = await db.transaction(async (tx) => {
            current = await repo.lockNextDue(tx, today, failedIds);
            if (!current) return null;
            return { adjustment: current, outcome: await applyLocked(tx, current, null) };
          });
          if (!done) break;
          applied.push(done.adjustment.number);
          // Committed: a failing audit write must not count the adjustment
          // as failed.
          await audit
            .log({
              entityType: AUDIT_ENTITY,
              entityId: done.adjustment.number,
              action: "applied",
              userId: null,
              detail: { ...done.outcome, scheduled: true },
            })
            .catch((err: unknown) => log("price adjustment applied but not logged", { number: done.adjustment.number, err }));
        } catch (err) {
          // Nothing reserved = the failure is not an adjustment's: give up
          // this run rather than spin.
          const stuck = current as repo.PriceAdjustmentRecord | null;
          if (!stuck) throw err;
          failedIds.push(stuck.id);
          failed.push(stuck.number);
          log("price adjustment could not be applied", { number: stuck.number, err });
        }
      }
      return { applied, failed };
    },
  };
}

export type PriceAdjustmentService = ReturnType<typeof createPriceAdjustmentService>;

// The job is started from server.ts through the app instance.
declare module "fastify" {
  interface FastifyInstance {
    priceAdjustments: PriceAdjustmentService;
  }
}

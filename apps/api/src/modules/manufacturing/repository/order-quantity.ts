// Ändra antal på en skapad TO (the TO card, 2026-12-23): the order's quantity
// in either direction, in one transaction. Down is Minska antal's rule
// (order-follow-up.ts) — the same floor, the planned days left where they
// are. Up also reopens the operations that were done for the smaller quantity
// and replans the order with Planera's rules, as Ändra operation does.
//
// Lock order: an operation edit's (order-edit.ts) — the production_plan lock,
// every operation of the order FOR UPDATE, then the order. The replan writes
// the operations, so the order can never be taken before them.
import { eq, inArray } from "drizzle-orm";
import { manufacturingOrders, moOperations, type Tx } from "@navet/db";
import { round4 } from "@navet/shared";
import { lockProductionPlan } from "../../planning/repository/plan-lock.js";
import { lockOrderOperations, type OrderReplanner } from "./order-edit.js";
import { FOLLOW_UP_OPEN_STATUSES, legoOrderedInTx, quantityAllowed, reduceMinimum, writeOrderQuantityInTx } from "./order-follow-up.js";

type OrderRow = typeof manufacturingOrders.$inferSelect;

export interface LegoOrderedOtherwise {
  sequenceNo: number;
  orderedQuantity: number;
  purchaseOrderNumbers: string[];
}

export type ChangeQuantityResult =
  | {
      ok: true;
      order: OrderRow;
      before: string;
      changed: boolean;
      // Done for the old quantity, pending again: what is left to make.
      reopened: { sequenceNo: number; remaining: number }[];
      // Lego already ordered, for another quantity than the new one.
      lego: LegoOrderedOtherwise[];
      warnings: string[];
    }
  | { ok: false; reason: "order_not_found" | "invalid_status" }
  | { ok: false; reason: "quantity_changed"; currentQuantity: string }
  | { ok: false; reason: "below_reported"; minimum: number; aboveReceived: boolean };

export async function changeQuantityInTx(
  tx: Tx,
  moId: string,
  quantity: number,
  expectedQuantity: number,
  replan?: OrderReplanner
): Promise<ChangeQuantityResult> {
  await lockProductionPlan(tx);
  const operations = await lockOrderOperations(tx, moId);
  const [order] = await tx.select().from(manufacturingOrders).where(eq(manufacturingOrders.id, moId)).for("update");
  if (!order) return { ok: false, reason: "order_not_found" };
  if (!FOLLOW_UP_OPEN_STATUSES.has(order.status)) return { ok: false, reason: "invalid_status" };
  const current = round4(Number(order.quantity));
  const next = round4(quantity);
  if (current !== round4(expectedQuantity)) return { ok: false, reason: "quantity_changed", currentQuantity: order.quantity };
  if (next === current) return { ok: true, order, before: order.quantity, changed: false, reopened: [], lego: [], warnings: [] };

  if (next < current) {
    const maxOk = Math.max(0, ...operations.map((op) => Number(op.quantityCompleted ?? 0)));
    const min = reduceMinimum(maxOk, Number(order.quantityReceived));
    if (!quantityAllowed(next, min)) return { ok: false, reason: "below_reported", ...min };
  }

  const updated = await writeOrderQuantityInTx(tx, order, next);

  let reopened: { sequenceNo: number; remaining: number }[] = [];
  let warnings: string[] = [];
  if (next > current) {
    const short = operations
      .filter((op) => op.status === "done" && round4(Number(op.quantityCompleted ?? 0)) < next)
      .sort((a, b) => a.sequenceNo - b.sequenceNo);
    if (short.length > 0) {
      await tx
        .update(moOperations)
        .set({ status: "pending" })
        .where(inArray(moOperations.id, short.map((op) => op.id)));
    }
    reopened = short.map((op) => ({ sequenceNo: op.sequenceNo, remaining: round4(next - Number(op.quantityCompleted ?? 0)) }));
    if (replan) warnings = await replan(tx, moId);
  }

  const lego = (await legoOrderedInTx(tx, moId))
    .map((l) => ({ sequenceNo: l.sequenceNo, orderedQuantity: round4(Number(l.ordered)), purchaseOrderNumbers: l.numbers ?? [] }))
    .filter((l) => l.orderedQuantity > 0 && (next > current ? l.orderedQuantity < next : l.orderedQuantity > next));
  return { ok: true, order: updated, before: order.quantity, changed: true, reopened, lego, warnings };
}

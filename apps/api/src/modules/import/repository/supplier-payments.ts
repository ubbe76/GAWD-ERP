// Betaluppgifter — the planner's lookup (SupplierPaymentImportDeps,
// structurally) and the commit.
//
// The suppliers are locked FOR UPDATE in id order in one go, and each one's
// fingerprint is computed again from the locked row: only a change the user
// approved, on exactly the details they saw, is written — and logged per
// supplier in the same transaction (supplier/payment_details_updated, as on
// the card).
import { eq } from "drizzle-orm";
import { suppliers, type Db, type Tx } from "@navet/db";
import {
  lockSuppliersPaymentDetails,
  logSupplierPaymentDetailsChange,
  supplierPaymentDetailsByNumber,
} from "../../purchase/repository/supplier-payment-audit.js";
import { mergedPaymentDetails, paymentFingerprint, type SupplierPaymentImportPlan } from "../service/supplier-payments.js";

export const NOT_APPROVED = "Inte godkänd";
// An approval that answers no row of the plan: something was changed after
// the review, and which row it was for cannot be told.
export const NOT_APPROVED_OR_CHANGED = "Inte godkänd, eller ändrad sedan granskningen";
export const CHANGED_SINCE_REVIEW = "Ändrad sedan granskningen — kontrollera och godkänn igen";

export interface SupplierPaymentExecuteOptions {
  userId: string | null;
  /** "all" is the batch preview's, which is always rolled back. */
  approvals: ReadonlySet<string> | "all";
}

export function createSupplierPaymentImportRepository(db: Db | Tx) {
  return {
    supplierPaymentDetailsByNumber: (numbers: string[]) => supplierPaymentDetailsByNumber(db, numbers),

    async executeSupplierPaymentPlan(plan: SupplierPaymentImportPlan, options: SupplierPaymentExecuteOptions) {
      return db.transaction(async (tx) => {
        const { approvals } = options;
        const notWritten: { rowNumber: number; reason: string }[] = [];
        const planned = new Set(plan.updates.map((update) => update.fingerprint));
        const stale = approvals !== "all" && [...approvals].some((fingerprint) => !planned.has(fingerprint));
        const approved = plan.updates.filter((update) => {
          if (approvals === "all" || approvals.has(update.fingerprint)) return true;
          notWritten.push({ rowNumber: update.rowNumber, reason: stale ? NOT_APPROVED_OR_CHANGED : NOT_APPROVED });
          return false;
        });
        const locked = await lockSuppliersPaymentDetails(
          tx,
          approved.map((update) => update.supplierId)
        );
        for (const update of approved) {
          const supplier = locked.get(update.supplierId);
          if (!supplier || paymentFingerprint(supplier, update.patch) !== update.fingerprint) {
            notWritten.push({ rowNumber: update.rowNumber, reason: CHANGED_SINCE_REVIEW });
            continue;
          }
          const after = mergedPaymentDetails(supplier.details, update.patch);
          await tx.update(suppliers).set(after).where(eq(suppliers.id, supplier.id));
          await logSupplierPaymentDetailsChange(tx, supplier, supplier.details, after, options.userId);
        }
        return {
          created: 0,
          updated: plan.summary.update - notWritten.length,
          registersCreated: { units: [], articleGroups: [] },
          notWritten,
        };
      });
    },
  };
}

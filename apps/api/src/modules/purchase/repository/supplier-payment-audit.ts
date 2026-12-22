// Händelseloggen for a supplier's payment details (betaluppgifter): every
// writer of them — the supplier card's POST and PATCH, Kopiera till
// leverantör, and the import type Betaluppgifter — says what changed, in the
// transaction that changes it. A changed bankgiro is what a payment fraud
// looks like, so the log must never miss one and never be written for a
// save that changed nothing.
//
// Leaf (schema imports only, Tx): the writer reads the row FOR UPDATE with
// lockSupplierPaymentDetails, writes, and hands the locked "before" and the
// written "after" to logSupplierPaymentDetailsChange — "before" is never an
// unlocked pre-read.
import { eq } from "drizzle-orm";
import { auditLog, suppliers, type Tx } from "@navet/db";
import { DEFAULT_PAYMENT_REPORTING_CODE, type SupplierPaymentDetails } from "@navet/shared";

export const SUPPLIER_PAYMENT_DETAIL_KEYS = [
  "paymentMethod",
  "bankgiro",
  "plusgiro",
  "bankClearing",
  "bankAccountNumber",
  "iban",
  "bic",
  "foreignAccountNumber",
  "clearingSystem",
  "clearingMemberId",
  "bankName",
  "chargeBearer",
  "paymentReportingCode",
] as const;
export type SupplierPaymentDetailKey = (typeof SUPPLIER_PAYMENT_DETAIL_KEYS)[number];

export const SUPPLIER_PAYMENT_AUDIT_ENTITY = "supplier";
export const SUPPLIER_PAYMENT_AUDIT_ACTION = "payment_details_updated";

// The details with the columns' own defaults filled in — what a supplier
// without any payment details has, and what a new one starts from.
export function paymentDetailsOf(row: Partial<SupplierPaymentDetails>): SupplierPaymentDetails {
  return {
    paymentMethod: row.paymentMethod ?? null,
    bankgiro: row.bankgiro ?? null,
    plusgiro: row.plusgiro ?? null,
    bankClearing: row.bankClearing ?? null,
    bankAccountNumber: row.bankAccountNumber ?? null,
    iban: row.iban ?? null,
    bic: row.bic ?? null,
    foreignAccountNumber: row.foreignAccountNumber ?? null,
    clearingSystem: row.clearingSystem ?? null,
    clearingMemberId: row.clearingMemberId ?? null,
    bankName: row.bankName ?? null,
    chargeBearer: row.chargeBearer ?? "SHAR",
    paymentReportingCode: row.paymentReportingCode ?? DEFAULT_PAYMENT_REPORTING_CODE,
  };
}

export type SupplierPaymentDetailValues = Partial<Record<SupplierPaymentDetailKey, string | null>>;

// Pure: the fields that differ, as { before, after } — null when none does.
export function supplierPaymentDetailsChange(
  before: Partial<SupplierPaymentDetails>,
  after: Partial<SupplierPaymentDetails>
): { before: SupplierPaymentDetailValues; after: SupplierPaymentDetailValues } | null {
  const was = paymentDetailsOf(before);
  const is = paymentDetailsOf(after);
  const changed = SUPPLIER_PAYMENT_DETAIL_KEYS.filter((key) => was[key] !== is[key]);
  if (changed.length === 0) return null;
  return {
    before: Object.fromEntries(changed.map((key) => [key, was[key]])),
    after: Object.fromEntries(changed.map((key) => [key, is[key]])),
  };
}

// The supplier's row locked for the write, with the details as they are.
// null = no such supplier.
export async function lockSupplierPaymentDetails(tx: Tx, supplierId: string): Promise<SupplierPaymentDetails | null> {
  const [row] = await tx
    .select({
      paymentMethod: suppliers.paymentMethod,
      bankgiro: suppliers.bankgiro,
      plusgiro: suppliers.plusgiro,
      bankClearing: suppliers.bankClearing,
      bankAccountNumber: suppliers.bankAccountNumber,
      iban: suppliers.iban,
      bic: suppliers.bic,
      foreignAccountNumber: suppliers.foreignAccountNumber,
      clearingSystem: suppliers.clearingSystem,
      clearingMemberId: suppliers.clearingMemberId,
      bankName: suppliers.bankName,
      chargeBearer: suppliers.chargeBearer,
      paymentReportingCode: suppliers.paymentReportingCode,
    })
    .from(suppliers)
    .where(eq(suppliers.id, supplierId))
    .for("update");
  return row ? paymentDetailsOf(row) : null;
}

// One audit row (supplier / payment_details_updated) with only the changed
// fields; nothing when nothing changed. Returns whether a row was written.
export async function logSupplierPaymentDetailsChange(
  tx: Tx,
  supplier: { id: string; supplierNumber: string; name: string },
  before: Partial<SupplierPaymentDetails>,
  after: Partial<SupplierPaymentDetails>,
  userId: string | null
): Promise<boolean> {
  const change = supplierPaymentDetailsChange(before, after);
  if (!change) return false;
  await tx.insert(auditLog).values({
    entityType: SUPPLIER_PAYMENT_AUDIT_ENTITY,
    entityId: supplier.id,
    action: SUPPLIER_PAYMENT_AUDIT_ACTION,
    detail: { supplierNumber: supplier.supplierNumber, name: supplier.name, before: change.before, after: change.after },
    userId,
  });
  return true;
}

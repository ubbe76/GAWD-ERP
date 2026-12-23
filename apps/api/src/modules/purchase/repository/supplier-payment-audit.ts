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
import { asc, eq, inArray } from "drizzle-orm";
import { auditLog, suppliers, type Db, type Tx } from "@navet/db";
import { DEFAULT_PAYMENT_REPORTING_CODE, type SupplierPaymentContext, type SupplierPaymentDetails } from "@navet/shared";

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

const detailColumns = {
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
};

// A supplier with its details and what the rules for a payee abroad look at.
export interface SupplierWithPaymentDetails {
  id: string;
  supplierNumber: string;
  name: string;
  context: SupplierPaymentContext;
  details: SupplierPaymentDetails;
}
const supplierColumns = {
  id: suppliers.id,
  supplierNumber: suppliers.supplierNumber,
  name: suppliers.name,
  country: suppliers.country,
  address: suppliers.address,
  city: suppliers.city,
  ...detailColumns,
};
function withPaymentDetails(
  row: { id: string; supplierNumber: string; name: string; country: string | null; address: string | null; city: string | null } & Partial<SupplierPaymentDetails>
): SupplierWithPaymentDetails {
  return {
    id: row.id,
    supplierNumber: row.supplierNumber,
    name: row.name,
    context: { country: row.country ?? "SE", address: row.address ?? null, city: row.city ?? null },
    details: paymentDetailsOf(row),
  };
}

const CHUNK = 1000;

// Betaluppgifter's plan reads them by number, unlocked.
export async function supplierPaymentDetailsByNumber(db: Db | Tx, numbers: string[]): Promise<Map<string, SupplierWithPaymentDetails>> {
  const map = new Map<string, SupplierWithPaymentDetails>();
  const distinct = [...new Set(numbers)];
  for (let i = 0; i < distinct.length; i += CHUNK) {
    const rows = await db.select(supplierColumns).from(suppliers).where(inArray(suppliers.supplierNumber, distinct.slice(i, i + CHUNK)));
    for (const row of rows) map.set(row.supplierNumber, withPaymentDetails(row));
  }
  return map;
}

// Every supplier — also those without details — for the export.
export async function listSupplierPaymentDetails(db: Db | Tx, activeOnly: boolean): Promise<SupplierWithPaymentDetails[]> {
  const rows = await db
    .select(supplierColumns)
    .from(suppliers)
    .where(activeOnly ? eq(suppliers.active, true) : undefined);
  return rows.map(withPaymentDetails);
}

// Several suppliers' rows locked for the write, in id order — "before" for
// each of them (lockSupplierPaymentDetails for many).
export async function lockSuppliersPaymentDetails(tx: Tx, supplierIds: string[]): Promise<Map<string, SupplierWithPaymentDetails>> {
  const map = new Map<string, SupplierWithPaymentDetails>();
  const ids = [...new Set(supplierIds)].sort();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const rows = await tx.select(supplierColumns).from(suppliers).where(inArray(suppliers.id, ids.slice(i, i + CHUNK))).orderBy(asc(suppliers.id)).for("update");
    for (const row of rows) map.set(row.id, withPaymentDetails(row));
  }
  return map;
}

// The supplier's row locked for the write, with the details as they are.
// null = no such supplier.
export async function lockSupplierPaymentDetails(tx: Tx, supplierId: string): Promise<SupplierPaymentDetails | null> {
  const [row] = await tx
    .select(detailColumns)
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

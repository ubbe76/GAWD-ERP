// Betaluppgifter (import och export samlat, steg 2.7): how the suppliers are
// paid — bankgiro, account numbers, IBAN — as a file. A file type of its own,
// never columns of the supplier file: a changed account number is what a
// payment fraud looks like, so nothing here is written because it stood in a
// file. The review shows each supplier's old and new details, the user ticks
// the ones that are right, and commit writes those and only those.
//
// The tick is a fingerprint of exactly what was shown (paymentFingerprint):
// the supplier's number, the stored details, the new ones, and the country
// and address the rules for a payee abroad look at. Commit computes it again
// under the row lock (repository/supplier-payments.ts) and skips a supplier
// whose fingerprint is missing or no longer the same. A caller that sends no
// approvals gets nothing written.
//
// The rules are the card's (shared banking.ts), on the merged state. An
// empty cell leaves the field alone — the file cannot empty one.
import { createHash } from "node:crypto";
import {
  CHARGE_BEARERS,
  CHARGE_BEARER_LABELS,
  SUPPLIER_PAYMENT_METHODS,
  SUPPLIER_PAYMENT_METHOD_LABELS,
  normalizeSupplierPaymentDetails,
  supplierPaymentDetailsProblems,
  type ChargeBearer,
  type ImportApproval,
  type ImportChangeField,
  type SupplierPaymentDetails,
  type SupplierPaymentMethod,
} from "@navet/shared";
import {
  SUPPLIER_PAYMENT_DETAIL_KEYS,
  type SupplierPaymentDetailKey,
  type SupplierWithPaymentDetails,
} from "../../purchase/repository/supplier-payment-audit.js";
import {
  normalizeHeader,
  resolveColumns,
  suggestMapping,
  skippedRow,
  summarize,
  type ImportRowResult,
  type ImportSummary,
} from "./import.service.js";
import { rowNumberOf, type ImportPlanInput } from "./plan-input.js";

export const SUPPLIER_PAYMENT_IMPORT_FIELDS = ["supplierNumber", "name", ...SUPPLIER_PAYMENT_DETAIL_KEYS] as const;

// The column headings — also what the review and the log call the fields.
export const SUPPLIER_PAYMENT_FIELD_LABELS: Record<SupplierPaymentDetailKey, string> = {
  paymentMethod: "Betalningssätt",
  bankgiro: "Bankgiro",
  plusgiro: "Plusgiro",
  bankClearing: "Clearingnummer",
  bankAccountNumber: "Kontonummer",
  iban: "IBAN",
  bic: "BIC",
  foreignAccountNumber: "Utländskt kontonummer",
  clearingSystem: "Bank-id (typ)",
  clearingMemberId: "Bank-id",
  bankName: "Bankens namn",
  chargeBearer: "Avgiftsfördelning",
  paymentReportingCode: "Betalningskod",
};

export const SUPPLIER_PAYMENT_HEADER_ALIASES: Record<string, string> = {
  leverantor: "supplierNumber",
  leverantorsnummer: "supplierNumber",
  leverantorsnr: "supplierNumber",
  levnr: "supplierNumber",
  namn: "name",
  leverantorsnamn: "name",
  betalningssatt: "paymentMethod",
  betalsatt: "paymentMethod",
  bankgiro: "bankgiro",
  bankgironummer: "bankgiro",
  bankgironr: "bankgiro",
  plusgiro: "plusgiro",
  plusgironummer: "plusgiro",
  plusgironr: "plusgiro",
  clearingnummer: "bankClearing",
  clearingnr: "bankClearing",
  clearing: "bankClearing",
  kontonummer: "bankAccountNumber",
  kontonr: "bankAccountNumber",
  bankkonto: "bankAccountNumber",
  bankkontonummer: "bankAccountNumber",
  iban: "iban",
  ibannummer: "iban",
  bic: "bic",
  bicswift: "bic",
  swift: "bic",
  swiftbic: "bic",
  utlandsktkontonummer: "foreignAccountNumber",
  bankidtyp: "clearingSystem",
  bankid: "clearingMemberId",
  bankensnamn: "bankName",
  banknamn: "bankName",
  avgiftsfordelning: "chargeBearer",
  betalningskod: "paymentReportingCode",
};

export function suggestSupplierPaymentMapping(headers: string[]): Record<string, string | null> {
  return suggestMapping(headers, SUPPLIER_PAYMENT_HEADER_ALIASES);
}

// A supplier's number and how it is paid, and nothing else a supplier file
// has (detect.ts): the headings that name an account.
const ACCOUNT_FIELDS: readonly SupplierPaymentDetailKey[] = ["bankgiro", "plusgiro", "bankAccountNumber", "iban", "foreignAccountNumber"];
export const SUPPLIER_ACCOUNT_HEADINGS: ReadonlySet<string> = new Set(
  Object.entries(SUPPLIER_PAYMENT_HEADER_ALIASES)
    .filter(([, field]) => (ACCOUNT_FIELDS as readonly string[]).includes(field))
    .map(([heading]) => heading)
);

export interface SupplierPaymentImportDeps {
  supplierPaymentDetailsByNumber(numbers: string[]): Promise<Map<string, SupplierWithPaymentDetails>>;
}

export type SupplierPaymentPatch = Partial<Record<SupplierPaymentDetailKey, string>>;

export interface SupplierPaymentUpdatePlan {
  rowNumber: number;
  supplierId: string;
  patch: SupplierPaymentPatch;
  fingerprint: string;
}

export interface SupplierPaymentImportPlan {
  rows: ImportRowResult[];
  summary: ImportSummary;
  willCreate: { units: string[]; articleGroups: string[] };
  updates: SupplierPaymentUpdatePlan[];
  hasErrors: boolean;
}

export function mergedPaymentDetails(before: SupplierPaymentDetails, patch: SupplierPaymentPatch): SupplierPaymentDetails {
  return { ...before, ...patch } as SupplierPaymentDetails;
}

export function paymentFingerprint(supplier: SupplierWithPaymentDetails, patch: SupplierPaymentPatch): string {
  const after = mergedPaymentDetails(supplier.details, patch);
  return createHash("sha256")
    .update(
      JSON.stringify([
        supplier.supplierNumber,
        supplier.name,
        supplier.context.country,
        supplier.context.address,
        supplier.context.city,
        SUPPLIER_PAYMENT_DETAIL_KEYS.map((key) => supplier.details[key]),
        SUPPLIER_PAYMENT_DETAIL_KEYS.map((key) => after[key]),
      ])
    )
    .digest("hex");
}

// Something is stored about how the supplier is paid. Avgiftsfördelning and
// Betalningskod always have a value and say nothing of the account.
function hasPaymentDetails(details: SupplierPaymentDetails): boolean {
  return SUPPLIER_PAYMENT_DETAIL_KEYS.some((key) => key !== "chargeBearer" && key !== "paymentReportingCode" && details[key] !== null);
}

// As the export writes it, and the review shows it.
export function paymentDetailText(key: SupplierPaymentDetailKey, details: SupplierPaymentDetails): string | null {
  if (key === "paymentMethod") return details.paymentMethod === null ? null : SUPPLIER_PAYMENT_METHOD_LABELS[details.paymentMethod];
  if (key === "chargeBearer") return CHARGE_BEARER_LABELS[details.chargeBearer] ?? details.chargeBearer;
  return details[key];
}

// Functions, not tables made at load: normalizeHeader comes from
// import.service.ts, which imports this file (circular import).
function parsePaymentMethod(cell: string): SupplierPaymentMethod | null {
  const word = normalizeHeader(cell);
  if (word === "bg") return "bankgiro";
  if (word === "pg") return "plusgiro";
  return (
    SUPPLIER_PAYMENT_METHODS.find(
      (method) => word === normalizeHeader(method) || word === normalizeHeader(SUPPLIER_PAYMENT_METHOD_LABELS[method])
    ) ?? null
  );
}
function parseChargeBearer(cell: string): ChargeBearer | null {
  const word = normalizeHeader(cell);
  if (word === "sha") return "SHAR";
  if (word === "our") return "DEBT";
  return CHARGE_BEARERS.find((bearer) => word === normalizeHeader(bearer) || word === normalizeHeader(CHARGE_BEARER_LABELS[bearer])) ?? null;
}

// The payment method a new supplier's single account answers: a file with
// only Leverantörsnummer and Bankgiro is enough to be paid by.
function impliedMethod(patch: SupplierPaymentPatch): SupplierPaymentMethod | null {
  const methods: SupplierPaymentMethod[] = [];
  if (patch.bankgiro) methods.push("bankgiro");
  if (patch.plusgiro) methods.push("plusgiro");
  if (patch.bankClearing && patch.bankAccountNumber) methods.push("bank_account");
  if (patch.iban) methods.push("iban");
  if (patch.foreignAccountNumber) methods.push("foreign_account");
  return methods.length === 1 ? methods[0]! : null;
}

export async function planSupplierPaymentImport(
  input: ImportPlanInput,
  deps: SupplierPaymentImportDeps
): Promise<SupplierPaymentImportPlan> {
  const columns = resolveColumns(input.mapping, [...SUPPLIER_PAYMENT_IMPORT_FIELDS], ["supplierNumber"]);
  const records = input.rows.map((row) => {
    const record: Record<string, string> = {};
    columns.forEach((field, i) => {
      if (field) record[field] = (row[i] ?? "").trim();
    });
    return record;
  });
  const suppliers = await deps.supplierPaymentDetailsByNumber(records.map((record) => record["supplierNumber"] ?? "").filter((n) => n !== ""));

  const updates: SupplierPaymentUpdatePlan[] = [];
  const firstRow = new Map<string, number>();
  const rows = records.map((record, index): ImportRowResult => {
    const rowNumber = rowNumberOf(input, index);
    const errors: string[] = [];
    const warnings: string[] = [];
    const values: Record<string, unknown> = Object.fromEntries(Object.entries(record).filter(([, value]) => value !== ""));
    const number = record["supplierNumber"] ?? "";
    values["supplierNumber"] = number;
    const row = (): ImportRowResult => ({ rowNumber, action: "update", errors, warnings, values });

    if (number === "") {
      errors.push("Leverantörsnummer saknas");
      return row();
    }
    const supplier = suppliers.get(number);
    if (!supplier) {
      errors.push(`Leverantören ${number} finns inte`);
      return row();
    }
    const first = firstRow.get(number);
    if (first !== undefined) {
      errors.push(`Leverantören ${number} står redan på rad ${first}`);
      return row();
    }
    firstRow.set(number, rowNumber);

    const name = record["name"] ?? "";
    if (name !== "" && name.toLowerCase() !== supplier.name.trim().toLowerCase()) {
      warnings.push(`Leverantören ${number} heter ${supplier.name} i gawd, inte ${name}`);
    }
    if (input.skipExisting && hasPaymentDetails(supplier.details)) {
      return { ...skippedRow(rowNumber, "Leverantören har redan betaluppgifter", record), warnings };
    }

    const cells: SupplierPaymentPatch = {};
    for (const key of SUPPLIER_PAYMENT_DETAIL_KEYS) {
      const cell = record[key] ?? "";
      if (cell === "") continue;
      if (key === "paymentMethod") {
        const method = parsePaymentMethod(cell);
        if (method) cells.paymentMethod = method;
        else errors.push(`Okänt betalningssätt "${cell}" — ange ${SUPPLIER_PAYMENT_METHODS.map((m) => SUPPLIER_PAYMENT_METHOD_LABELS[m]).join(", ")}`);
      } else if (key === "chargeBearer") {
        const bearer = parseChargeBearer(cell);
        if (bearer) cells.chargeBearer = bearer;
        else errors.push(`Okänd avgiftsfördelning "${cell}" — ange SHA eller OUR`);
      } else {
        cells[key] = cell;
      }
    }
    if ((cells.bankName ?? "").length > 70) errors.push("Bankens namn är för långt (max 70 tecken)");
    if (errors.length > 0) return row();

    // A cell of only spaces and hyphens normalizes to null: nothing filled in.
    const normalized = normalizeSupplierPaymentDetails(cells);
    const patch: SupplierPaymentPatch = {};
    for (const key of SUPPLIER_PAYMENT_DETAIL_KEYS) {
      const value = normalized[key];
      if (value !== undefined && value !== null && value !== supplier.details[key]) patch[key] = value;
    }
    // Nothing differs: nothing to approve, and nothing to hold against a
    // supplier whose stored details would not pass today.
    if (Object.keys(patch).length === 0) return row();

    if (patch.paymentMethod === undefined && supplier.details.paymentMethod === null) {
      const implied = impliedMethod(patch);
      if (implied) patch.paymentMethod = implied;
      else warnings.push("Betalningssätt saknas — leverantören kan inte betalas via betalfil förrän det är valt");
    }
    const after = mergedPaymentDetails(supplier.details, patch);
    const problems = Object.values(supplierPaymentDetailsProblems(after, supplier.context));
    if (problems.length > 0) {
      errors.push(...problems);
      return row();
    }

    const fingerprint = paymentFingerprint(supplier, patch);
    const fields = SUPPLIER_PAYMENT_DETAIL_KEYS.filter((key) => patch[key] !== undefined).map(
      (key): ImportChangeField => ({
        field: key,
        label: SUPPLIER_PAYMENT_FIELD_LABELS[key],
        before: paymentDetailText(key, supplier.details),
        after: paymentDetailText(key, after),
      })
    );
    const approval: ImportApproval = { fingerprint, replaces: hasPaymentDetails(supplier.details), fields };
    updates.push({ rowNumber, supplierId: supplier.id, patch, fingerprint });
    return { ...row(), values: { ...values, name: supplier.name }, approval };
  });

  const summary = summarize(rows);
  return { rows, summary, willCreate: { units: [], articleGroups: [] }, updates, hasErrors: summary.error > 0 };
}

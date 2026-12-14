import { z } from "zod";
import { businessDateSchema } from "./business-date.js";
import { blankSafe, numericMax, optionalText } from "./coerce.js";
import { listQuerySchema, sortParam } from "./list.js";

// Leasingavtal (Ekonomi, migration 0253) — the register of leased machines,
// vehicles and equipment. The register books nothing; everything about what
// is paid and what is left is derived from the payment plan at read time
// (apps/api/src/modules/economy/service/leasing-calc.ts).

export const LEASING_OBJECT_TYPES = ["machine", "vehicle", "it_office", "other"] as const;
export const leasingObjectTypeSchema = z.enum(LEASING_OBJECT_TYPES);
export type LeasingObjectType = z.infer<typeof leasingObjectTypeSchema>;
export const LEASING_OBJECT_TYPE_LABELS: Record<LeasingObjectType, string> = {
  machine: "Maskin",
  vehicle: "Fordon",
  it_office: "IT och kontor",
  other: "Övrigt",
};

export const LEASING_PAYMENT_INTERVALS = ["month", "quarter", "year"] as const;
export const leasingPaymentIntervalSchema = z.enum(LEASING_PAYMENT_INTERVALS);
export type LeasingPaymentInterval = z.infer<typeof leasingPaymentIntervalSchema>;
export const LEASING_PAYMENT_INTERVAL_LABELS: Record<LeasingPaymentInterval, string> = {
  month: "Månad",
  quarter: "Kvartal",
  year: "År",
};
// How many months one payment covers.
export const LEASING_INTERVAL_MONTHS: Record<LeasingPaymentInterval, number> = { month: 1, quarter: 3, year: 12 };

export const LEASING_END_OUTCOMES = ["returned", "bought_out", "other"] as const;
export const leasingEndOutcomeSchema = z.enum(LEASING_END_OUTCOMES);
export type LeasingEndOutcome = z.infer<typeof leasingEndOutcomeSchema>;
export const LEASING_END_OUTCOME_LABELS: Record<LeasingEndOutcome, string> = {
  returned: "Återlämnat",
  bought_out: "Utköpt",
  other: "Annat",
};

// Derived, never stored. ONE definition: the pure leasingStatus
// (leasing-calc.ts) and its SQL twin (leasing-status.ts), which the list's
// filter and the alert share.
export const LEASING_STATUSES = ["active", "expiring", "expired", "ended"] as const;
export type LeasingStatus = (typeof LEASING_STATUSES)[number];
export const LEASING_STATUS_LABELS: Record<LeasingStatus, string> = {
  active: "Aktivt",
  expiring: "Löper ut snart",
  expired: "Utgånget",
  ended: "Avslutat",
};

// The list's status filter: the four statuses plus `attention` (expiring ∪
// expired — exactly the alert's rows) and `open` (everything not ended).
export const LEASING_STATUS_FILTERS = ["active", "expiring", "expired", "attention", "ended", "open"] as const;
export const leasingStatusFilterSchema = z.enum(LEASING_STATUS_FILTERS);
export type LeasingStatusFilter = z.infer<typeof leasingStatusFilterSchema>;

export const LEASING_TERM_MONTHS_MAX = 360;
export const LEASING_NOTICE_MONTHS_MAX = 36;

const amountSchema = blankSafe(z.coerce.number().min(0).max(numericMax(14, 2)));
const termMonthsSchema = blankSafe(z.coerce.number().int().min(1).max(LEASING_TERM_MONTHS_MAX));
const noticeMonthsSchema = blankSafe(z.coerce.number().int().min(1).max(LEASING_NOTICE_MONTHS_MAX));

// The two rules that span fields — also CHECKs in the table. Exported so the
// service can run them on the merged row of a PATCH. Returns the field at
// fault, or null.
export function leasingTermProblem(values: {
  termMonths: number;
  paymentInterval: LeasingPaymentInterval;
  noticeMonths?: number | null;
}): { field: "termMonths" | "noticeMonths"; message: string } | null {
  const intervalMonths = LEASING_INTERVAL_MONTHS[values.paymentInterval];
  if (values.termMonths % intervalMonths !== 0) {
    return { field: "termMonths", message: `termMonths must be a multiple of ${intervalMonths} for the payment interval` };
  }
  if (values.noticeMonths != null && values.noticeMonths >= values.termMonths) {
    return { field: "noticeMonths", message: "noticeMonths must be less than termMonths" };
  }
  return null;
}

const contractFields = {
  objectName: z.string().trim().min(1).max(200),
  objectType: leasingObjectTypeSchema,
  // Reg.-/serienummer.
  identifier: optionalText(100),
  // Leasegivare — a supplier from the register.
  supplierId: z.string().uuid().nullable(),
  supplierContractNumber: optionalText(100),
  startDate: businessDateSchema,
  termMonths: termMonthsSchema,
  paymentInterval: leasingPaymentIntervalSchema,
  // Avgift exkl. moms, per payment.
  paymentAmount: amountSchema,
  // Första avgiften (om förhöjd); null = the same as the others.
  firstPaymentAmount: amountSchema.nullable(),
  residualValue: amountSchema,
  noticeMonths: noticeMonthsSchema.nullable(),
  // The återkommande verifikat that books the fee; one post belongs to at
  // most one contract (409 leasing-recurring-already-linked).
  recurringVerificationId: z.string().uuid().nullable(),
  note: optionalText(5000),
};

export const createLeasingContractSchema = z
  .object({
    ...contractFields,
    objectType: contractFields.objectType.default("other"),
    identifier: contractFields.identifier.optional(),
    supplierId: contractFields.supplierId.optional(),
    supplierContractNumber: contractFields.supplierContractNumber.optional(),
    paymentInterval: contractFields.paymentInterval.default("month"),
    firstPaymentAmount: contractFields.firstPaymentAmount.optional(),
    residualValue: contractFields.residualValue.default(0),
    noticeMonths: contractFields.noticeMonths.optional(),
    recurringVerificationId: contractFields.recurringVerificationId.optional(),
    note: contractFields.note.optional(),
  })
  .superRefine((data, ctx) => {
    const problem = leasingTermProblem(data);
    if (problem) ctx.addIssue({ code: "custom", message: problem.message, path: [problem.field] });
  });
export type CreateLeasingContractInput = z.infer<typeof createLeasingContractSchema>;

// Partial by shape; the cross-field rules are run by the service on the
// merged row (a patch alone cannot see the stored term or interval).
export const updateLeasingContractSchema = z
  .object(contractFields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");
export type UpdateLeasingContractInput = z.infer<typeof updateLeasingContractSchema>;

// Avsluta avtal.
export const endLeasingContractSchema = z.object({
  endedOn: businessDateSchema,
  outcome: leasingEndOutcomeSchema,
});
export type EndLeasingContractInput = z.infer<typeof endLeasingContractSchema>;

export const listLeasingContractsQuerySchema = listQuerySchema.extend({
  status: leasingStatusFilterSchema.optional(),
  objectType: leasingObjectTypeSchema.optional(),
  // Sortering (sortParam): the columns that sort in SQL. Kvar att betala is
  // computed from the payment plan after the query and has no key.
  sort: sortParam(["contractNumber", "objectName", "objectType", "supplierName", "startDate", "endDate", "perMonth", "residualValue"]),
});
export type ListLeasingContractsQuery = z.infer<typeof listLeasingContractsQuerySchema>;

// --- The API's answers (the web mirrors these in its own types) ---

export interface LeasingContractFields {
  id: string;
  contractNumber: string;
  objectName: string;
  objectType: LeasingObjectType;
  identifier: string | null;
  supplierId: string | null;
  supplierName: string | null;
  supplierContractNumber: string | null;
  startDate: string;
  termMonths: number;
  paymentInterval: LeasingPaymentInterval;
  paymentAmount: number;
  firstPaymentAmount: number | null;
  residualValue: number;
  noticeMonths: number | null;
  // Generated in Postgres.
  endDate: string;
  noticeDate: string | null;
  recurringVerificationId: string | null;
  endedOn: string | null;
  endOutcome: LeasingEndOutcome | null;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  // Derived.
  status: LeasingStatus;
  perMonth: number;
  remainingAmount: number;
  remainingPayments: number;
}

export interface LeasingContractListRow extends LeasingContractFields {
  fileCount: number;
}

// Over every contract that is not ended — independent of filter and page.
export interface LeasingContractSummary {
  count: number;
  perMonth: number;
  remainingAmount: number;
  residualValue: number;
}

export interface LeasingContractList {
  rows: LeasingContractListRow[];
  total: number;
  summary: LeasingContractSummary;
}

export interface LeasingPayment {
  date: string;
  amount: number;
  // True while the payment is still to come (its date is after today and the
  // contract is not ended).
  due: boolean;
  // True for a payment after the day an ended contract ended: never paid and
  // never coming (neither Betald nor Kommande).
  cancelled: boolean;
}

export interface LeasingContractFile {
  id: string;
  contractId: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  uploadedBy: string | null;
  createdAt: string;
}

export type LeasingRecurringRunStatus = "created" | "failed" | "skipped";

export interface LeasingRecurringRun {
  id: string;
  month: string;
  status: LeasingRecurringRunStatus;
  error: string | null;
  verificationId: string | null;
  // Series + year + number; null for a draft or a run without a verification.
  verificationNumber: string | null;
  verificationStatus: "draft" | "booked" | null;
  // The verification's debit total; null without a verification.
  amount: number | null;
}

export interface LeasingRecurring {
  id: string;
  templateId: string;
  templateName: string;
  dayOfMonth: number | null;
  mode: "draft" | "book";
  startMonth: string;
  endMonth: string | null;
  active: boolean;
  // Newest month first.
  runs: LeasingRecurringRun[];
  // The created verifications: how many and their debit total.
  bookedCount: number;
  bookedAmount: number;
}

export const LEASING_WARNING_CODES = ["recurring-continues-after-end", "recurring-active-after-ended", "recurring-starts-after-start"] as const;
export type LeasingWarningCode = (typeof LEASING_WARNING_CODES)[number];
export interface LeasingWarning {
  code: LeasingWarningCode;
  message: string;
}

export interface LeasingContractDetail extends LeasingContractFields {
  payments: LeasingPayment[];
  totalCost: number;
  paidAmount: number;
  files: LeasingContractFile[];
  recurring: LeasingRecurring | null;
  warnings: LeasingWarning[];
}

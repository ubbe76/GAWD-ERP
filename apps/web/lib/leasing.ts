// Mirror of @navet/shared's leasing types and labels (the web cannot import
// @navet/shared — Turbopack vs .js-suffix imports). Source of truth:
// packages/shared/src/leasing.ts.
export type LeasingObjectType = "machine" | "vehicle" | "it_office" | "other";
export type LeasingPaymentInterval = "month" | "quarter" | "year";
export type LeasingEndOutcome = "returned" | "bought_out" | "other";
export type LeasingStatus = "active" | "expiring" | "expired" | "ended";

export const LEASING_OBJECT_TYPE_LABELS: Record<LeasingObjectType, string> = {
  machine: "Maskin",
  vehicle: "Fordon",
  it_office: "IT och kontor",
  other: "Övrigt",
};

export const LEASING_PAYMENT_INTERVAL_LABELS: Record<LeasingPaymentInterval, string> = {
  month: "Månad",
  quarter: "Kvartal",
  year: "År",
};

export const LEASING_END_OUTCOME_LABELS: Record<LeasingEndOutcome, string> = {
  returned: "Återlämnat",
  bought_out: "Utköpt",
  other: "Annat",
};

export const LEASING_STATUS_LABELS: Record<LeasingStatus, string> = {
  active: "Aktivt",
  expiring: "Löper ut snart",
  expired: "Utgånget",
  ended: "Avslutat",
};

export const LEASING_RUN_STATUS_LABELS = { created: "Skapad", failed: "Misslyckades", skipped: "Hoppades över" } as const;

export const LEASING_TERM_MONTHS_MAX = 360;
export const LEASING_NOTICE_MONTHS_MAX = 36;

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
  endDate: string;
  noticeDate: string | null;
  recurringVerificationId: string | null;
  endedOn: string | null;
  endOutcome: LeasingEndOutcome | null;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  status: LeasingStatus;
  perMonth: number;
  remainingAmount: number;
  remainingPayments: number;
}

export interface LeasingContractListRow extends LeasingContractFields {
  fileCount: number;
}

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
  due: boolean;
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

export interface LeasingRecurringRun {
  id: string;
  month: string;
  status: "created" | "failed" | "skipped";
  error: string | null;
  verificationId: string | null;
  verificationNumber: string | null;
  verificationStatus: "draft" | "booked" | null;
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
  runs: LeasingRecurringRun[];
  bookedCount: number;
  bookedAmount: number;
}

export interface LeasingContractDetail extends LeasingContractFields {
  payments: LeasingPayment[];
  totalCost: number;
  paidAmount: number;
  files: LeasingContractFile[];
  recurring: LeasingRecurring | null;
  warnings: { code: string; message: string }[];
}

export interface LeasingRecurringOption {
  id: string;
  templateId: string;
  templateName: string;
  dayOfMonth: number | null;
  mode: "draft" | "book";
  startMonth: string;
  endMonth: string | null;
  active: boolean;
  contractId: string | null;
  contractNumber: string | null;
}

// The list's URL → API status filter. The web's four choices: Ej avslutade
// (`open`, also no, an empty or an unknown parameter), Att åtgärda
// (`attention`), Avslutade (`ended`) and Alla (`all` = no filter, ""). The
// export link uses it too, so the file has the list's rows.
const LEASING_LIST_STATUSES = ["open", "attention", "ended"] as const;

export function leasingListStatus(param: string | string[] | null | undefined): string {
  const value = Array.isArray(param) ? param[0] : param;
  if (value === "all") return "";
  return (LEASING_LIST_STATUSES as readonly (string | null | undefined)[]).includes(value) ? value! : "open";
}

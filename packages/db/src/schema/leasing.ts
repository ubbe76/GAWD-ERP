import { sql } from "drizzle-orm";
import {
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { recurringVerifications } from "./manual-bookkeeping";
import { suppliers } from "./purchase";

// Same local bytea helper as the other schema files.
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// Leasingavtal (Ekonomi, migration 0253). A register of leased machines,
// vehicles and equipment: the fee, the term, the residual value and the
// contract as a file. The register NEVER books anything — the fee is booked
// by an Återkommande verifikat the contract may point at — and stores no
// balance: what is left to pay is derived from the payment plan at read time
// (leasing-calc.ts), the end date and the last day to give notice are
// generated columns so they can never drift from start_date/term_months.

export const leasingObjectTypeEnum = pgEnum("leasing_object_type", ["machine", "vehicle", "it_office", "other"]);
export const leasingPaymentIntervalEnum = pgEnum("leasing_payment_interval", ["month", "quarter", "year"]);
export const leasingEndOutcomeEnum = pgEnum("leasing_end_outcome", ["returned", "bought_out", "other"]);

export const leasingContracts = pgTable(
  "leasing_contracts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // LE-1, LE-2, … — number_series key "leasing_contract", allocated inside
    // the insert transaction (document-series convention in number-series.ts).
    contractNumber: varchar("contract_number", { length: 20 }).notNull().unique(),
    objectName: varchar("object_name", { length: 200 }).notNull(),
    objectType: leasingObjectTypeEnum("object_type").notNull().default("other"),
    // Reg.-/serienummer.
    identifier: varchar("identifier", { length: 100 }),
    // Leasegivare.
    supplierId: uuid("supplier_id").references(() => suppliers.id, { onDelete: "restrict" }),
    supplierContractNumber: varchar("supplier_contract_number", { length: 100 }),
    startDate: date("start_date").notNull(),
    termMonths: integer("term_months").notNull(),
    paymentInterval: leasingPaymentIntervalEnum("payment_interval").notNull().default("month"),
    // Avgift exkl. moms, per payment.
    paymentAmount: numeric("payment_amount", { precision: 14, scale: 2 }).notNull(),
    // Första avgiften (om förhöjd); null = the same as the others.
    firstPaymentAmount: numeric("first_payment_amount", { precision: 14, scale: 2 }),
    residualValue: numeric("residual_value", { precision: 14, scale: 2 }).notNull().default("0"),
    // Uppsägningstid; null = none given.
    noticeMonths: integer("notice_months"),
    // Slutdatum: the last day of the term. date + interval clamps to the
    // month's last day (31 Jan + 1 month = 28/29 Feb) — leasing-calc.ts's
    // addMonthsToDate clamps the same way.
    endDate: date("end_date").generatedAlwaysAs(
      sql`(("start_date" + make_interval(months => "term_months")) - interval '1 day')::date`
    ),
    // Sista dag att säga upp; null without an uppsägningstid.
    noticeDate: date("notice_date").generatedAlwaysAs(
      sql`(("start_date" + make_interval(months => "term_months" - "notice_months")) - interval '1 day')::date`
    ),
    // Återkommande verifikat that books the fee. One post belongs to at most
    // one contract (the unique index below); deleting the post clears it.
    recurringVerificationId: uuid("recurring_verification_id"),
    // Avsluta avtal.
    endedOn: date("ended_on"),
    endOutcome: leasingEndOutcomeEnum("end_outcome"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Named here: the generated name is longer than Postgres' 63 characters.
    foreignKey({
      name: "leasing_contracts_recurring_verification_fk",
      columns: [table.recurringVerificationId],
      foreignColumns: [recurringVerifications.id],
    }).onDelete("set null"),
    uniqueIndex("leasing_contracts_recurring_unique").on(table.recurringVerificationId),
    index("idx_leasing_contracts_supplier").on(table.supplierId),
    check("leasing_contract_term", sql`${table.termMonths} BETWEEN 1 AND 360`),
    // The term is a whole number of payments.
    check(
      "leasing_contract_term_interval",
      sql`${table.termMonths} % (CASE ${table.paymentInterval} WHEN 'quarter' THEN 3 WHEN 'year' THEN 12 ELSE 1 END) = 0`
    ),
    check("leasing_contract_payment_amount", sql`${table.paymentAmount} >= 0`),
    check("leasing_contract_first_payment_amount", sql`${table.firstPaymentAmount} IS NULL OR ${table.firstPaymentAmount} >= 0`),
    check("leasing_contract_residual_value", sql`${table.residualValue} >= 0`),
    check(
      "leasing_contract_notice",
      sql`${table.noticeMonths} IS NULL OR (${table.noticeMonths} BETWEEN 1 AND 36 AND ${table.noticeMonths} < ${table.termMonths})`
    ),
    check("leasing_contract_end_pair", sql`(${table.endedOn} IS NULL) = (${table.endOutcome} IS NULL)`),
  ]
);

// Avtalet som fil. Same shape as deviation_files; not räkenskapsinformation,
// so a wrongly uploaded file can be removed (logged in the audit log).
// Listings never select `data`.
export const leasingContractFiles = pgTable(
  "leasing_contract_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references(() => leasingContracts.id, { onDelete: "cascade" }),
    filename: varchar("filename", { length: 255 }).notNull(),
    contentType: varchar("content_type", { length: 100 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: varchar("sha256", { length: 64 }).notNull(),
    data: bytea("data").notNull(),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_leasing_contract_files_contract").on(table.contractId)]
);

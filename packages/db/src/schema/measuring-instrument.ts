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
import { employees } from "./timereport";

// Same local bytea helper as the other schema files.
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// Mätinstrument med kalibrering (Kvalitet, migration 0262). The instrument's
// status, its next calibration and who has it now are never stored on it:
// the status is derived from the latest calibration (instrument-status.ts),
// the holder is the assignment without a returned_on.

// Godkänd / Godkänd efter justering / Underkänd.
export const instrumentCalibrationResultEnum = pgEnum("instrument_calibration_result", ["approved", "adjusted", "rejected"]);

export const measuringInstruments = pgTable(
  "measuring_instruments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // The number the instrument is marked with, or MI-1, MI-2 … from
    // number_series "measuring_instrument" — a register series: it steps over
    // the numbers the user chose (instrument-number.ts).
    number: varchar("number", { length: 30 }).notNull().unique(),
    // Benämning.
    name: varchar("name", { length: 200 }).notNull(),
    type: varchar("type", { length: 100 }),
    manufacturer: varchar("manufacturer", { length: 100 }),
    model: varchar("model", { length: 100 }),
    serialNumber: varchar("serial_number", { length: 100 }),
    // Mätområde / Upplösning — as written on the instrument ("0–150 mm").
    measuringRange: varchar("measuring_range", { length: 100 }),
    resolution: varchar("resolution", { length: 100 }),
    // Förvaras.
    location: varchar("location", { length: 100 }),
    note: text("note"),
    // null = Kalibreras inte.
    calibrationIntervalMonths: integer("calibration_interval_months"),
    // Tillåten avvikelse: ± this much, in deviation_unit. null = not given.
    permittedDeviation: numeric("permitted_deviation", { precision: 12, scale: 6, mode: "number" }),
    // Enhet för avvikelse ("mm", "%") — of the calibrations' deviations too.
    deviationUnit: varchar("deviation_unit", { length: 20 }),
    blockedOn: date("blocked_on"),
    blockReason: varchar("block_reason", { length: 500 }),
    retiredOn: date("retired_on"),
    retireReason: varchar("retire_reason", { length: 500 }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "measuring_instruments_interval",
      sql`${table.calibrationIntervalMonths} IS NULL OR ${table.calibrationIntervalMonths} BETWEEN 1 AND 120`
    ),
    check("measuring_instruments_permitted_deviation", sql`${table.permittedDeviation} > 0`),
    check("measuring_instruments_blocked_pair", sql`(${table.blockedOn} IS NULL) = (${table.blockReason} IS NULL)`),
    check("measuring_instruments_retired_pair", sql`(${table.retiredOn} IS NULL) = (${table.retireReason} IS NULL)`),
  ]
);

export const instrumentCalibrations = pgTable(
  "instrument_calibrations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    instrumentId: uuid("instrument_id").notNull(),
    calibratedOn: date("calibrated_on").notNull(),
    result: instrumentCalibrationResultEnum("result").notNull(),
    // Avvikelse: how much the instrument was off, with its sign, before any
    // adjustment, in the instrument's deviation_unit. null = not measured.
    deviation: numeric("deviation", { precision: 12, scale: 6, mode: "number" }),
    // Utförd av — a lab or a person, free text.
    performedBy: varchar("performed_by", { length: 200 }),
    certificateNumber: varchar("certificate_number", { length: 100 }),
    // null = according to the instrument's interval.
    nextDueOn: date("next_due_on"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Named here: the generated name is longer than Postgres' 63 characters.
    foreignKey({
      name: "instrument_calibrations_instrument_fk",
      columns: [table.instrumentId],
      foreignColumns: [measuringInstruments.id],
    }).onDelete("cascade"),
    // Senaste kalibrering: calibrated_on, created_at, id — the order of the
    // one definition (instrument-status-sql.ts).
    index("idx_instrument_calibrations_latest").on(table.instrumentId, table.calibratedOn, table.createdAt, table.id),
    check("instrument_calibrations_next_due", sql`${table.nextDueOn} IS NULL OR ${table.nextDueOn} > ${table.calibratedOn}`),
  ]
);

// Vem som har och har haft instrumentet. The open row (returned_on null) is
// the holder; the partial unique index allows one per instrument. A deleted
// employee leaves the row without a name, an anonymized one keeps the
// anonymized name and gets no new rows (trigger in 0262, SQLSTATE NV002).
export const instrumentAssignments = pgTable(
  "instrument_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    instrumentId: uuid("instrument_id").notNull(),
    employeeId: uuid("employee_id").references(() => employees.id, { onDelete: "set null" }),
    assignedOn: date("assigned_on").notNull(),
    returnedOn: date("returned_on"),
    assignedBy: uuid("assigned_by").references(() => users.id, { onDelete: "set null" }),
    returnedBy: uuid("returned_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "instrument_assignments_instrument_fk",
      columns: [table.instrumentId],
      foreignColumns: [measuringInstruments.id],
    }).onDelete("cascade"),
    uniqueIndex("instrument_assignments_one_open")
      .on(table.instrumentId)
      .where(sql`${table.returnedOn} IS NULL`),
    index("idx_instrument_assignments_instrument").on(table.instrumentId),
    index("idx_instrument_assignments_employee").on(table.employeeId),
    check("instrument_assignments_dates", sql`${table.returnedOn} IS NULL OR ${table.returnedOn} >= ${table.assignedOn}`),
  ]
);

// Filer: calibration_id null = the instrument's own file (manual, photo),
// otherwise the calibration's certificate (intyg). Same shape as
// leasing_contract_files. Listings never select `data`.
export const instrumentFiles = pgTable(
  "instrument_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    instrumentId: uuid("instrument_id")
      .notNull()
      .references(() => measuringInstruments.id, { onDelete: "cascade" }),
    calibrationId: uuid("calibration_id").references(() => instrumentCalibrations.id, { onDelete: "cascade" }),
    filename: varchar("filename", { length: 255 }).notNull(),
    contentType: varchar("content_type", { length: 100 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: varchar("sha256", { length: 64 }).notNull(),
    data: bytea("data").notNull(),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_instrument_files_instrument").on(table.instrumentId),
    index("idx_instrument_files_calibration").on(table.calibrationId),
  ]
);

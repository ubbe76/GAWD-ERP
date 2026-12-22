import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { users } from "./auth";

// Importloggen (System → Importera och exportera → Logg, migration 0258):
// one row per committed import file, written in the SAME transaction as the
// file's rows — a failed import leaves no row. The counts are what the file
// changed, read from the entity's export before and after (gammalt → nytt);
// `changes` is the list itself (at most IMPORT_CHANGES_MAX entries) and is
// set to null after IMPORT_LOG_CHANGES_MONTHS months (it can hold personal
// data) — the row with its counts stays.
export const importLog = pgTable(
  "import_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    // An ImportEntity (packages/shared import.ts).
    entity: varchar("entity", { length: 40 }).notNull(),
    // Null = an API call that named no file.
    fileName: varchar("file_name", { length: 255 }),
    rowCount: integer("row_count").notNull(),
    createdCount: integer("created_count").notNull(),
    changedCount: integer("changed_count").notNull(),
    removedCount: integer("removed_count").notNull(),
    unchangedCount: integer("unchanged_count").notNull(),
    skippedCount: integer("skipped_count").notNull(),
    // The file's settings (skipExisting, updateExisting …) as they were sent.
    options: jsonb("options").notNull().default(sql`'{}'::jsonb`),
    // ImportChange[]; null = removed by the retention job.
    changes: jsonb("changes"),
  },
  (table) => [
    index("idx_import_log_created_at").on(table.createdAt),
    // The retention job's read: rows that still carry their list.
    index("idx_import_log_with_changes").on(table.createdAt).where(sql`${table.changes} IS NOT NULL`),
  ]
);

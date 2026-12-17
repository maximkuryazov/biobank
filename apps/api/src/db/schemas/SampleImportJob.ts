import { sql } from "drizzle-orm";
import {
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export type SampleImportJobStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed";

export const SAMPLE_IMPORT_ROW_KINDS = ["duplicate", "error"] as const;
export type SampleImportRowKind = (typeof SAMPLE_IMPORT_ROW_KINDS)[number];

export const SampleImportJob = pgTable(
  "sample_import_jobs",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    owner_username: text().notNull(),
    owner_role: text().notNull(),
    filename: text().notNull(),
    status: text().$type<SampleImportJobStatus>().notNull().default("pending"),
    source_file: bytea(),
    result_file: bytea(),
    total_rows: integer().notNull().default(0),
    processed_rows: integer().notNull().default(0),
    imported_rows: integer().notNull().default(0),
    failed_rows: integer().notNull().default(0),
    duplicate_rows: integer().notNull().default(0),
    error_message: text(),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    started_at: timestamp({ withTimezone: true }),
    completed_at: timestamp({ withTimezone: true }),
    updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("sample_import_jobs_owner_created_idx").on(
      table.owner_username,
      table.created_at,
    ),
    index("sample_import_jobs_status_created_idx").on(
      table.status,
      table.created_at,
    ),
  ],
);

export const SampleImportError = pgTable(
  "sample_import_errors",
  {
    id: serial().primaryKey(),
    job_id: uuid()
      .notNull()
      .references(() => SampleImportJob.id, { onDelete: "cascade" }),
    row_number: integer().notNull(),
    row_data: jsonb().$type<Record<string, string>>().notNull(),
    reason: text().notNull(),
    kind: text().$type<SampleImportRowKind>().notNull(),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("sample_import_errors_job_row_uniq").on(
      table.job_id,
      table.row_number,
    ),
    check(
      "sample_import_errors_kind_check",
      sql`${table.kind} IN ('duplicate', 'error')`,
    ),
  ],
);

export type SampleImportJobSelect = typeof SampleImportJob.$inferSelect;
export type SampleImportErrorInsert = typeof SampleImportError.$inferInsert;

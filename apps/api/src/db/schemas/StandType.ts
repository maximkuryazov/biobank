import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const StandType = pgTable(
  "stand_types",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    name: text().notNull(),
    manufacturer: text(),
    rows: integer().notNull(),
    columns: integer().notNull(),
    notes: text(),
    deleted_at: timestamp({ withTimezone: true }),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [
      index("stand_types_deleted_at_idx")
        .on(table.deleted_at)
        .where(sql`${table.deleted_at} IS NULL`),
    ];
  },
);

export type StandTypeInsert = typeof StandType.$inferInsert;
export type StandTypeSelect = typeof StandType.$inferSelect;

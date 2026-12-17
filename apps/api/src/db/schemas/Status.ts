import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const Status = pgTable(
  "statuses",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    name: text().notNull(),
    description: text(),
    is_terminal: boolean().notNull().default(false),
    deleted_at: timestamp({ withTimezone: true }),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [
      uniqueIndex("statuses_name_active_uniq")
        .on(table.name)
        .where(sql`${table.deleted_at} IS NULL`),
      index("statuses_created_at_idx").on(table.created_at),
    ];
  },
);

export type StatusInsert = typeof Status.$inferInsert;
export type StatusSelect = typeof Status.$inferSelect;

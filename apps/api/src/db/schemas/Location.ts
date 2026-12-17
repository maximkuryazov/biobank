import { sql } from "drizzle-orm";
import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const Location = pgTable(
  "locations",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    name: text().notNull(),
    description: text(),
    deleted_at: timestamp({ withTimezone: true }),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [
      uniqueIndex("locations_name_active_uniq")
        .on(table.name)
        .where(sql`${table.deleted_at} IS NULL`),
      index("locations_created_at_idx").on(table.created_at),
    ];
  },
);

export type LocationInsert = typeof Location.$inferInsert;
export type LocationSelect = typeof Location.$inferSelect;

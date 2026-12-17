import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { Location } from "./Location";

export const BiobankStorage = pgTable(
  "biobank_storages",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    name: text().notNull(),
    description: text(),
    location_id: uuid().references(() => Location.id, {
      onDelete: "set null",
    }),
    temperature: integer(),
    deleted_at: timestamp({ withTimezone: true }),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [
      uniqueIndex("biobank_storages_name_active_uniq")
        .on(table.name)
        .where(sql`${table.deleted_at} IS NULL`),
      index("biobank_storages_location_id_idx").on(table.location_id),
      index("biobank_storages_created_at_idx").on(table.created_at),
    ];
  },
);

export type BiobankStorageInsert = typeof BiobankStorage.$inferInsert;
export type BiobankStorageSelect = typeof BiobankStorage.$inferSelect;

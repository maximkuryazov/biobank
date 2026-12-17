import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { BiobankStorage } from "./BiobankStorage";
import { Location } from "./Location";
import { StandType } from "./StandType";

export const standStatusEnum = pgEnum("stand_status", [
  "filling",
  "full",
  "sealed",
]);

export const Stand = pgTable(
  "stands",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    barcode: text().notNull(),
    location_id: uuid().references(() => Location.id, {
      onDelete: "restrict",
    }),
    biobank_storage_id: uuid().references(() => BiobankStorage.id, {
      onDelete: "set null",
    }),
    stand_type_id: uuid().references(() => StandType.id, {
      onDelete: "set null",
    }),
    capacity: integer().notNull(),
    current_count: integer().notNull().default(0),
    stand_status: standStatusEnum().notNull().default("filling"),
    rows: integer(),
    columns: integer(),
    notes: text(),
    rack: text(),
    shelf: text(),
    cell: text(),
    deleted_at: timestamp({ withTimezone: true }),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [
      uniqueIndex("stands_barcode_active_uniq")
        .on(table.barcode)
        .where(sql`${table.deleted_at} IS NULL`),
      index("stands_location_id_idx").on(table.location_id),
      index("stands_biobank_storage_id_idx").on(table.biobank_storage_id),
      index("stands_created_at_idx").on(table.created_at),
      check("stands_capacity_check", sql`${table.capacity} > 0`),
      check(
        "stands_current_count_check",
        sql`${table.current_count} >= 0 AND ${table.current_count} <= ${table.capacity}`,
      ),
    ];
  },
);

export type StandInsert = typeof Stand.$inferInsert;
export type StandSelect = typeof Stand.$inferSelect;

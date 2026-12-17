import { sql } from "drizzle-orm";
import {
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  boolean,
  integer,
} from "drizzle-orm/pg-core";
import { Location } from "./Location";
import { Status } from "./Status";
import { BiomaterialType } from "./BiomaterialType";

export const deliveryTypeEnum = pgEnum("delivery_type", ["single", "bulk"]);
export const temperatureConditionEnum = pgEnum("temperature_condition", ["ambient", "minus_20", "frozen"]);

export const Transfer = pgTable(
  "transfers",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    status_id: uuid()
      .notNull()
      .references(() => Status.id, { onDelete: "restrict" }),
    from_location_id: uuid()
      .notNull()
      .references(() => Location.id, { onDelete: "restrict" }),
    to_location_id: uuid()
      .notNull()
      .references(() => Location.id, { onDelete: "restrict" }),
    institution_name: text().notNull(),
    protocol_number: text().notNull(),
    delivery_type: deliveryTypeEnum().notNull().default("single"),
    temperature_condition: temperatureConditionEnum().notNull().default("ambient"),
    estimated_arrival_time: text(),
    bulk_file_url: text(),
    transfer_date: timestamp({ withTimezone: true }).notNull().defaultNow(),
    initiated_by: text().notNull(),
    general_comment: text(),
    diagnosis: text(),

    patient_number: text("patient_number"),
    aliquot_number: text("aliquot_number"),
    container_type: text("container_type"),
    sample_volume: text("sample_volume"),
    biomaterial_type_id: uuid("biomaterial_type_id")
      .references(() => BiomaterialType.id, { onDelete: "restrict" }),

    pbmc_count: integer().notNull().default(0),
    serum_count: integer().notNull().default(0),
    blood_count: integer().notNull().default(0),
    receive_date: timestamp({ withTimezone: true }),
    investigator_confirmed: boolean().notNull().default(false),
    lab_notes: text(),
    received_by: text(),
    monitor_checked: boolean().notNull().default(false),
    reviewed_by: text(),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [
      index("transfers_status_id_idx").on(table.status_id),
      index("transfers_from_location_id_idx").on(table.from_location_id),
      index("transfers_to_location_id_idx").on(table.to_location_id),
      index("transfers_transfer_date_idx").on(table.transfer_date),
      check(
        "transfers_different_locations",
        sql`${table.from_location_id} <> ${table.to_location_id}`,
      ),
    ];
  },
);

export type TransferInsert = typeof Transfer.$inferInsert;
export type TransferSelect = typeof Transfer.$inferSelect;
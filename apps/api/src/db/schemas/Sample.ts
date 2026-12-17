import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { BiobankStorage } from "./BiobankStorage";
import { BiomaterialType } from "./BiomaterialType";
import { Location } from "./Location";
import { Project } from "./Project";
import { Stand } from "./Stand";
import { Status } from "./Status";
import { Transfer } from "./Transfer";

export const Sample = pgTable(
  "samples",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    project_id: uuid()
      .notNull()
      .references(() => Project.id, { onDelete: "restrict" }),
    biomaterial_type_id: uuid().references(() => BiomaterialType.id, {
      onDelete: "restrict",
    }),
    status_id: uuid()
      .notNull()
      .references(() => Status.id, { onDelete: "restrict" }),
    location_id: uuid().references(() => Location.id, {
      onDelete: "set null",
    }),
    stand_id: uuid().references(() => Stand.id, { onDelete: "set null" }),
    biobank_storage_id: uuid().references(() => BiobankStorage.id, {
      onDelete: "set null",
    }),
    transfer_id: uuid().references(() => Transfer.id, {
      onDelete: "set null",
    }),
    aliquot_number: text(),
    patient_number: text(),
    visit_number: text(),
    lvl: text(),
    rack_position: text(),
    cell: text(),
    shelf: text(),
    rack: text(),
    temperature: integer(),
    stand_status: text(),
    purpose: text(),
    comment: text(),
    volume_initial: numeric({ precision: 10, scale: 3 }),
    volume_remaining: numeric({ precision: 10, scale: 3 }),
    is_reserved: boolean().notNull().default(false),
    deleted_at: timestamp({ withTimezone: true }),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [
      uniqueIndex("samples_stand_coord_reserved_uniq")
        .on(table.stand_id, table.rack_position)
        .where(
          sql`is_reserved = true AND stand_id IS NOT NULL AND rack_position IS NOT NULL AND deleted_at IS NULL`,
        ),
      uniqueIndex("samples_stand_position_active_uniq")
        .on(table.stand_id, table.rack_position)
        .where(
          sql`stand_id IS NOT NULL AND rack_position IS NOT NULL AND deleted_at IS NULL`,
        ),
      uniqueIndex("samples_stand_position_no_duplicates_tmp")
        .on(table.stand_id, table.rack_position)
        .where(
          sql`stand_id IS NOT NULL AND rack_position IS NOT NULL AND deleted_at IS NULL`,
        ),
      index("samples_project_id_idx").on(table.project_id),
      index("samples_biomaterial_type_id_idx").on(table.biomaterial_type_id),
      index("samples_status_id_idx").on(table.status_id),
      index("samples_location_id_idx").on(table.location_id),
      index("samples_stand_id_idx").on(table.stand_id),
      index("samples_biobank_storage_id_idx").on(table.biobank_storage_id),
      index("samples_transfer_id_idx").on(table.transfer_id),
      index("samples_created_at_idx").on(table.created_at),
      index("samples_is_reserved_idx")
        .on(table.is_reserved)
        .where(sql`is_reserved = true`),
      index("samples_deleted_at_idx")
        .on(table.deleted_at)
        .where(sql`deleted_at IS NULL`),
      index("samples_aliquot_number_active_idx")
        .on(table.aliquot_number)
        .where(sql`aliquot_number IS NOT NULL AND deleted_at IS NULL`),
      index("samples_patient_number_active_idx")
        .on(table.patient_number)
        .where(sql`patient_number IS NOT NULL AND deleted_at IS NULL`),
      check(
        "samples_volume_initial_positive",
        sql`${table.volume_initial} IS NULL OR ${table.volume_initial} > 0`,
      ),
      check(
        "samples_volume_remaining_nonneg",
        sql`${table.volume_remaining} IS NULL OR ${table.volume_remaining} >= 0`,
      ),
      check(
        "samples_volume_remaining_le_initial",
        sql`${table.volume_remaining} IS NULL OR ${table.volume_initial} IS NULL OR ${table.volume_remaining} <= ${table.volume_initial}`,
      ),
      check(
        "samples_reserved_or_biomaterial",
        sql`${table.is_reserved} = true OR ${table.biomaterial_type_id} IS NOT NULL`,
      ),
      check(
        "samples_at_least_one_code",
        sql`${table.aliquot_number} IS NOT NULL OR ${table.lvl} IS NOT NULL`,
      ),
      uniqueIndex("samples_lvl_active_uniq")
        .on(table.lvl)
        .where(sql`lvl IS NOT NULL AND deleted_at IS NULL`),
      uniqueIndex("samples_project_csp_active_uniq")
        .on(table.project_id, table.aliquot_number)
        .where(
          sql`aliquot_number IS NOT NULL AND deleted_at IS NULL AND is_reserved = false`,
        ),
    ];
  },
);

export type SampleInsert = typeof Sample.$inferInsert;
export type SampleSelect = typeof Sample.$inferSelect;
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { Project } from "./Project";
import { Sample } from "./Sample";
import { BiomaterialType } from "./BiomaterialType";

export const AliquotLock = pgTable(
  "aliquot_locks",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),

    locked_by: text().notNull(),
    reason: text().notNull(),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),

    sample_id: uuid().references(() => Sample.id, { onDelete: "cascade" }),

    project_id: uuid().references(() => Project.id, { onDelete: "cascade" }),

    patient_number: text(),

    biomaterial_type_id: uuid().references(() => BiomaterialType.id, { onDelete: "cascade" }),
  },
  (table) => {
    return [
      index().on(table.sample_id),
      index().on(table.project_id),
      index().on(table.patient_number),
      index().on(table.biomaterial_type_id),
      uniqueIndex("aliquot_locks_sample_id_unique").on(table.sample_id).where(sql`${table.sample_id} IS NOT NULL`),
    ];
  },
);

export type AliquotLockInsert = typeof AliquotLock.$inferInsert;
export type AliquotLockSelect = typeof AliquotLock.$inferSelect;

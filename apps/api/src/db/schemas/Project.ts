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

export const Project = pgTable(
  "projects",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    campaign: text().notNull(),
    description: text(),
    author: text(),
    is_archived: boolean().notNull().default(false),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [
      uniqueIndex("projects_campaign_active_uniq")
        .on(table.campaign)
        .where(sql`${table.is_archived} = false`),
      index("projects_created_at_idx").on(table.created_at),
      index("projects_is_archived_idx").on(table.is_archived),
    ];
  },
);

export type ProjectInsert = typeof Project.$inferInsert;
export type ProjectSelect = typeof Project.$inferSelect;

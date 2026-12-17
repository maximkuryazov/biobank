import { integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const AliquotDraft = pgTable(
  "aliquot_drafts",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    owner_username: text().notNull(),
    payload: jsonb().notNull(),
    version: integer().notNull().default(1),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [uniqueIndex("aliquot_drafts_owner_uniq").on(table.owner_username)];
  },
);

export type AliquotDraftInsert = typeof AliquotDraft.$inferInsert;
export type AliquotDraftSelect = typeof AliquotDraft.$inferSelect;

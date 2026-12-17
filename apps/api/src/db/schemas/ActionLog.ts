import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const entityTypeEnum = pgEnum("entity_type", [
  "sample",
  "project",
  "stand",
  "stand_type",
  "transfer",
  "location",
  "biomaterial_type",
  "status",
  "biobank_storage",
  "locks"
]);

export const ActionLog = pgTable(
  "action_logs",
  {
    id: uuid().notNull().primaryKey().defaultRandom(),
    username: text().notNull(),
    role: text().notNull(),
    action: text().notNull(),
    entity_type: entityTypeEnum().notNull(),
    entity_id: uuid(),
    details: jsonb(),
    created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => {
    return [
      index("action_logs_username_idx").on(table.username),
      index("action_logs_created_at_idx").on(table.created_at),
      index("action_logs_entity_idx").on(table.entity_type, table.entity_id),
    ];
  },
);

export type ActionLogInsert = typeof ActionLog.$inferInsert;
export type ActionLogSelect = typeof ActionLog.$inferSelect;

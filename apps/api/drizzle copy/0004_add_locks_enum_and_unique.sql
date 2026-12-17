ALTER TYPE "public"."entity_type" ADD VALUE IF NOT EXISTS 'locks';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "aliquot_locks_sample_id_unique" ON "aliquot_locks" USING btree ("sample_id") WHERE sample_id IS NOT NULL;

ALTER TABLE "samples" ALTER COLUMN "aliquot_number" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "samples" ADD COLUMN "comment" text;--> statement-breakpoint
CREATE UNIQUE INDEX "samples_project_csp_active_uniq" ON "samples" USING btree ("project_id","aliquot_number") WHERE aliquot_number IS NOT NULL AND deleted_at IS NULL AND is_reserved = false;
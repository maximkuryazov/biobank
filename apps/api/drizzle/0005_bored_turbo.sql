ALTER TABLE "sample_import_jobs" ADD COLUMN "duplicate_rows" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sample_import_errors" ADD COLUMN "kind" text DEFAULT 'error' NOT NULL;--> statement-breakpoint
ALTER TABLE "sample_import_errors" ALTER COLUMN "kind" DROP DEFAULT;--> statement-breakpoint
DROP INDEX "sample_import_errors_job_row_idx";--> statement-breakpoint
DELETE FROM "sample_import_errors" a USING "sample_import_errors" b WHERE a.job_id = b.job_id AND a.row_number = b.row_number AND a.id < b.id;--> statement-breakpoint
CREATE UNIQUE INDEX "sample_import_errors_job_row_uniq" ON "sample_import_errors" USING btree ("job_id","row_number");--> statement-breakpoint
ALTER TABLE "sample_import_errors" ADD CONSTRAINT "sample_import_errors_kind_check" CHECK ("sample_import_errors"."kind" IN ('duplicate', 'error'));

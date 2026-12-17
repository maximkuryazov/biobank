CREATE TABLE "sample_import_errors" (
	"id" serial PRIMARY KEY NOT NULL,
	"job_id" uuid NOT NULL,
	"row_number" integer NOT NULL,
	"row_data" jsonb NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sample_import_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_username" text NOT NULL,
	"owner_role" text NOT NULL,
	"filename" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"source_file" "bytea",
	"total_rows" integer DEFAULT 0 NOT NULL,
	"processed_rows" integer DEFAULT 0 NOT NULL,
	"imported_rows" integer DEFAULT 0 NOT NULL,
	"failed_rows" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sample_import_errors" ADD CONSTRAINT "sample_import_errors_job_id_sample_import_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."sample_import_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sample_import_errors_job_row_idx" ON "sample_import_errors" USING btree ("job_id","row_number");--> statement-breakpoint
CREATE INDEX "sample_import_jobs_owner_created_idx" ON "sample_import_jobs" USING btree ("owner_username","created_at");--> statement-breakpoint
CREATE INDEX "sample_import_jobs_status_created_idx" ON "sample_import_jobs" USING btree ("status","created_at");
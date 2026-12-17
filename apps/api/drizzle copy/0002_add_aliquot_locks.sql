CREATE TABLE IF NOT EXISTS "aliquot_locks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"locked_by" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sample_id" uuid,
	"project_id" uuid,
	"patient_number" text,
	"biomaterial_type_id" uuid
);
--> statement-breakpoint
ALTER TABLE "aliquot_locks" ADD CONSTRAINT "aliquot_locks_sample_id_samples_id_fk" FOREIGN KEY ("sample_id") REFERENCES "public"."samples"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aliquot_locks" ADD CONSTRAINT "aliquot_locks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aliquot_locks" ADD CONSTRAINT "aliquot_locks_biomaterial_type_id_biomaterial_types_id_fk" FOREIGN KEY ("biomaterial_type_id") REFERENCES "public"."biomaterial_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "aliquot_locks_sample_id_idx" ON "aliquot_locks" USING btree ("sample_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "aliquot_locks_project_id_idx" ON "aliquot_locks" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "aliquot_locks_patient_number_idx" ON "aliquot_locks" USING btree ("patient_number");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "aliquot_locks_biomaterial_type_id_idx" ON "aliquot_locks" USING btree ("biomaterial_type_id");
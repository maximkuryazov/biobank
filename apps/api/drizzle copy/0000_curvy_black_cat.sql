CREATE TYPE "public"."entity_type" AS ENUM('sample', 'project', 'stand', 'stand_type', 'transfer', 'location', 'biomaterial_type', 'status', 'biobank_storage', 'locks');--> statement-breakpoint
CREATE TYPE "public"."stand_status" AS ENUM('filling', 'full', 'sealed');--> statement-breakpoint
CREATE TYPE "public"."delivery_type" AS ENUM('single', 'bulk');--> statement-breakpoint
CREATE TYPE "public"."temperature_condition" AS ENUM('ambient', 'minus_20', 'frozen');--> statement-breakpoint
CREATE TABLE "action_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"role" text NOT NULL,
	"action" text NOT NULL,
	"entity_type" "entity_type" NOT NULL,
	"entity_id" uuid,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aliquot_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_username" text NOT NULL,
	"payload" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "biobank_storages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"location_id" uuid,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "biomaterial_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aliquot_locks" (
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
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign" text NOT NULL,
	"description" text,
	"author" text,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "samples" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"biomaterial_type_id" uuid,
	"status_id" uuid NOT NULL,
	"location_id" uuid,
	"stand_id" uuid,
	"biobank_storage_id" uuid,
	"transfer_id" uuid,
	"aliquot_number" text NOT NULL,
	"patient_number" text,
	"visit_number" text,
	"lvl" text,
	"rack_position" text,
	"cell" text,
	"shelf" text,
	"rack" text,
	"temperature" integer,
	"stand_status" text,
	"purpose" text,
	"volume_initial" numeric(10, 3),
	"volume_remaining" numeric(10, 3),
	"is_reserved" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "samples_volume_initial_positive" CHECK ("samples"."volume_initial" IS NULL OR "samples"."volume_initial" > 0),
	CONSTRAINT "samples_volume_remaining_nonneg" CHECK ("samples"."volume_remaining" IS NULL OR "samples"."volume_remaining" >= 0),
	CONSTRAINT "samples_volume_remaining_le_initial" CHECK ("samples"."volume_remaining" IS NULL OR "samples"."volume_initial" IS NULL OR "samples"."volume_remaining" <= "samples"."volume_initial"),
	CONSTRAINT "samples_reserved_or_biomaterial" CHECK ("samples"."is_reserved" = true OR "samples"."biomaterial_type_id" IS NOT NULL),
	CONSTRAINT "samples_at_least_one_code" CHECK ("samples"."aliquot_number" IS NOT NULL OR "samples"."lvl" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "stands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"barcode" text NOT NULL,
	"location_id" uuid,
	"biobank_storage_id" uuid,
	"stand_type_id" uuid,
	"capacity" integer NOT NULL,
	"current_count" integer DEFAULT 0 NOT NULL,
	"stand_status" "stand_status" DEFAULT 'filling' NOT NULL,
	"rows" integer,
	"columns" integer,
	"notes" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stands_capacity_check" CHECK ("stands"."capacity" > 0),
	CONSTRAINT "stands_current_count_check" CHECK ("stands"."current_count" >= 0 AND "stands"."current_count" <= "stands"."capacity")
);
--> statement-breakpoint
CREATE TABLE "stand_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"manufacturer" text,
	"rows" integer NOT NULL,
	"columns" integer NOT NULL,
	"notes" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "statuses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_terminal" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status_id" uuid NOT NULL,
	"from_location_id" uuid NOT NULL,
	"to_location_id" uuid NOT NULL,
	"institution_name" text NOT NULL,
	"protocol_number" text NOT NULL,
	"delivery_type" "delivery_type" DEFAULT 'single' NOT NULL,
	"temperature_condition" "temperature_condition" DEFAULT 'ambient' NOT NULL,
	"estimated_arrival_time" text,
	"bulk_file_url" text,
	"transfer_date" timestamp with time zone DEFAULT now() NOT NULL,
	"initiated_by" text NOT NULL,
	"general_comment" text,
	"diagnosis" text,
	"patient_number" text,
	"aliquot_number" text,
	"container_type" text,
	"sample_volume" text,
	"biomaterial_type_id" uuid,
	"pbmc_count" integer DEFAULT 0 NOT NULL,
	"serum_count" integer DEFAULT 0 NOT NULL,
	"blood_count" integer DEFAULT 0 NOT NULL,
	"receive_date" timestamp with time zone,
	"investigator_confirmed" boolean DEFAULT false NOT NULL,
	"lab_notes" text,
	"received_by" text,
	"monitor_checked" boolean DEFAULT false NOT NULL,
	"reviewed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transfers_different_locations" CHECK ("transfers"."from_location_id" <> "transfers"."to_location_id")
);
--> statement-breakpoint
ALTER TABLE "biobank_storages" ADD CONSTRAINT "biobank_storages_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aliquot_locks" ADD CONSTRAINT "aliquot_locks_sample_id_samples_id_fk" FOREIGN KEY ("sample_id") REFERENCES "public"."samples"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aliquot_locks" ADD CONSTRAINT "aliquot_locks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aliquot_locks" ADD CONSTRAINT "aliquot_locks_biomaterial_type_id_biomaterial_types_id_fk" FOREIGN KEY ("biomaterial_type_id") REFERENCES "public"."biomaterial_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "samples" ADD CONSTRAINT "samples_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "samples" ADD CONSTRAINT "samples_biomaterial_type_id_biomaterial_types_id_fk" FOREIGN KEY ("biomaterial_type_id") REFERENCES "public"."biomaterial_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "samples" ADD CONSTRAINT "samples_status_id_statuses_id_fk" FOREIGN KEY ("status_id") REFERENCES "public"."statuses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "samples" ADD CONSTRAINT "samples_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "samples" ADD CONSTRAINT "samples_stand_id_stands_id_fk" FOREIGN KEY ("stand_id") REFERENCES "public"."stands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "samples" ADD CONSTRAINT "samples_biobank_storage_id_biobank_storages_id_fk" FOREIGN KEY ("biobank_storage_id") REFERENCES "public"."biobank_storages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "samples" ADD CONSTRAINT "samples_transfer_id_transfers_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "public"."transfers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stands" ADD CONSTRAINT "stands_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stands" ADD CONSTRAINT "stands_biobank_storage_id_biobank_storages_id_fk" FOREIGN KEY ("biobank_storage_id") REFERENCES "public"."biobank_storages"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stands" ADD CONSTRAINT "stands_stand_type_id_stand_types_id_fk" FOREIGN KEY ("stand_type_id") REFERENCES "public"."stand_types"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_status_id_statuses_id_fk" FOREIGN KEY ("status_id") REFERENCES "public"."statuses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_from_location_id_locations_id_fk" FOREIGN KEY ("from_location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_to_location_id_locations_id_fk" FOREIGN KEY ("to_location_id") REFERENCES "public"."locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_biomaterial_type_id_biomaterial_types_id_fk" FOREIGN KEY ("biomaterial_type_id") REFERENCES "public"."biomaterial_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "action_logs_username_idx" ON "action_logs" USING btree ("username");--> statement-breakpoint
CREATE INDEX "action_logs_created_at_idx" ON "action_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "action_logs_entity_idx" ON "action_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "aliquot_drafts_owner_uniq" ON "aliquot_drafts" USING btree ("owner_username");--> statement-breakpoint
CREATE UNIQUE INDEX "biobank_storages_name_active_uniq" ON "biobank_storages" USING btree ("name") WHERE "biobank_storages"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "biobank_storages_location_id_idx" ON "biobank_storages" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "biobank_storages_created_at_idx" ON "biobank_storages" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "biomaterial_types_name_active_uniq" ON "biomaterial_types" USING btree ("name") WHERE "biomaterial_types"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "biomaterial_types_created_at_idx" ON "biomaterial_types" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "locations_name_active_uniq" ON "locations" USING btree ("name") WHERE "locations"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "locations_created_at_idx" ON "locations" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "aliquot_locks_sample_id_index" ON "aliquot_locks" USING btree ("sample_id");--> statement-breakpoint
CREATE INDEX "aliquot_locks_project_id_index" ON "aliquot_locks" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "aliquot_locks_patient_number_index" ON "aliquot_locks" USING btree ("patient_number");--> statement-breakpoint
CREATE INDEX "aliquot_locks_biomaterial_type_id_index" ON "aliquot_locks" USING btree ("biomaterial_type_id");--> statement-breakpoint
CREATE UNIQUE INDEX "aliquot_locks_sample_id_unique" ON "aliquot_locks" USING btree ("sample_id") WHERE "aliquot_locks"."sample_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "projects_campaign_active_uniq" ON "projects" USING btree ("campaign") WHERE "projects"."is_archived" = false;--> statement-breakpoint
CREATE INDEX "projects_created_at_idx" ON "projects" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "projects_is_archived_idx" ON "projects" USING btree ("is_archived");--> statement-breakpoint
CREATE UNIQUE INDEX "samples_stand_coord_reserved_uniq" ON "samples" USING btree ("stand_id","rack_position") WHERE is_reserved = true AND stand_id IS NOT NULL AND rack_position IS NOT NULL AND deleted_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "samples_stand_position_active_uniq" ON "samples" USING btree ("stand_id","rack_position") WHERE stand_id IS NOT NULL AND rack_position IS NOT NULL AND deleted_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "samples_stand_position_no_duplicates_tmp" ON "samples" USING btree ("stand_id","rack_position") WHERE stand_id IS NOT NULL AND rack_position IS NOT NULL AND deleted_at IS NULL;--> statement-breakpoint
CREATE INDEX "samples_project_id_idx" ON "samples" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "samples_biomaterial_type_id_idx" ON "samples" USING btree ("biomaterial_type_id");--> statement-breakpoint
CREATE INDEX "samples_status_id_idx" ON "samples" USING btree ("status_id");--> statement-breakpoint
CREATE INDEX "samples_location_id_idx" ON "samples" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "samples_stand_id_idx" ON "samples" USING btree ("stand_id");--> statement-breakpoint
CREATE INDEX "samples_biobank_storage_id_idx" ON "samples" USING btree ("biobank_storage_id");--> statement-breakpoint
CREATE INDEX "samples_transfer_id_idx" ON "samples" USING btree ("transfer_id");--> statement-breakpoint
CREATE INDEX "samples_created_at_idx" ON "samples" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "samples_is_reserved_idx" ON "samples" USING btree ("is_reserved") WHERE is_reserved = true;--> statement-breakpoint
CREATE INDEX "samples_deleted_at_idx" ON "samples" USING btree ("deleted_at") WHERE deleted_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "samples_lvl_active_uniq" ON "samples" USING btree ("lvl") WHERE lvl IS NOT NULL AND deleted_at IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "stands_barcode_active_uniq" ON "stands" USING btree ("barcode") WHERE "stands"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "stands_location_id_idx" ON "stands" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "stands_biobank_storage_id_idx" ON "stands" USING btree ("biobank_storage_id");--> statement-breakpoint
CREATE INDEX "stands_created_at_idx" ON "stands" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "stand_types_deleted_at_idx" ON "stand_types" USING btree ("deleted_at") WHERE "stand_types"."deleted_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "statuses_name_active_uniq" ON "statuses" USING btree ("name") WHERE "statuses"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "statuses_created_at_idx" ON "statuses" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "transfers_status_id_idx" ON "transfers" USING btree ("status_id");--> statement-breakpoint
CREATE INDEX "transfers_from_location_id_idx" ON "transfers" USING btree ("from_location_id");--> statement-breakpoint
CREATE INDEX "transfers_to_location_id_idx" ON "transfers" USING btree ("to_location_id");--> statement-breakpoint
CREATE INDEX "transfers_transfer_date_idx" ON "transfers" USING btree ("transfer_date");
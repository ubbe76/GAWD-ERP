-- Mätinstrument med kalibrering (Kvalitet): the instruments, their
-- calibrations, who has had them and the files (the instrument's own and the
-- certificates). Nothing derived is stored: the status and the next
-- calibration come from the latest calibration, the holder is the assignment
-- without a returned_on (at most one, the partial unique index).
CREATE TYPE "public"."instrument_calibration_result" AS ENUM('approved', 'adjusted', 'rejected');--> statement-breakpoint
CREATE TABLE "instrument_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"instrument_id" uuid NOT NULL,
	"employee_id" uuid,
	"assigned_on" date NOT NULL,
	"returned_on" date,
	"assigned_by" uuid,
	"returned_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instrument_assignments_dates" CHECK ("instrument_assignments"."returned_on" IS NULL OR "instrument_assignments"."returned_on" >= "instrument_assignments"."assigned_on")
);
--> statement-breakpoint
CREATE TABLE "instrument_calibrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"instrument_id" uuid NOT NULL,
	"calibrated_on" date NOT NULL,
	"result" "instrument_calibration_result" NOT NULL,
	"performed_by" varchar(200),
	"certificate_number" varchar(100),
	"next_due_on" date,
	"note" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instrument_calibrations_next_due" CHECK ("instrument_calibrations"."next_due_on" IS NULL OR "instrument_calibrations"."next_due_on" > "instrument_calibrations"."calibrated_on")
);
--> statement-breakpoint
CREATE TABLE "instrument_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"instrument_id" uuid NOT NULL,
	"calibration_id" uuid,
	"filename" varchar(255) NOT NULL,
	"content_type" varchar(100) NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"data" "bytea" NOT NULL,
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "measuring_instruments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" varchar(30) NOT NULL,
	"name" varchar(200) NOT NULL,
	"type" varchar(100),
	"manufacturer" varchar(100),
	"model" varchar(100),
	"serial_number" varchar(100),
	"measuring_range" varchar(100),
	"resolution" varchar(100),
	"location" varchar(100),
	"note" text,
	"calibration_interval_months" integer,
	"blocked_on" date,
	"block_reason" varchar(500),
	"retired_on" date,
	"retire_reason" varchar(500),
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "measuring_instruments_number_unique" UNIQUE("number"),
	CONSTRAINT "measuring_instruments_interval" CHECK ("measuring_instruments"."calibration_interval_months" IS NULL OR "measuring_instruments"."calibration_interval_months" BETWEEN 1 AND 120),
	CONSTRAINT "measuring_instruments_blocked_pair" CHECK (("measuring_instruments"."blocked_on" IS NULL) = ("measuring_instruments"."block_reason" IS NULL)),
	CONSTRAINT "measuring_instruments_retired_pair" CHECK (("measuring_instruments"."retired_on" IS NULL) = ("measuring_instruments"."retire_reason" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "instrument_assignments" ADD CONSTRAINT "instrument_assignments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_assignments" ADD CONSTRAINT "instrument_assignments_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_assignments" ADD CONSTRAINT "instrument_assignments_returned_by_users_id_fk" FOREIGN KEY ("returned_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_assignments" ADD CONSTRAINT "instrument_assignments_instrument_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."measuring_instruments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_calibrations" ADD CONSTRAINT "instrument_calibrations_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_calibrations" ADD CONSTRAINT "instrument_calibrations_instrument_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."measuring_instruments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_files" ADD CONSTRAINT "instrument_files_instrument_id_measuring_instruments_id_fk" FOREIGN KEY ("instrument_id") REFERENCES "public"."measuring_instruments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_files" ADD CONSTRAINT "instrument_files_calibration_id_instrument_calibrations_id_fk" FOREIGN KEY ("calibration_id") REFERENCES "public"."instrument_calibrations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instrument_files" ADD CONSTRAINT "instrument_files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "measuring_instruments" ADD CONSTRAINT "measuring_instruments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "instrument_assignments_one_open" ON "instrument_assignments" USING btree ("instrument_id") WHERE "instrument_assignments"."returned_on" IS NULL;--> statement-breakpoint
CREATE INDEX "idx_instrument_assignments_instrument" ON "instrument_assignments" USING btree ("instrument_id");--> statement-breakpoint
CREATE INDEX "idx_instrument_assignments_employee" ON "instrument_assignments" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "idx_instrument_calibrations_latest" ON "instrument_calibrations" USING btree ("instrument_id","calibrated_on","created_at","id");--> statement-breakpoint
CREATE INDEX "idx_instrument_files_instrument" ON "instrument_files" USING btree ("instrument_id");--> statement-breakpoint
CREATE INDEX "idx_instrument_files_calibration" ON "instrument_files" USING btree ("calibration_id");--> statement-breakpoint
-- An anonymized employee gets no new rows (0170, SQLSTATE NV002). Existing
-- assignments stay and show the anonymized name; deleting an employee sets
-- employee_id to null (an UPDATE, which the guard lets through).
CREATE TRIGGER instrument_assignments_anonymized_guard BEFORE INSERT ON instrument_assignments
  FOR EACH ROW EXECUTE FUNCTION nav_employee_anonymized_guard();
--> statement-breakpoint
INSERT INTO "number_series" ("key", "prefix", "next_number", "digits") VALUES ('measuring_instrument', 'MI-', 1, 0)
ON CONFLICT ("key") DO NOTHING;

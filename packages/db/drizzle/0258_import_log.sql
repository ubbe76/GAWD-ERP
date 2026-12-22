CREATE TABLE "import_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"entity" varchar(40) NOT NULL,
	"file_name" varchar(255),
	"row_count" integer NOT NULL,
	"created_count" integer NOT NULL,
	"changed_count" integer NOT NULL,
	"removed_count" integer NOT NULL,
	"unchanged_count" integer NOT NULL,
	"skipped_count" integer NOT NULL,
	"options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"changes" jsonb
);
--> statement-breakpoint
ALTER TABLE "import_log" ADD CONSTRAINT "import_log_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_import_log_created_at" ON "import_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_import_log_with_changes" ON "import_log" USING btree ("created_at") WHERE "import_log"."changes" IS NOT NULL;
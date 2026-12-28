CREATE TABLE "email_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_type" "email_document_type" NOT NULL,
	"document_id" uuid NOT NULL,
	"recipient" varchar(255) NOT NULL,
	"subject" varchar(255) NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"attached_files" text[],
	"show_configuration_prices" boolean,
	"include_details" boolean,
	"cc" text[] DEFAULT '{}'::text[] NOT NULL,
	"sender_id" uuid,
	"document_revision" integer,
	"reminder" jsonb,
	"reminder_pdf" "bytea",
	"claimed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_log" ADD COLUMN "own_client" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "email_drafts" ADD CONSTRAINT "email_drafts_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_drafts_document_idx" ON "email_drafts" USING btree ("document_id","created_at");
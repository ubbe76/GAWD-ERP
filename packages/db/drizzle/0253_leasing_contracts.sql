-- Leasingavtal (Ekonomi): the register of leased machines, vehicles and
-- equipment with the contract as a file, and the LE- series. end_date and
-- notice_date are generated from start_date/term_months/notice_months (date +
-- interval clamps to the month's last day), so they can never drift. The
-- register books nothing; a contract may point at one återkommande verifikat
-- (unique — one post belongs to at most one contract; ON DELETE SET NULL).
CREATE TYPE "public"."leasing_end_outcome" AS ENUM('returned', 'bought_out', 'other');--> statement-breakpoint
CREATE TYPE "public"."leasing_object_type" AS ENUM('machine', 'vehicle', 'it_office', 'other');--> statement-breakpoint
CREATE TYPE "public"."leasing_payment_interval" AS ENUM('month', 'quarter', 'year');--> statement-breakpoint
CREATE TABLE "leasing_contract_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"filename" varchar(255) NOT NULL,
	"content_type" varchar(100) NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" varchar(64) NOT NULL,
	"data" "bytea" NOT NULL,
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leasing_contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_number" varchar(20) NOT NULL,
	"object_name" varchar(200) NOT NULL,
	"object_type" "leasing_object_type" DEFAULT 'other' NOT NULL,
	"identifier" varchar(100),
	"supplier_id" uuid,
	"supplier_contract_number" varchar(100),
	"start_date" date NOT NULL,
	"term_months" integer NOT NULL,
	"payment_interval" "leasing_payment_interval" DEFAULT 'month' NOT NULL,
	"payment_amount" numeric(14, 2) NOT NULL,
	"first_payment_amount" numeric(14, 2),
	"residual_value" numeric(14, 2) DEFAULT '0' NOT NULL,
	"notice_months" integer,
	"end_date" date GENERATED ALWAYS AS ((("start_date" + make_interval(months => "term_months")) - interval '1 day')::date) STORED,
	"notice_date" date GENERATED ALWAYS AS ((("start_date" + make_interval(months => "term_months" - "notice_months")) - interval '1 day')::date) STORED,
	"recurring_verification_id" uuid,
	"ended_on" date,
	"end_outcome" "leasing_end_outcome",
	"note" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leasing_contracts_contract_number_unique" UNIQUE("contract_number"),
	CONSTRAINT "leasing_contract_term" CHECK ("leasing_contracts"."term_months" BETWEEN 1 AND 360),
	CONSTRAINT "leasing_contract_term_interval" CHECK ("leasing_contracts"."term_months" % (CASE "leasing_contracts"."payment_interval" WHEN 'quarter' THEN 3 WHEN 'year' THEN 12 ELSE 1 END) = 0),
	CONSTRAINT "leasing_contract_payment_amount" CHECK ("leasing_contracts"."payment_amount" >= 0),
	CONSTRAINT "leasing_contract_first_payment_amount" CHECK ("leasing_contracts"."first_payment_amount" IS NULL OR "leasing_contracts"."first_payment_amount" >= 0),
	CONSTRAINT "leasing_contract_residual_value" CHECK ("leasing_contracts"."residual_value" >= 0),
	CONSTRAINT "leasing_contract_notice" CHECK ("leasing_contracts"."notice_months" IS NULL OR ("leasing_contracts"."notice_months" BETWEEN 1 AND 36 AND "leasing_contracts"."notice_months" < "leasing_contracts"."term_months")),
	CONSTRAINT "leasing_contract_end_pair" CHECK (("leasing_contracts"."ended_on" IS NULL) = ("leasing_contracts"."end_outcome" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "leasing_contract_files" ADD CONSTRAINT "leasing_contract_files_contract_id_leasing_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."leasing_contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leasing_contract_files" ADD CONSTRAINT "leasing_contract_files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leasing_contracts" ADD CONSTRAINT "leasing_contracts_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leasing_contracts" ADD CONSTRAINT "leasing_contracts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leasing_contracts" ADD CONSTRAINT "leasing_contracts_recurring_verification_fk" FOREIGN KEY ("recurring_verification_id") REFERENCES "public"."recurring_verifications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_leasing_contract_files_contract" ON "leasing_contract_files" USING btree ("contract_id");--> statement-breakpoint
CREATE UNIQUE INDEX "leasing_contracts_recurring_unique" ON "leasing_contracts" USING btree ("recurring_verification_id");--> statement-breakpoint
CREATE INDEX "idx_leasing_contracts_supplier" ON "leasing_contracts" USING btree ("supplier_id");--> statement-breakpoint
INSERT INTO "number_series" ("key", "prefix", "next_number", "digits") VALUES ('leasing_contract', 'LE-', 1, 0)
ON CONFLICT ("key") DO NOTHING;

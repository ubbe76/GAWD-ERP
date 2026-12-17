-- Prisjustering i bulk (Artiklar → Prisjustering): an adjustment of many prices
-- of one kind (supplier, standard, sales, price list, customer) by a percentage
-- or an amount from a chosen day, with its rows (old and new price, frozen when
-- saved) as the log, and the PJ- series. Applying and undoing write a price
-- only while it still is what the row expects.
CREATE TABLE "price_adjustment_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adjustment_id" uuid NOT NULL,
	"row_key" varchar(120) NOT NULL,
	"article_id" uuid,
	"article_supplier_id" uuid,
	"price_list_id" uuid,
	"customer_id" uuid,
	"from_quantity" numeric(14, 4) DEFAULT '1' NOT NULL,
	"article_number" varchar(50) NOT NULL,
	"article_name" varchar(255) NOT NULL,
	"partner_name" varchar(255),
	"currency" varchar(3) NOT NULL,
	"old_price" numeric(14, 4) NOT NULL,
	"new_price" numeric(14, 4) NOT NULL,
	"outcome" varchar(12) DEFAULT 'pending' NOT NULL,
	"reason" varchar(10),
	CONSTRAINT "price_adjustment_rows_key_unique" UNIQUE("adjustment_id","row_key"),
	CONSTRAINT "price_adjustment_rows_outcome" CHECK ("price_adjustment_rows"."outcome" IN ('pending', 'applied', 'skipped', 'undone', 'undo_skipped')),
	CONSTRAINT "price_adjustment_rows_reason" CHECK ("price_adjustment_rows"."reason" IS NULL OR "price_adjustment_rows"."reason" IN ('changed', 'removed')),
	CONSTRAINT "price_adjustment_rows_reason_outcome" CHECK (("price_adjustment_rows"."reason" IS NOT NULL) = ("price_adjustment_rows"."outcome" IN ('skipped', 'undo_skipped'))),
	CONSTRAINT "price_adjustment_rows_prices" CHECK ("price_adjustment_rows"."old_price" >= 0 AND "price_adjustment_rows"."new_price" >= 0),
	CONSTRAINT "price_adjustment_rows_from_quantity" CHECK ("price_adjustment_rows"."from_quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "price_adjustments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" varchar(20) NOT NULL,
	"kind" varchar(20) NOT NULL,
	"method" varchar(10) NOT NULL,
	"value" numeric(14, 4) NOT NULL,
	"rounding" varchar(10) NOT NULL,
	"valid_from" date NOT NULL,
	"selection" jsonb NOT NULL,
	"status" varchar(12) DEFAULT 'planned' NOT NULL,
	"note" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applied_by" uuid,
	"applied_at" timestamp with time zone,
	"cancelled_by" uuid,
	"cancelled_at" timestamp with time zone,
	"undone_by" uuid,
	"undone_at" timestamp with time zone,
	CONSTRAINT "price_adjustments_number_unique" UNIQUE("number"),
	CONSTRAINT "price_adjustments_kind" CHECK ("price_adjustments"."kind" IN ('supplier', 'standard', 'sales', 'price_list', 'customer')),
	CONSTRAINT "price_adjustments_method" CHECK ("price_adjustments"."method" IN ('percent', 'amount')),
	CONSTRAINT "price_adjustments_rounding" CHECK ("price_adjustments"."rounding" IN ('none', 'cent', 'unit', 'ten')),
	CONSTRAINT "price_adjustments_status" CHECK ("price_adjustments"."status" IN ('planned', 'applied', 'cancelled', 'undone')),
	CONSTRAINT "price_adjustments_percent_range" CHECK ("price_adjustments"."method" <> 'percent' OR "price_adjustments"."value" BETWEEN -99.99 AND 1000),
	CONSTRAINT "price_adjustments_status_stamps" CHECK (CASE "price_adjustments"."status"
        WHEN 'planned' THEN "price_adjustments"."applied_at" IS NULL AND "price_adjustments"."cancelled_at" IS NULL AND "price_adjustments"."undone_at" IS NULL
        WHEN 'applied' THEN "price_adjustments"."applied_at" IS NOT NULL AND "price_adjustments"."cancelled_at" IS NULL AND "price_adjustments"."undone_at" IS NULL
        WHEN 'cancelled' THEN "price_adjustments"."applied_at" IS NULL AND "price_adjustments"."cancelled_at" IS NOT NULL AND "price_adjustments"."undone_at" IS NULL
        WHEN 'undone' THEN "price_adjustments"."applied_at" IS NOT NULL AND "price_adjustments"."cancelled_at" IS NULL AND "price_adjustments"."undone_at" IS NOT NULL
      END)
);
--> statement-breakpoint
ALTER TABLE "price_adjustment_rows" ADD CONSTRAINT "price_adjustment_rows_adjustment_id_price_adjustments_id_fk" FOREIGN KEY ("adjustment_id") REFERENCES "public"."price_adjustments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_adjustment_rows" ADD CONSTRAINT "price_adjustment_rows_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_adjustments" ADD CONSTRAINT "price_adjustments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_adjustments" ADD CONSTRAINT "price_adjustments_applied_by_users_id_fk" FOREIGN KEY ("applied_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_adjustments" ADD CONSTRAINT "price_adjustments_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_adjustments" ADD CONSTRAINT "price_adjustments_undone_by_users_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_price_adjustment_rows_pending_key" ON "price_adjustment_rows" USING btree ("row_key") WHERE "price_adjustment_rows"."outcome" = 'pending';--> statement-breakpoint
CREATE INDEX "idx_price_adjustment_rows_article" ON "price_adjustment_rows" USING btree ("article_id");--> statement-breakpoint
CREATE INDEX "idx_price_adjustments_due" ON "price_adjustments" USING btree ("valid_from") WHERE "price_adjustments"."status" = 'planned';--> statement-breakpoint
INSERT INTO "number_series" ("key", "prefix", "next_number", "digits") VALUES ('price_adjustment', 'PJ-', 1001, 0)
ON CONFLICT ("key") DO NOTHING;

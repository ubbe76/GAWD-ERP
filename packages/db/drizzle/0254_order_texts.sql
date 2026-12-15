-- Ordertexter: formatted texts on sales orders/quotes and purchase orders,
-- on their own (before/after the rows) or under one order row, with a flag
-- per document they are printed on. content = the formatted document (our
-- own JSON format, validated by the API), text = its plain text, derived by
-- the server. The row link is a composite FK (row, order) against a new
-- unique index (id, <order>_id) on the row tables — created BEFORE the
-- constraints that need it (drizzle-kit emits it last) — so a text can
-- never point at another order's row. No texts on existing orders.
CREATE TYPE "public"."order_text_placement" AS ENUM('before_rows', 'after_rows', 'row');--> statement-breakpoint
CREATE TABLE "purchase_order_texts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"purchase_order_id" uuid NOT NULL,
	"purchase_order_row_id" uuid,
	"placement" "order_text_placement" NOT NULL,
	"content" jsonb NOT NULL,
	"text" text NOT NULL,
	"on_order_document" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_order_texts_text_length" CHECK (length(btrim("purchase_order_texts"."text")) BETWEEN 1 AND 2000),
	CONSTRAINT "purchase_order_texts_content_object" CHECK (jsonb_typeof("purchase_order_texts"."content") = 'object'),
	CONSTRAINT "purchase_order_texts_placement_row" CHECK (("purchase_order_texts"."placement" = 'row') = ("purchase_order_texts"."purchase_order_row_id" IS NOT NULL))
);--> statement-breakpoint
CREATE TABLE "sales_order_texts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sales_order_id" uuid NOT NULL,
	"sales_order_row_id" uuid,
	"placement" "order_text_placement" NOT NULL,
	"content" jsonb NOT NULL,
	"text" text NOT NULL,
	"on_order_document" boolean DEFAULT true NOT NULL,
	"on_delivery_note" boolean DEFAULT false NOT NULL,
	"on_invoice" boolean DEFAULT false NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_order_texts_text_length" CHECK (length(btrim("sales_order_texts"."text")) BETWEEN 1 AND 2000),
	CONSTRAINT "sales_order_texts_content_object" CHECK (jsonb_typeof("sales_order_texts"."content") = 'object'),
	CONSTRAINT "sales_order_texts_placement_row" CHECK (("sales_order_texts"."placement" = 'row') = ("sales_order_texts"."sales_order_row_id" IS NOT NULL))
);--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_order_rows_id_order_unique" ON "purchase_order_rows" USING btree ("id","purchase_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sales_order_rows_id_order_unique" ON "sales_order_rows" USING btree ("id","sales_order_id");--> statement-breakpoint
ALTER TABLE "purchase_order_texts" ADD CONSTRAINT "purchase_order_texts_purchase_order_id_purchase_orders_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order_texts" ADD CONSTRAINT "purchase_order_texts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order_texts" ADD CONSTRAINT "purchase_order_texts_row_fk" FOREIGN KEY ("purchase_order_row_id","purchase_order_id") REFERENCES "public"."purchase_order_rows"("id","purchase_order_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_texts" ADD CONSTRAINT "sales_order_texts_sales_order_id_sales_orders_id_fk" FOREIGN KEY ("sales_order_id") REFERENCES "public"."sales_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_texts" ADD CONSTRAINT "sales_order_texts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_texts" ADD CONSTRAINT "sales_order_texts_row_fk" FOREIGN KEY ("sales_order_row_id","sales_order_id") REFERENCES "public"."sales_order_rows"("id","sales_order_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_purchase_order_texts_order" ON "purchase_order_texts" USING btree ("purchase_order_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_purchase_order_texts_row" ON "purchase_order_texts" USING btree ("purchase_order_row_id");--> statement-breakpoint
CREATE INDEX "idx_sales_order_texts_order" ON "sales_order_texts" USING btree ("sales_order_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_sales_order_texts_row" ON "sales_order_texts" USING btree ("sales_order_row_id");
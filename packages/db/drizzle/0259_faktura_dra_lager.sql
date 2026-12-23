CREATE TABLE "invoice_row_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_row_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"quantity" numeric(14, 4) NOT NULL,
	"stock_transaction_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "invoice_rows" ADD COLUMN "credited_row_id" uuid;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "draw_stock" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice_row_locations" ADD CONSTRAINT "invoice_row_locations_invoice_row_id_invoice_rows_id_fk" FOREIGN KEY ("invoice_row_id") REFERENCES "public"."invoice_rows"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_row_locations" ADD CONSTRAINT "invoice_row_locations_location_id_stock_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."stock_locations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_row_locations" ADD CONSTRAINT "invoice_row_locations_stock_transaction_id_stock_transactions_id_fk" FOREIGN KEY ("stock_transaction_id") REFERENCES "public"."stock_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_invoice_row_locations_row" ON "invoice_row_locations" USING btree ("invoice_row_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_row_locations_stock_transaction_unique" ON "invoice_row_locations" USING btree ("stock_transaction_id");--> statement-breakpoint
ALTER TABLE "invoice_rows" ADD CONSTRAINT "invoice_rows_credited_row_id_invoice_rows_id_fk" FOREIGN KEY ("credited_row_id") REFERENCES "public"."invoice_rows"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_invoice_rows_credited_row" ON "invoice_rows" USING btree ("credited_row_id") WHERE "invoice_rows"."credited_row_id" IS NOT NULL;
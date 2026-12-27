-- Hör till: the TO an underorder was made for. Existing orders have none — their
-- coverage is worked out from stock and dates as before.
ALTER TABLE "manufacturing_orders" ADD COLUMN "parent_order_id" uuid;--> statement-breakpoint
ALTER TABLE "manufacturing_orders" ADD CONSTRAINT "manufacturing_orders_parent_order_id_manufacturing_orders_id_fk" FOREIGN KEY ("parent_order_id") REFERENCES "public"."manufacturing_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_manufacturing_orders_parent_order" ON "manufacturing_orders" USING btree ("parent_order_id");
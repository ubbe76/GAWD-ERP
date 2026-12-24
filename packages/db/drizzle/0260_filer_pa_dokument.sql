ALTER TABLE "article_drawings" ADD COLUMN "with_manufacturing" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "article_drawings" ADD COLUMN "with_purchase" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "article_drawings" ADD COLUMN "with_sales" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "article_files" ADD COLUMN "with_manufacturing" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "article_files" ADD COLUMN "with_purchase" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "article_files" ADD COLUMN "with_sales" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "email_log" ADD COLUMN "attached_files" text[];
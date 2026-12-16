ALTER TABLE "menu_items" ADD COLUMN "image" text;--> statement-breakpoint
ALTER TABLE "menu_items" ADD COLUMN "is_popular" boolean DEFAULT false NOT NULL;
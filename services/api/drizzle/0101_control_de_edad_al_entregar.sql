ALTER TABLE "order_items" ADD COLUMN "age_restricted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "age_check_result" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "age_check_by" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "age_check_user_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "age_check_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "adult_minor" integer;--> statement-breakpoint
ALTER TABLE "deliveries" ADD COLUMN "adult_only" boolean DEFAULT false NOT NULL;
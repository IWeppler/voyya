ALTER TABLE "ad_checkouts" ADD COLUMN "credited_minor" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_checkouts" ADD COLUMN "refunded_at" timestamp with time zone;
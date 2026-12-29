ALTER TABLE "platform_promotion_redemptions" ADD COLUMN "credit_status" text;--> statement-breakpoint
ALTER TABLE "platform_promotion_redemptions" ADD COLUMN "credit_reasons" jsonb;--> statement-breakpoint
ALTER TABLE "platform_promotion_redemptions" ADD COLUMN "credit_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "platform_promotion_redemptions" ADD COLUMN "credit_note" text;--> statement-breakpoint
ALTER TABLE "platform_promotion_redemptions" ADD COLUMN "credit_reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "platform_promotion_redemptions" ADD COLUMN "credit_reviewed_by" uuid;--> statement-breakpoint
CREATE INDEX "platform_promotion_redemptions_held_idx" ON "platform_promotion_redemptions" USING btree ("credit_at") WHERE "platform_promotion_redemptions"."credit_status" = 'HELD';--> statement-breakpoint
ALTER TABLE "platform_promotion_redemptions" ADD CONSTRAINT "platform_promotion_redemptions_credit_check" CHECK ("platform_promotion_redemptions"."credit_status" IN ('CREDITED', 'HELD', 'REJECTED'));
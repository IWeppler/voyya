CREATE TABLE "ad_checkouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"banner_id" uuid NOT NULL,
	"amount_minor" integer NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"checkout_url" text NOT NULL,
	"provider_payment_id" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone,
	CONSTRAINT "ad_checkouts_amount_check" CHECK ("ad_checkouts"."amount_minor" > 0),
	CONSTRAINT "ad_checkouts_status_check" CHECK ("ad_checkouts"."status" IN ('PENDING', 'APPROVED') AND ("ad_checkouts"."status" = 'APPROVED') = ("ad_checkouts"."paid_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "ad_checkouts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "image_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"image_path" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"issues" text[] DEFAULT '{}'::text[] NOT NULL,
	"note" text,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "image_reviews_kind_check" CHECK ("image_reviews"."kind" IN ('BANNER', 'PROMO_IMAGE')),
	CONSTRAINT "image_reviews_status_check" CHECK ("image_reviews"."status" IN ('PENDING', 'OK', 'DOUBT', 'SKIPPED'))
);
--> statement-breakpoint
ALTER TABLE "image_reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ad_banners" DROP CONSTRAINT "ad_banners_status_check";--> statement-breakpoint
ALTER TABLE "ad_banners" DROP CONSTRAINT "ad_banners_price_check";--> statement-breakpoint
ALTER TABLE "ai_settings" DROP CONSTRAINT "ai_settings_reads_check";--> statement-breakpoint
ALTER TABLE "ad_banners" ADD COLUMN "paid_minor" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_settings" ADD COLUMN "ad_reviews_per_day" integer DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_checkouts" ADD CONSTRAINT "ad_checkouts_banner_id_ad_banners_id_fk" FOREIGN KEY ("banner_id") REFERENCES "public"."ad_banners"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "image_reviews" ADD CONSTRAINT "image_reviews_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ad_checkouts_banner_idx" ON "ad_checkouts" USING btree ("banner_id","created_at");--> statement-breakpoint
CREATE INDEX "ad_checkouts_paid_idx" ON "ad_checkouts" USING btree ("paid_at") WHERE "ad_checkouts"."paid_at" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "ad_checkouts_payment_unique" ON "ad_checkouts" USING btree ("provider_payment_id");--> statement-breakpoint
CREATE INDEX "image_reviews_subject_idx" ON "image_reviews" USING btree ("subject_id","created_at");--> statement-breakpoint
CREATE INDEX "image_reviews_pending_idx" ON "image_reviews" USING btree ("next_attempt_at") WHERE "image_reviews"."status" = 'PENDING';--> statement-breakpoint
ALTER TABLE "ad_banners" ADD CONSTRAINT "ad_banners_status_check" CHECK ("ad_banners"."status" IN ('DRAFT', 'IN_REVIEW', 'AWAITING_PAYMENT', 'APPROVED', 'REJECTED'));--> statement-breakpoint
ALTER TABLE "ad_banners" ADD CONSTRAINT "ad_banners_price_check" CHECK ("ad_banners"."price_minor" >= 0 AND "ad_banners"."paid_minor" >= 0);--> statement-breakpoint
ALTER TABLE "ai_settings" ADD CONSTRAINT "ai_settings_reads_check" CHECK ("ai_settings"."menu_reads_per_day" >= 0 AND "ai_settings"."ad_reviews_per_day" >= 0);--> statement-breakpoint
-- Los que ya estaban aprobados se cobraron en la liquidación: corregirlos no se vuelve a cobrar.
UPDATE "ad_banners" SET "paid_minor" = "price_minor" WHERE "status" = 'APPROVED';

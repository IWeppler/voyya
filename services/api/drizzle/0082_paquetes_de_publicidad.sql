CREATE TABLE "ad_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"placement" text NOT NULL,
	"hours" integer NOT NULL,
	"price_minor" integer NOT NULL,
	"recommended" boolean DEFAULT false NOT NULL,
	CONSTRAINT "ad_packages_placement_check" CHECK ("ad_packages"."placement" IN ('BANNER', 'FEATURED')),
	CONSTRAINT "ad_packages_hours_check" CHECK ("ad_packages"."hours" BETWEEN 1 AND 2160),
	CONSTRAINT "ad_packages_price_check" CHECK ("ad_packages"."price_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "ad_packages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ad_settings" DROP CONSTRAINT "ad_settings_values_check";--> statement-breakpoint
ALTER TABLE "ad_settings" DROP CONSTRAINT "ad_settings_featured_check";--> statement-breakpoint
ALTER TABLE "ad_checkouts" ALTER COLUMN "banner_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_banners" ADD COLUMN "target" text DEFAULT 'MERCHANT' NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_banners" ADD COLUMN "product_id" uuid;--> statement-breakpoint
ALTER TABLE "ad_banners" ADD COLUMN "promotion_id" uuid;--> statement-breakpoint
ALTER TABLE "ad_checkouts" ADD COLUMN "featured_id" uuid;--> statement-breakpoint
ALTER TABLE "featured_placements" ADD COLUMN "status" text DEFAULT 'ACTIVE' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "ad_packages_duration_unique" ON "ad_packages" USING btree ("placement","hours");--> statement-breakpoint
CREATE UNIQUE INDEX "ad_packages_recommended_unique" ON "ad_packages" USING btree ("placement") WHERE "ad_packages"."recommended";--> statement-breakpoint
ALTER TABLE "ad_banners" ADD CONSTRAINT "ad_banners_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_banners" ADD CONSTRAINT "ad_banners_promotion_id_promotions_id_fk" FOREIGN KEY ("promotion_id") REFERENCES "public"."promotions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_checkouts" ADD CONSTRAINT "ad_checkouts_featured_id_featured_placements_id_fk" FOREIGN KEY ("featured_id") REFERENCES "public"."featured_placements"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ad_checkouts_featured_idx" ON "ad_checkouts" USING btree ("featured_id","created_at");--> statement-breakpoint
CREATE INDEX "featured_placements_merchant_idx" ON "featured_placements" USING btree ("merchant_id","created_at");--> statement-breakpoint
-- Los primeros paquetes salen de la tarifa por día que ya estaba puesta: nadie cambia de precio sin querer.
INSERT INTO "ad_packages" ("placement", "hours", "price_minor", "recommended")
SELECT 'BANNER', d * 24, d * "banner_daily_minor", d = 3 FROM "ad_settings", unnest(ARRAY[1, 3, 7]) AS d
UNION ALL
SELECT 'FEATURED', d * 24, d * "featured_daily_minor", d = 3 FROM "ad_settings", unnest(ARRAY[1, 3, 7]) AS d;--> statement-breakpoint
ALTER TABLE "ad_settings" DROP COLUMN "banner_daily_minor";--> statement-breakpoint
ALTER TABLE "ad_settings" DROP COLUMN "featured_daily_minor";--> statement-breakpoint
ALTER TABLE "ad_banners" ADD CONSTRAINT "ad_banners_target_check" CHECK ("ad_banners"."target" IN ('MERCHANT', 'PRODUCT', 'OFFER'));--> statement-breakpoint
ALTER TABLE "ad_checkouts" ADD CONSTRAINT "ad_checkouts_subject_check" CHECK (("ad_checkouts"."banner_id" IS NULL) <> ("ad_checkouts"."featured_id" IS NULL));--> statement-breakpoint
ALTER TABLE "ad_settings" ADD CONSTRAINT "ad_settings_values_check" CHECK ("ad_settings"."max_banners_per_city" BETWEEN 1 AND 50);--> statement-breakpoint
ALTER TABLE "ad_settings" ADD CONSTRAINT "ad_settings_featured_check" CHECK ("ad_settings"."max_featured_per_city" BETWEEN 1 AND 5);--> statement-breakpoint
ALTER TABLE "featured_placements" ADD CONSTRAINT "featured_placements_status_check" CHECK ("featured_placements"."status" IN ('AWAITING_PAYMENT', 'ACTIVE'));
ALTER TABLE "promotion_offer_stats" ADD COLUMN "web_impressions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "promotion_offer_stats" ADD COLUMN "web_clicks" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_banner_stats" ADD COLUMN "web_impressions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ad_banner_stats" ADD COLUMN "web_clicks" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "featured_placement_stats" ADD COLUMN "web_impressions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "featured_placement_stats" ADD COLUMN "web_clicks" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_stats" ADD COLUMN "web_impressions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_stats" ADD COLUMN "web_clicks" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campaign_stats" ADD COLUMN "web_adds" integer DEFAULT 0 NOT NULL;
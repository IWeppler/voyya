CREATE TABLE "featured_placement_stats" (
	"placement_id" uuid NOT NULL,
	"day" date NOT NULL,
	"surface" text NOT NULL,
	"impressions" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "featured_placement_stats_placement_id_day_surface_pk" PRIMARY KEY("placement_id","day","surface"),
	CONSTRAINT "featured_placement_stats_surface_check" CHECK ("featured_placement_stats"."surface" IN ('HOME', 'LIST'))
);
--> statement-breakpoint
ALTER TABLE "featured_placement_stats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "featured_placement_stats" ADD CONSTRAINT "featured_placement_stats_placement_id_featured_placements_id_fk" FOREIGN KEY ("placement_id") REFERENCES "public"."featured_placements"("id") ON DELETE cascade ON UPDATE no action;
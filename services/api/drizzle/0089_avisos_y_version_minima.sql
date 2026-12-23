CREATE TABLE "push_tickets" (
	"id" text PRIMARY KEY NOT NULL,
	"expo_token" text NOT NULL,
	"check_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "site_info" ADD COLUMN "min_customer_build" integer;--> statement-breakpoint
ALTER TABLE "site_info" ADD COLUMN "min_courier_build" integer;--> statement-breakpoint
CREATE INDEX "push_tickets_check_idx" ON "push_tickets" USING btree ("check_at");--> statement-breakpoint
ALTER TABLE "push_tickets" ENABLE ROW LEVEL SECURITY;
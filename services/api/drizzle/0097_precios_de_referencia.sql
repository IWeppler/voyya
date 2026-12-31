CREATE TABLE "catalog_photo_queue" (
	"product_id" uuid PRIMARY KEY NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reference_prices" (
	"barcode" text PRIMARY KEY NOT NULL,
	"price_minor" integer NOT NULL,
	"chains" integer NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "catalog_photo_queue" ADD CONSTRAINT "catalog_photo_queue_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_photo_queue" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reference_prices" ENABLE ROW LEVEL SECURITY;

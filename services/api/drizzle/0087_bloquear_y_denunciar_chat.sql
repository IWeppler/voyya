CREATE TABLE "chat_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"thread" text NOT NULL,
	"blocker" text NOT NULL,
	"customer_user_id" uuid,
	"merchant_id" uuid NOT NULL,
	"courier_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chat_blocks_thread_check" CHECK ("chat_blocks"."thread" IN ('MERCHANT', 'COURIER')),
	CONSTRAINT "chat_blocks_blocker_check" CHECK ("chat_blocks"."blocker" IN ('CUSTOMER', 'MERCHANT', 'COURIER')),
	CONSTRAINT "chat_blocks_courier_check" CHECK ("chat_blocks"."thread" <> 'COURIER' OR "chat_blocks"."courier_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "chat_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"thread" text NOT NULL,
	"reporter" text NOT NULL,
	"courier_id" uuid,
	"reason" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolution" text,
	CONSTRAINT "chat_reports_thread_check" CHECK ("chat_reports"."thread" IN ('MERCHANT', 'COURIER')),
	CONSTRAINT "chat_reports_reporter_check" CHECK ("chat_reports"."reporter" IN ('CUSTOMER', 'MERCHANT', 'COURIER')),
	CONSTRAINT "chat_reports_reason_check" CHECK ("chat_reports"."reason" IN ('INSULTS', 'HARASSMENT', 'SCAM', 'OTHER'))
);
--> statement-breakpoint
ALTER TABLE "chat_blocks" ADD CONSTRAINT "chat_blocks_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_reports" ADD CONSTRAINT "chat_reports_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chat_blocks_order_idx" ON "chat_blocks" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "chat_blocks_customer_idx" ON "chat_blocks" USING btree ("customer_user_id");--> statement-breakpoint
CREATE INDEX "chat_reports_order_idx" ON "chat_reports" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "chat_reports_created_idx" ON "chat_reports" USING btree ("resolved_at","created_at");--> statement-breakpoint
ALTER TABLE "chat_blocks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "chat_reports" ENABLE ROW LEVEL SECURITY;

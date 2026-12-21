CREATE TABLE "site_info" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"contact_email" text,
	"contact_phone" text,
	"play_store_url" text,
	"app_store_url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_info_single_row" CHECK ("site_info"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "site_info" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Valores iniciales (ADR 0108). El contacto se carga en el superadmin, Configuración → Web: el repo es público.
INSERT INTO "site_info" ("id", "play_store_url") VALUES (1, 'https://play.google.com/store/apps/details?id=ar.voyya.customer') ON CONFLICT DO NOTHING;

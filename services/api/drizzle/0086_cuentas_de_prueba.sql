ALTER TABLE "users" ADD COLUMN "is_test" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Las cuentas de ejemplo (ADR 0110). Las demás de prueba se marcan desde el panel.
UPDATE "users" SET "is_test" = true WHERE "email" LIKE '%@dev.pedilo.local';

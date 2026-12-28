ALTER TABLE "survey_responses" ADD COLUMN "completed_at" timestamp with time zone DEFAULT now();--> statement-breakpoint
-- Las que ya estaban se enviaron completas.
UPDATE "survey_responses" SET "completed_at" = "created_at";
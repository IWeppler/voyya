import type { AdIssue, AdReviewKind } from "@pedilo/domain";
import { sql } from "drizzle-orm";
import { check, index, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Solo para FKs (excepción documentada en ARCHITECTURE §4).
import { merchants } from "../merchants/schema";

/**
 * PENDING: en cola, la mira la IA. OK: la IA no le encontró nada. DOUBT: tiene dudas, decide el
 * admin. SKIPPED: no la miró (apagada, sin cupo o no respondió), decide el admin.
 */
export type ImageReviewStatus = "PENDING" | "OK" | "DOUBT" | "SKIPPED";

/** Revisión automática de cada imagen de publicidad enviada (ADR 0105): es la cola y el registro. */
export const imageReviews = pgTable(
  "image_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    kind: text("kind").$type<AdReviewKind>().notNull(),
    /** El banner o la promoción, según `kind`. */
    subjectId: uuid("subject_id").notNull(),
    /** La imagen que se revisó: si después cambia, esta revisión ya no vale. */
    imagePath: text("image_path").notNull(),
    status: text("status").$type<ImageReviewStatus>().notNull().default("PENDING"),
    issues: text("issues").array().$type<AdIssue[]>().notNull().default(sql`'{}'::text[]`),
    /** Una oración para el admin: qué vio la IA o por qué no la miró. */
    note: text("note"),
    attempts: smallint("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [
    index("image_reviews_subject_idx").on(t.subjectId, t.createdAt),
    index("image_reviews_pending_idx").on(t.nextAttemptAt).where(sql`${t.status} = 'PENDING'`),
    check("image_reviews_kind_check", sql`${t.kind} IN ('BANNER', 'PROMO_IMAGE')`),
    check("image_reviews_status_check", sql`${t.status} IN ('PENDING', 'OK', 'DOUBT', 'SKIPPED')`),
  ],
).enableRLS();

export type ImageReviewRow = typeof imageReviews.$inferSelect;

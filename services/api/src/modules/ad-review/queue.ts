import type { AdIssue, AdReviewKind } from "@pedilo/domain";
import { asc, inArray } from "drizzle-orm";
import { z } from "zod";

import type { DbOrTx } from "../../db/client";
import { imageReviews, type ImageReviewStatus } from "./schema";

/** Cola de revisión (ADR 0105). La usan `ads` y `promotions`; quien la procesa es `worker.ts`. */

export interface ImageReviewDto {
  status: ImageReviewStatus;
  issues: AdIssue[];
  note: string | null;
  reviewedAt: string | null;
}

export const imageReviewSchema = z
  .object({
    status: z.enum(["PENDING", "OK", "DOUBT", "SKIPPED"]),
    issues: z.array(z.string()).describe("Qué observó (`AD_ISSUES`)"),
    note: z.string().nullable(),
    reviewedAt: z.string().nullable(),
  })
  .nullable()
  .describe("Revisión automática de la imagen actual (ADR 0105); null si no tuvo");

/** Llamar en la transacción que deja la imagen en revisión. */
export async function enqueueImageReview(
  tx: DbOrTx,
  input: { kind: AdReviewKind; subjectId: string; merchantId: string; imagePath: string },
): Promise<void> {
  await tx.insert(imageReviews).values(input);
}

/** La última revisión de la imagen que cada uno tiene hoy. */
export async function currentReviews(db: DbOrTx, subjects: Array<{ id: string; imagePath: string | null }>): Promise<Map<string, ImageReviewDto>> {
  if (subjects.length === 0) return new Map();
  const rows = await db
    .select()
    .from(imageReviews)
    .where(inArray(imageReviews.subjectId, subjects.map((s) => s.id)))
    .orderBy(asc(imageReviews.createdAt));
  const current = new Map(subjects.map((s) => [s.id, s.imagePath]));
  const result = new Map<string, ImageReviewDto>();
  for (const r of rows) {
    if (current.get(r.subjectId) !== r.imagePath) continue;
    result.set(r.subjectId, { status: r.status, issues: r.issues, note: r.note, reviewedAt: r.reviewedAt?.toISOString() ?? null });
  }
  return result;
}

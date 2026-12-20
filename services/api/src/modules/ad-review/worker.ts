import { AD_ISSUE_TEXT, AdReviewKind, discountLabel } from "@pedilo/domain";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { AppError } from "../../lib/errors";
import { mediaBytes, mediaUrl } from "../../lib/media";
import { adBanners } from "../ads/schema";
import { approveBanner } from "../ads/service";
import { finishAiUsage, getAiSettings, reserveAiUsage } from "../ai/service";
import { categories } from "../catalog/schema";
import { merchants } from "../merchants/schema";
import { enqueueAdNotification } from "../notifications/service";
import { approvePromotionImage } from "../promotions/image";
import { promotions } from "../promotions/schema";
import { type AdReviewer, AdReviewerError, type AdVerdict } from "./reviewer";
import { type ImageReviewRow, imageReviews } from "./schema";

/**
 * Revisión automática de las imágenes de publicidad (ADR 0105). La IA publica lo que está bien y
 * nunca rechaza: ante una duda, o si no pudo mirarla, decide el admin, que recibe un aviso.
 */

const MAX_ATTEMPTS = 2;
/** El comercio está esperando: el reintento es enseguida. */
const RETRY_MS = 3_000;
/** Mientras se revisa, la fila queda tomada este tiempo (si el proceso muere, se reintenta después). */
const LEASE_MS = 2 * 60 * 1000;
const BATCH = 4;
const ACTOR = { userId: null, requestId: "ad-review" } as const;

export interface AdReviewContext {
  /** null = sin configurar: todo lo decide el admin. */
  reviewer: AdReviewer | null;
  payOnline: boolean;
  timeZone: string;
}

/** Procesa una tanda de la cola. Seguro con varias instancias (SKIP LOCKED). */
export async function processImageReviews(db: Db, ctx: AdReviewContext, now = new Date()): Promise<number> {
  const claimed = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(imageReviews)
      .where(and(eq(imageReviews.status, "PENDING"), lte(imageReviews.nextAttemptAt, now)))
      .orderBy(asc(imageReviews.nextAttemptAt))
      .limit(BATCH)
      .for("update", { skipLocked: true });
    if (rows.length) {
      await tx
        .update(imageReviews)
        .set({ attempts: sql`${imageReviews.attempts} + 1`, nextAttemptAt: new Date(now.getTime() + LEASE_MS) })
        .where(inArray(imageReviews.id, rows.map((r) => r.id)));
    }
    return rows;
  });
  await Promise.all(claimed.map((row) => reviewOne(db, ctx, row, now)));
  return claimed.length;
}

/** Los datos para revisarla; null si ya no está en revisión o le cambiaron la imagen. */
async function loadSubject(db: Db, row: ImageReviewRow) {
  const [merchant] = await db
    .select({ name: merchants.displayName, status: merchants.status, category: categories.name })
    .from(merchants)
    .innerJoin(categories, eq(categories.id, merchants.categoryId))
    .where(eq(merchants.id, row.merchantId));
  if (!merchant) return null;
  if (row.kind === AdReviewKind.BANNER) {
    const [b] = await db.select().from(adBanners).where(eq(adBanners.id, row.subjectId));
    return b?.status === "IN_REVIEW" && b.imagePath === row.imagePath ? { merchant, label: null } : null;
  }
  const [p] = await db.select().from(promotions).where(eq(promotions.id, row.subjectId));
  return p?.imageStatus === "IN_REVIEW" && p.imagePath === row.imagePath ? { merchant, label: discountLabel(p) } : null;
}

async function reviewOne(db: Db, ctx: AdReviewContext, row: ImageReviewRow, now: Date): Promise<void> {
  const subject = await loadSubject(db, row);
  if (!subject) return finish(db, row, { status: "SKIPPED", note: "Ya no estaba en revisión" });
  const { merchant, label } = subject;
  const toAdmin = (outcome: Outcome) => askAdmin(db, row, merchant.name, outcome);

  if (!ctx.reviewer) return toAdmin({ status: "SKIPPED", note: "La revisión automática no está configurada." });
  if (merchant.status !== "APPROVED") return toAdmin({ status: "SKIPPED", note: "El comercio no está aprobado." });
  const image = await mediaBytes(row.imagePath).catch(() => null);
  if (!image) return retry(db, row, now, () => toAdmin({ status: "SKIPPED", note: "No se pudo abrir la imagen." }));

  let usageId: string;
  try {
    usageId = await db.transaction(async (tx) => {
      const { adReviewsPerDay } = await getAiSettings(tx);
      await tx.select({ id: merchants.id }).from(merchants).where(eq(merchants.id, row.merchantId)).for("update");
      const reserved = await reserveAiUsage(tx, {
        merchantId: row.merchantId,
        feature: "ads.image_review",
        units: 1,
        perDay: adReviewsPerDay,
        timeZone: ctx.timeZone,
        actorUserId: null,
      });
      return reserved.id;
    });
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    return toAdmin({ status: "SKIPPED", note: "La revisión automática está apagada o el comercio llegó al máximo de hoy." });
  }

  let verdict: AdVerdict;
  try {
    const res = await ctx.reviewer.review({ kind: row.kind, image, merchantName: merchant.name, category: merchant.category, label });
    await finishAiUsage(db, usageId, "OK", res.usage);
    verdict = res.verdict;
  } catch (err) {
    await finishAiUsage(db, usageId, "FAILED", err instanceof AdReviewerError ? err.usage : null);
    return retry(db, row, now, () => toAdmin({ status: "SKIPPED", note: "La IA no respondió." }));
  }
  const note = verdict.note.trim().slice(0, 300) || null;
  if (verdict.issues.length > 0) return toAdmin({ status: "DOUBT", note, issues: [...new Set(verdict.issues)] });

  try {
    if (row.kind === AdReviewKind.BANNER) await approveBanner(db, row.subjectId, ACTOR, { payOnline: ctx.payOnline, imagePath: row.imagePath });
    else await approvePromotionImage(db, row.subjectId, ACTOR, row.imagePath);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    // Alguien la resolvió o la cambió mientras tanto.
    if ((err.details as { reason?: string } | undefined)?.reason === "NOT_IN_REVIEW" || err.statusCode === 404) {
      return finish(db, row, { status: "SKIPPED", note: "Ya no estaba en revisión" });
    }
    // La imagen está bien, pero no se puede publicar (sin cupo, fechas pasadas).
    return toAdmin({ status: "DOUBT", note: `La imagen está bien, pero: ${err.message}.`, issues: ["OTHER"] });
  }
  await finish(db, row, { status: "OK", note });
}

async function retry(db: Db, row: ImageReviewRow, now: Date, giveUp: () => Promise<void>): Promise<void> {
  if (row.attempts + 1 >= MAX_ATTEMPTS) return giveUp();
  await db.update(imageReviews).set({ nextAttemptAt: new Date(now.getTime() + RETRY_MS) }).where(eq(imageReviews.id, row.id));
}

type Outcome = Pick<ImageReviewRow, "status" | "note"> & Partial<Pick<ImageReviewRow, "issues">>;

async function finish(db: DbOrTx, row: ImageReviewRow, outcome: Outcome): Promise<void> {
  await db.update(imageReviews).set({ ...outcome, reviewedAt: new Date() }).where(eq(imageReviews.id, row.id));
}

async function askAdmin(db: Db, row: ImageReviewRow, merchantName: string, outcome: Outcome): Promise<void> {
  const labels = (outcome.issues ?? []).filter((i) => i !== "OTHER").map((i) => AD_ISSUE_TEXT[i].label);
  const banner = row.kind === AdReviewKind.BANNER;
  const url = mediaUrl(row.imagePath);
  await db.transaction(async (tx) => {
    await finish(tx, row, outcome);
    await enqueueAdNotification(tx, {
      kind: "AD_REVIEW",
      merchantId: row.merchantId,
      payload: {
        title: `${merchantName}: ${banner ? "banner" : "imagen de oferta"} para aprobar`,
        body: labels.join(", ") || outcome.note || "Está esperando tu decisión.",
        url: "/#revisar",
        tag: `${banner ? "banner" : "promo-image"}-${row.subjectId}`,
        ...(url?.startsWith("https://") && { image: url }),
      },
    });
  });
}

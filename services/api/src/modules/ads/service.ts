import { type AdCopy, adCopy, adDurationLabel, isAlcoholicProduct, AdPlacement, AdReviewKind, AdTarget, formatARSWhole } from "@pedilo/domain";
import { and, asc, desc, eq, gt, inArray, isNull, lte, ne, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { BANNER, media, mediaBytes, mediaPath, mediaUrl, processBanner } from "../../lib/media";
import { currentReviews, enqueueImageReview, type ImageReviewDto } from "../ad-review/queue";
import { type Actor, type MaybeActor, recordAudit } from "../audit/service";
import { adjustForAd, chargeAdFee } from "../billing/service";
import { listPublicCategories } from "../catalog/service";
import { findActiveCityBySlug } from "../geography/service";
import { getMerchantAccess, getMerchantNames, listApprovedMerchantsInCity, merchantCityIds, merchantHiddenReason } from "../merchants/service";
import { enqueueAdNotification } from "../notifications/service";
import { listCityOrderableProducts } from "../menu/service";
import { publicOffersByMerchant, visibleOfferIds } from "../promotions/service";
import type { EventChannel } from "../../lib/event-channel";
import { type AdBannerRow, AdBannerStatus, adBannerEvents, adBanners, adBannerStats, adPackages, adSettings } from "./schema";
import { nextFreeStart, peakOverlap } from "./slots";
import { bannerProducts, resolveSubject, subjectImagePath } from "./subjects";

/**
 * Banners de los comercios (ADR 0048).
 *
 * 1. El dueño elige qué promociona (su comercio, un producto o una oferta), la ciudad y un paquete
 *    (ADR 0106), y pone la foto: la de lo que promociona o una propia, mínimo 480 × 400, hasta 2 MB; se
 *    recorta alrededor del punto que elige. El texto lo arma Voyya (ADR 0140).
 * 2. Lo envía a revisión con el precio del paquete.
 * 3. La IA mira la imagen (ADR 0105). Si está bien, queda aprobada; si tiene dudas decide el admin,
 *    que también puede bajar uno publicado. Un rechazado se corrige y se reenvía.
 * 4. El comercio lo paga con Mercado Pago (`payments.ts`) y se publica solo. Sin la cuenta de
 *    Voyya configurada, se publica al aprobarse y se suma a la liquidación.
 * 5. Publicado, se ve entre sus fechas en la home de la ciudad, con el ícono de potenciado. El
 *    contenido ya no se cambia: el comercio solo puede pausarlo.
 */

const HOUR_MS = 60 * 60 * 1000;

export type BannerPhase = "DRAFT" | "IN_REVIEW" | "AWAITING_PAYMENT" | "REJECTED" | "SCHEDULED" | "LIVE" | "PAUSED" | "ENDED";

export interface BannerDto {
  id: string;
  merchantId: string;
  merchantName: string;
  cityId: string;
  /** Qué promociona y, si es un producto o una oferta, cuál (null si se borró). */
  target: AdTarget;
  targetId: string | null;
  title: string;
  imageUrl: string | null;
  status: AdBannerStatus;
  /** Derivado del estado, las fechas y la pausa. */
  phase: BannerPhase;
  rejectionReason: string | null;
  startsAt: string;
  endsAt: string;
  hours: number;
  priceMinor: number;
  /** Lo que falta pagar para publicarlo. */
  dueMinor: number;
  paused: boolean;
  /** En fecha pero sin mostrarse: la oferta que promociona está pausada, terminó o no tiene productos (ADR 0128). */
  offerOff: boolean;
  impressions: number;
  /** La parte de vistas y toques que vino de la web (ADR 0108). */
  webImpressions: number;
  webClicks: number;
  clicks: number;
  events: Array<{ action: string; reason: string | null; createdAt: string }>;
  /** Quién tiene la imagen en revisión: la IA (segundos) o una persona. Null si no está en revisión. */
  reviewer: "AUTO" | "PERSON" | null;
  createdAt: string;
}

/** Con lo que observó la IA: solo lo devuelve la lista del admin. */
export interface AdminBannerDto extends BannerDto {
  review: ImageReviewDto | null;
}

export interface PublicBannerDto {
  id: string;
  imageUrl: string;
  title: string;
  merchant: { slug: string; name: string };
  /** El producto que abre el toque; null = el comercio. */
  productId: string | null;
  /** Lo que escribe la app al lado de la foto (ADR 0140). */
  copy: AdCopy;
  /** Promociona algo +18: solo lo ven mayores, con la leyenda (spec 001). */
  ageRestricted: boolean;
}

export interface BannerInput {
  cityId: string;
  /** Tiene que ser la duración de un paquete a la venta. */
  hours: number;
  /** Sin fecha, sale apenas se publica. */
  startsAt?: string | undefined;
  target: AdTarget;
  targetId?: string | null | undefined;
}

export const hoursOf = (startsAt: Date, endsAt: Date) => Math.max(1, Math.round((endsAt.getTime() - startsAt.getTime()) / HOUR_MS));

function phaseOf(b: AdBannerRow, now: Date): BannerPhase {
  if (b.status !== AdBannerStatus.APPROVED) return b.status;
  if (b.endsAt <= now) return "ENDED";
  if (b.pausedAt) return "PAUSED";
  return b.startsAt > now ? "SCHEDULED" : "LIVE";
}

async function toDtos(db: DbOrTx, rows: AdBannerRow[], now = new Date()): Promise<AdminBannerDto[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [names, events, stats, reviews, offersOn] = await Promise.all([
    getMerchantNames(db, [...new Set(rows.map((r) => r.merchantId))]),
    db.select().from(adBannerEvents).where(inArray(adBannerEvents.bannerId, ids)).orderBy(asc(adBannerEvents.createdAt)),
    db
      .select({
        bannerId: adBannerStats.bannerId,
        impressions: sql<number>`sum(${adBannerStats.impressions})::int`,
        clicks: sql<number>`sum(${adBannerStats.clicks})::int`,
        webImpressions: sql<number>`sum(${adBannerStats.webImpressions})::int`,
        webClicks: sql<number>`sum(${adBannerStats.webClicks})::int`,
      })
      .from(adBannerStats)
      .where(inArray(adBannerStats.bannerId, ids))
      .groupBy(adBannerStats.bannerId),
    currentReviews(db, rows),
    visibleOfferIds(db, rows.flatMap((r) => r.promotionId ?? []), now),
  ]);
  const statsBy = new Map(stats.map((s) => [s.bannerId, s]));
  return rows.map((b) => ({
    id: b.id,
    merchantId: b.merchantId,
    merchantName: names.get(b.merchantId) ?? "",
    cityId: b.cityId,
    target: b.target,
    targetId: b.productId ?? b.promotionId,
    title: b.title,
    imageUrl: mediaUrl(b.imagePath),
    status: b.status,
    phase: phaseOf(b, now),
    rejectionReason: b.rejectionReason,
    startsAt: b.startsAt.toISOString(),
    endsAt: b.endsAt.toISOString(),
    hours: hoursOf(b.startsAt, b.endsAt),
    priceMinor: b.priceMinor,
    dueMinor: dueOf(b),
    paused: b.pausedAt !== null,
    offerOff: phaseOf(b, now) === "LIVE" && b.target === AdTarget.OFFER && !offersOn.has(b.promotionId ?? ""),
    impressions: statsBy.get(b.id)?.impressions ?? 0,
    webImpressions: statsBy.get(b.id)?.webImpressions ?? 0,
    webClicks: statsBy.get(b.id)?.webClicks ?? 0,
    clicks: statsBy.get(b.id)?.clicks ?? 0,
    events: events
      .filter((e) => e.bannerId === b.id)
      .map((e) => ({ action: e.action, reason: e.reason, createdAt: e.createdAt.toISOString() })),
    reviewer: b.status !== AdBannerStatus.IN_REVIEW ? null : reviews.get(b.id)?.status === "PENDING" ? "AUTO" : "PERSON",
    review: reviews.get(b.id) ?? null,
    createdAt: b.createdAt.toISOString(),
  }));
}

/** Lo que falta cobrar: si se corrigió uno ya pagado, solo la diferencia. */
export const dueOf = (b: Pick<AdBannerRow, "priceMinor" | "paidMinor">) => Math.max(0, b.priceMinor - b.paidMinor);

export async function loadBanner(db: DbOrTx, merchantId: string, bannerId: string, lock = false): Promise<AdBannerRow> {
  const q = db.select().from(adBanners).where(and(eq(adBanners.id, bannerId), eq(adBanners.merchantId, merchantId)));
  const [row] = lock ? await q.for("update") : await q;
  if (!row) throw notFound("Banner");
  return row;
}

export const bannerDto = async (db: DbOrTx, row: AdBannerRow) => (await toDtos(db, [row]))[0]!;

// ---------------------------------------------------------------------------
// Comercio
// ---------------------------------------------------------------------------

export async function listMerchantBanners(db: Db, merchantId: string, userId: string): Promise<BannerDto[]> {
  await getMerchantAccess(db, merchantId, userId);
  const rows = await db.select().from(adBanners).where(eq(adBanners.merchantId, merchantId)).orderBy(desc(adBanners.createdAt));
  return toDtos(db, rows);
}

export async function getMerchantBanner(db: Db, merchantId: string, bannerId: string, userId: string): Promise<BannerDto> {
  await getMerchantAccess(db, merchantId, userId);
  return bannerDto(db, await loadBanner(db, merchantId, bannerId));
}

// ---------------------------------------------------------------------------
// Configuración (admin)
// ---------------------------------------------------------------------------

export interface AdPackageDto {
  placement: AdPlacement;
  hours: number;
  priceMinor: number;
  recommended: boolean;
}

export interface AdSettingsDto {
  /** Lo que se vende en cada lugar (ADR 0106), del más corto al más largo. */
  packages: AdPackageDto[];
  maxBannersPerCity: number;
  /** «Destacado» en la lista de comercios (ADR 0073). */
  maxFeaturedPerCity: number;
  updatedAt: string | null;
}

/** Valores iniciales hasta que el admin los cambie (la migración ya los carga). */
const DEFAULT_SETTINGS = { maxBannersPerCity: 6, maxFeaturedPerCity: 2 } as const;

export async function getAdSettings(db: DbOrTx): Promise<AdSettingsDto> {
  const [row] = await db.select().from(adSettings).where(eq(adSettings.id, 1));
  const packages = await db
    .select({ placement: adPackages.placement, hours: adPackages.hours, priceMinor: adPackages.priceMinor, recommended: adPackages.recommended })
    .from(adPackages)
    .orderBy(asc(adPackages.placement), asc(adPackages.hours));
  return row
    ? { packages, maxBannersPerCity: row.maxBannersPerCity, maxFeaturedPerCity: row.maxFeaturedPerCity, updatedAt: row.updatedAt.toISOString() }
    : { packages, ...DEFAULT_SETTINGS, updatedAt: null };
}

/** El precio de un lugar por esa duración. Si el admin la sacó de la venta, hay que elegir otra. */
export async function priceOf(db: DbOrTx, placement: AdPlacement, hours: number): Promise<number> {
  const [pkg] = await db
    .select({ priceMinor: adPackages.priceMinor })
    .from(adPackages)
    .where(and(eq(adPackages.placement, placement), eq(adPackages.hours, hours)));
  if (!pkg) throw badRequest("Esa duración ya no está disponible: elegí otra", { field: "hours", reason: "NO_PACKAGE" });
  return pkg.priceMinor;
}

/** El admin cambia los paquetes y el cupo. Lo ya enviado o comprado conserva su precio. */
export async function updateAdSettings(
  db: Db,
  input: { packages?: AdPackageDto[] | undefined; maxBannersPerCity: number; maxFeaturedPerCity?: number | undefined },
  actor: Actor,
): Promise<AdSettingsDto> {
  for (const placement of Object.values(AdPlacement)) {
    const mine = (input.packages ?? []).filter((p) => p.placement === placement);
    if (new Set(mine.map((p) => p.hours)).size < mine.length) throw badRequest("Hay dos paquetes con la misma duración", { field: "packages" });
    if (mine.filter((p) => p.recommended).length > 1) throw badRequest("Recomendá uno solo por lugar", { field: "packages" });
  }
  return db.transaction(async (tx) => {
    const before = await getAdSettings(tx);
    const values = {
      maxBannersPerCity: input.maxBannersPerCity,
      maxFeaturedPerCity: input.maxFeaturedPerCity ?? before.maxFeaturedPerCity,
      updatedBy: actor.userId,
      updatedAt: new Date(),
    };
    await tx.insert(adSettings).values({ id: 1, ...values }).onConflictDoUpdate({ target: adSettings.id, set: values });
    if (input.packages) {
      await tx.delete(adPackages);
      if (input.packages.length > 0) await tx.insert(adPackages).values(input.packages);
    }
    await recordAudit(tx, actor, { action: "ad_settings.update", entityType: "ad_settings", entityId: "global", before, after: input });
    return getAdSettings(tx);
  });
}

async function validInput(db: DbOrTx, merchantId: string, input: BannerInput, now: Date) {
  const { startsAt, endsAt } = adDates(input, now);
  const priceMinor = await priceOf(db, AdPlacement.BANNER, input.hours);
  if (!(await merchantCityIds(db, merchantId)).includes(input.cityId)) {
    throw badRequest("Elegí una ciudad donde tengas sucursal", { field: "cityId" });
  }
  const subject = await resolveSubject(db, merchantId, input.target, input.targetId ?? null, now);
  assertOfferLasts(subject.endsAt, endsAt);
  return {
    cityId: input.cityId,
    target: input.target,
    productId: input.target === AdTarget.PRODUCT ? input.targetId! : null,
    promotionId: input.target === AdTarget.OFFER ? input.targetId! : null,
    title: subject.title.slice(0, 80),
    startsAt,
    endsAt,
    priceMinor,
  };
}

function assertOfferLasts(offerEndsAt: Date | null, endsAt: Date) {
  if (offerEndsAt && offerEndsAt < endsAt) {
    throw badRequest("Esa oferta termina antes que la publicidad: elegí menos tiempo o extendé la oferta", { field: "hours", reason: "OFFER_ENDS_FIRST" });
  }
}

/** Antes de enviarlo o cobrarlo: si promociona una oferta, que siga activa hasta el final. */
export async function assertOfferStillOn(db: DbOrTx, b: AdBannerRow, now = new Date()) {
  if (b.target !== AdTarget.OFFER) return;
  assertOfferLasts((await resolveSubject(db, b.merchantId, b.target, b.promotionId, now)).endsAt, datesFrom(b, now).endsAt);
}

/** Desde cuándo y hasta cuándo. Una fecha que ya pasó es «ahora»: las horas se pagan enteras. */
export function adDates(input: { startsAt?: string | undefined; hours: number }, now: Date) {
  const startsAt = new Date(Math.max(now.getTime(), input.startsAt ? new Date(input.startsAt).getTime() : 0));
  return { startsAt, endsAt: new Date(startsAt.getTime() + input.hours * HOUR_MS) };
}

export async function createBanner(db: Db, merchantId: string, input: BannerInput, actor: Actor): Promise<BannerDto> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  const values = await validInput(db, merchantId, input, new Date());
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(adBanners)
      .values({ merchantId, ...values })
      .returning();
    await tx.insert(adBannerEvents).values({ bannerId: row!.id, action: "CREATED", actorUserId: actor.userId });
    await recordAudit(tx, actor, { action: "ad_banner.create", entityType: "ad_banner", entityId: row!.id, after: values });
    return bannerDto(tx, row!);
  });
}

/**
 * Volver a publicar uno que terminó (ADR 0132): un borrador nuevo con lo mismo —qué promociona, la
 * ciudad, la duración y la imagen—, para revisarlo y enviarlo. El terminado queda con sus números. Si
 * ya había un borrador igual sin enviar, sigue con ese.
 */
export async function repeatBanner(db: Db, merchantId: string, bannerId: string, actor: Actor, now = new Date()): Promise<BannerDto> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  const old = await loadBanner(db, merchantId, bannerId);
  if (phaseOf(old, now) !== "ENDED") throw conflict("Solo se vuelve a publicar una publicidad que terminó", { reason: "NOT_ENDED" });
  const bytes = old.imagePath ? await mediaBytes(old.imagePath).catch(() => null) : null;
  // Una copia: cambiar la imagen del borrador borra la suya, no la del anterior.
  const imagePath = bytes ? mediaPath(merchantId, "banner") : null;
  if (bytes) await media.put(imagePath!, bytes, "image/webp");
  const dropCopy = async () => {
    if (imagePath) await media.remove(imagePath).catch(() => undefined);
  };
  try {
    const { row, created } = await db.transaction(async (tx) => {
      await loadBanner(tx, merchantId, bannerId, true);
      const drafts = await tx
        .select()
        .from(adBanners)
        .where(and(eq(adBanners.merchantId, merchantId), eq(adBanners.status, AdBannerStatus.DRAFT), eq(adBanners.cityId, old.cityId), eq(adBanners.target, old.target)));
      const same = drafts.find((d) => d.productId === old.productId && d.promotionId === old.promotionId && d.title === old.title && d.imagePath);
      if (same) return { row: same, created: false };
      const values = {
        merchantId,
        cityId: old.cityId,
        target: old.target,
        productId: old.productId,
        promotionId: old.promotionId,
        title: old.title,
        priceMinor: old.priceMinor,
        imagePath,
        ...adDates({ hours: hoursOf(old.startsAt, old.endsAt) }, now),
      };
      const [inserted] = await tx.insert(adBanners).values(values).returning();
      await tx.insert(adBannerEvents).values({ bannerId: inserted!.id, action: "CREATED", actorUserId: actor.userId });
      await recordAudit(tx, actor, { action: "ad_banner.repeat", entityType: "ad_banner", entityId: inserted!.id, after: { ...values, from: bannerId } });
      return { row: inserted!, created: true };
    });
    if (!created) await dropCopy();
    return bannerDto(db, row);
  } catch (err) {
    await dropCopy();
    throw err;
  }
}

/** Cambiar uno que esperaba el pago lo vuelve borrador: hay que enviarlo de nuevo. */
const afterEdit = (b: AdBannerRow) => (b.status === AdBannerStatus.AWAITING_PAYMENT ? AdBannerStatus.DRAFT : b.status);

const assertEditable = (b: AdBannerRow) => {
  if (b.status === AdBannerStatus.APPROVED) {
    throw conflict("Un banner aprobado no se puede cambiar: pausalo y armá otro", { reason: "BANNER_LOCKED" });
  }
  if (b.status === AdBannerStatus.IN_REVIEW) throw conflict("El banner está en revisión: esperá la respuesta", { reason: "BANNER_IN_REVIEW" });
};

export async function updateBanner(db: Db, merchantId: string, bannerId: string, input: BannerInput, actor: Actor): Promise<BannerDto> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  const values = await validInput(db, merchantId, input, new Date());
  return db.transaction(async (tx) => {
    const before = await loadBanner(tx, merchantId, bannerId, true);
    assertEditable(before);
    const [row] = await tx
      .update(adBanners)
      .set({ ...values, status: afterEdit(before), updatedAt: new Date() })
      .where(eq(adBanners.id, bannerId))
      .returning();
    await tx.insert(adBannerEvents).values({ bannerId, action: "EDITED", actorUserId: actor.userId });
    return bannerDto(tx, row!);
  });
}

export async function setBannerImage(
  db: Db,
  merchantId: string,
  bannerId: string,
  bytes: Buffer,
  focus: { x: number; y: number },
  actor: Actor,
): Promise<BannerDto> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  assertEditable(await loadBanner(db, merchantId, bannerId));
  const image = await processBanner(bytes, focus);
  const path = mediaPath(merchantId, "banner");
  await media.put(path, image, "image/webp");
  let previous: string | null = null;
  let row: AdBannerRow;
  try {
    row = await db.transaction(async (tx) => {
      const before = await loadBanner(tx, merchantId, bannerId, true);
      assertEditable(before);
      previous = before.imagePath;
      const [updated] = await tx.update(adBanners).set({ imagePath: path, status: afterEdit(before), updatedAt: new Date() }).where(eq(adBanners.id, bannerId)).returning();
      await tx.insert(adBannerEvents).values({ bannerId, action: "EDITED", reason: "Imagen nueva", actorUserId: actor.userId });
      return updated!;
    });
  } catch (err) {
    await media.remove(path).catch(() => undefined);
    throw err;
  }
  if (previous) await media.remove(previous).catch(() => undefined);
  return bannerDto(db, row);
}

/** Usa la foto de lo que promociona (ADR 0106), con el encuadre elegido. */
export async function setBannerImageFromSubject(db: Db, merchantId: string, bannerId: string, focus: { x: number; y: number }, actor: Actor): Promise<BannerDto> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  const b = await loadBanner(db, merchantId, bannerId);
  const path = await subjectImagePath(db, merchantId, b.target, b.productId ?? b.promotionId);
  const bytes = path ? await mediaBytes(path).catch(() => null) : null;
  if (!bytes) throw badRequest("Lo que promocionás no tiene foto: subí una imagen", { field: "file", reason: "NO_SUBJECT_IMAGE" });
  return setBannerImage(db, merchantId, bannerId, bytes, focus, actor);
}

/** No se cobra publicidad de un comercio que la app no muestra (ADR 0128). */
export async function assertMerchantVisible(db: DbOrTx, merchantId: string, cityId: string): Promise<void> {
  const reason = await merchantHiddenReason(db, merchantId, cityId);
  if (reason) throw conflict(reason, { reason: "MERCHANT_HIDDEN" });
}

/** Enviar a revisión (borrador o rechazado). Se cotiza con el precio de hoy, y solo si hay lugar. */
export async function submitBanner(db: Db, merchantId: string, bannerId: string, actor: Actor): Promise<BannerDto> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  return db.transaction(async (tx) => {
    const b = await loadBanner(tx, merchantId, bannerId, true);
    assertEditable(b);
    if (!b.imagePath) throw badRequest("Subí la imagen del banner antes de enviarlo", { field: "file" });
    const now = new Date();
    await assertMerchantVisible(tx, merchantId, b.cityId);
    await assertOfferStillOn(tx, b, now);
    const priceMinor = await priceOf(tx, AdPlacement.BANNER, hoursOf(b.startsAt, b.endsAt));
    await assertSlot(tx, b, now);
    const [row] = await tx
      .update(adBanners)
      .set({ status: AdBannerStatus.IN_REVIEW, priceMinor, ...datesFrom(b, now), updatedAt: now })
      .where(eq(adBanners.id, bannerId))
      .returning();
    await tx.insert(adBannerEvents).values({ bannerId, action: "SUBMITTED", actorUserId: actor.userId });
    await enqueueImageReview(tx, { kind: AdReviewKind.BANNER, subjectId: bannerId, merchantId, imagePath: b.imagePath });
    return bannerDto(tx, row!);
  });
}

/** Pausar o reanudar un banner aprobado (no vuelve a revisión; el cobro no se devuelve). */
export async function setBannerPaused(db: Db, merchantId: string, bannerId: string, paused: boolean, actor: Actor): Promise<BannerDto> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  return db.transaction(async (tx) => {
    const b = await loadBanner(tx, merchantId, bannerId, true);
    if (b.status !== AdBannerStatus.APPROVED) throw conflict("Solo se pausa un banner aprobado", { reason: "NOT_APPROVED" });
    if ((b.pausedAt !== null) === paused) return bannerDto(tx, b);
    const [row] = await tx
      .update(adBanners)
      .set({ pausedAt: paused ? new Date() : null, updatedAt: new Date() })
      .where(eq(adBanners.id, bannerId))
      .returning();
    await tx.insert(adBannerEvents).values({ bannerId, action: paused ? "PAUSED" : "RESUMED", actorUserId: actor.userId });
    return bannerDto(tx, row!);
  });
}

// ---------------------------------------------------------------------------
// Moderación (admin)
// ---------------------------------------------------------------------------

export async function listBannersForAdmin(db: Db, status: AdBannerStatus | undefined): Promise<AdminBannerDto[]> {
  const rows = await db
    .select()
    .from(adBanners)
    .where(status ? eq(adBanners.status, status) : ne(adBanners.status, AdBannerStatus.DRAFT))
    .orderBy(status === AdBannerStatus.IN_REVIEW ? asc(adBanners.updatedAt) : desc(adBanners.updatedAt))
    .limit(200);
  return toDtos(db, rows);
}

/** La pantalla del comercio donde se ve la revisión, se paga y se confirma que salió. */
export const bannerPath = (b: Pick<AdBannerRow, "merchantId" | "id">) => `/m/${b.merchantId}/banners/${b.id}/status`;
const tagOf = (bannerId: string) => `banner-${bannerId}`;

const notifyMerchant = (tx: DbOrTx, b: AdBannerRow, title: string, body: string) =>
  enqueueAdNotification(tx, { kind: "AD_UPDATE", merchantId: b.merchantId, payload: { title, body, url: bannerPath(b), tag: tagOf(b.id) } });

/**
 * El comercio paga horas enteras: si la revisión o el pago terminaron después del inicio, las dos
 * fechas se corren.
 */
function datesFrom(b: AdBannerRow, now: Date) {
  const late = Math.max(0, now.getTime() - b.startsAt.getTime());
  return { startsAt: new Date(b.startsAt.getTime() + late), endsAt: new Date(b.endsAt.getTime() + late) };
}

const whenFormat = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** «23 de diciembre, 18:40», hora de Argentina. */
export const shortWhen = (d: Date) => whenFormat.format(d);

/** Cupo por ciudad: cuántos banners aprobados coinciden en un mismo momento. Lo serializa el bloqueo de la ciudad. */
export async function assertSlot(tx: DbOrTx, b: AdBannerRow, now = new Date()): Promise<void> {
  const { maxBannersPerCity } = await getAdSettings(tx);
  const wanted = datesFrom(b, now);
  await tx.execute(sql`SELECT id FROM cities WHERE id = ${b.cityId} FOR UPDATE`);
  const taken = await tx
    .select({ startsAt: adBanners.startsAt, endsAt: adBanners.endsAt })
    .from(adBanners)
    .where(and(eq(adBanners.cityId, b.cityId), eq(adBanners.status, AdBannerStatus.APPROVED), gt(adBanners.endsAt, wanted.startsAt)));
  if (peakOverlap(taken, wanted) >= maxBannersPerCity) {
    throw conflict(`No queda lugar para otro banner en esas fechas. Se libera uno el ${shortWhen(nextFreeStart(taken, wanted, maxBannersPerCity))}.`, { reason: "NO_SLOTS" });
  }
}

/**
 * Sale publicado. Si no lo aprobó un admin recién, le avisa: es su momento de bajarlo. `b` es la
 * fila bloqueada. Si había pagado más de lo que sale ahora (lo corrigió con un paquete más barato), la
 * diferencia va a favor en su liquidación (ADR 0128).
 */
export async function publishBanner(tx: DbOrTx, b: AdBannerRow, paidMinor: number, byAdmin: boolean, now = new Date()): Promise<AdBannerRow> {
  const left = Math.max(0, paidMinor - b.priceMinor);
  if (left > 0) await adjustForAd(tx, b.merchantId, -left, `Pago de más por el banner «${b.title}»`, null);
  const [row] = await tx
    .update(adBanners)
    .set({ status: AdBannerStatus.APPROVED, rejectionReason: null, paidMinor: paidMinor - left, ...datesFrom(b, now), approvedAt: now, updatedAt: now })
    .where(eq(adBanners.id, b.id))
    .returning();
  await notifyMerchant(tx, row!, "Tu banner está publicado", `${row!.startsAt > now ? "Sale solo en la fecha que elegiste." : "Ya se ve en el inicio de la app."}${left > 0 ? ` Te quedaron ${formatARSWhole(left)} a favor en tu liquidación.` : ""}`);
  if (!byAdmin) {
    const name = (await getMerchantNames(tx, [b.merchantId])).get(b.merchantId) ?? "Un comercio";
    const imageUrl = mediaUrl(b.imagePath);
    await enqueueAdNotification(tx, {
      kind: "AD_PUBLISHED",
      merchantId: b.merchantId,
      payload: {
        title: `${name} publicó un banner`,
        body: `${b.title} · ${adDurationLabel(hoursOf(b.startsAt, b.endsAt))} · ${formatARSWhole(b.priceMinor)}. Si algo no va, bajalo desde el inicio.`,
        url: "/#publicado",
        tag: tagOf(b.id),
        ...(imageUrl?.startsWith("https://") && { image: imageUrl }),
      },
    });
  }
  return row!;
}

/**
 * La imagen está bien: lo decide el admin o la revisión automática (`actor.userId` null, que además
 * pasa la imagen que miró). Si falta pagar y se cobra con Mercado Pago, queda esperando el pago; si
 * no, se publica y lo que falte va a la liquidación semanal.
 */
export async function approveBanner(
  db: Db,
  bannerId: string,
  actor: MaybeActor,
  opts: { payOnline: boolean; imagePath?: string },
): Promise<BannerDto> {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(adBanners).where(eq(adBanners.id, bannerId)).for("update");
    if (!b) throw notFound("Banner");
    if (b.status !== AdBannerStatus.IN_REVIEW || (opts.imagePath && opts.imagePath !== b.imagePath)) {
      throw conflict("El banner no está en revisión", { reason: "NOT_IN_REVIEW" });
    }
    const now = new Date();
    await assertSlot(tx, b, now);
    const due = dueOf(b);
    await tx.insert(adBannerEvents).values({ bannerId, action: "APPROVED", actorUserId: actor.userId, ...(!actor.userId && { reason: "Revisión automática" }) });
    await recordAudit(tx, actor, { action: "ad_banner.approve", entityType: "ad_banner", entityId: bannerId, after: { priceMinor: b.priceMinor, dueMinor: due } });
    if (due > 0 && opts.payOnline) {
      const [row] = await tx
        .update(adBanners)
        .set({ status: AdBannerStatus.AWAITING_PAYMENT, rejectionReason: null, updatedAt: now })
        .where(eq(adBanners.id, bannerId))
        .returning();
      await notifyMerchant(tx, row!, "Tu banner está aprobado", `Pagá ${formatARSWhole(due)} y sale publicado al instante.`);
      return bannerDto(tx, row!);
    }
    if (due > 0) await assertMerchantVisible(tx, b.merchantId, b.cityId);
    await chargeAdFee(tx, b.merchantId, due, `Banner «${b.title}» (${adDurationLabel(hoursOf(b.startsAt, b.endsAt))}, ${formatARSWhole(due)})`, actor.userId);
    return bannerDto(tx, await publishBanner(tx, b, b.paidMinor + due, actor.userId !== null, now));
  });
}

const REJECTABLE: AdBannerStatus[] = [AdBannerStatus.IN_REVIEW, AdBannerStatus.AWAITING_PAYMENT, AdBannerStatus.APPROVED];

/**
 * Rechazar, pedir cambios o bajar uno publicado, con un motivo concreto. El comercio lo corrige y
 * lo reenvía; lo que ya pagó le queda a favor en ese banner.
 */
export async function rejectBanner(db: Db, bannerId: string, reason: string, actor: Actor): Promise<BannerDto> {
  return db.transaction(async (tx) => {
    const [b] = await tx.select().from(adBanners).where(eq(adBanners.id, bannerId)).for("update");
    if (!b) throw notFound("Banner");
    if (!REJECTABLE.includes(b.status)) throw conflict("El banner no está en revisión ni publicado", { reason: "NOT_IN_REVIEW" });
    const [row] = await tx
      .update(adBanners)
      .set({ status: AdBannerStatus.REJECTED, rejectionReason: reason.trim(), updatedAt: new Date() })
      .where(eq(adBanners.id, bannerId))
      .returning();
    await tx.insert(adBannerEvents).values({ bannerId, action: "REJECTED", reason: reason.trim(), actorUserId: actor.userId });
    await recordAudit(tx, actor, { action: "ad_banner.reject", entityType: "ad_banner", entityId: bannerId, before: { status: b.status }, after: { reason } });
    await notifyMerchant(tx, row!, b.status === AdBannerStatus.APPROVED ? "Bajamos tu banner" : "Tu banner necesita un cambio", reason.trim());
    return bannerDto(tx, row!);
  });
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

/** Banners vigentes de la ciudad: aprobados, sin pausa, dentro de fechas y de comercios aprobados. */
export async function listCityBanners(db: Db, citySlug: string, adult = false, now = new Date()): Promise<PublicBannerDto[] | null> {
  const city = await findActiveCityBySlug(db, citySlug);
  if (!city) return null;
  const rows = await db
    .select()
    .from(adBanners)
    .where(
      and(
        eq(adBanners.cityId, city.id),
        eq(adBanners.status, AdBannerStatus.APPROVED),
        isNull(adBanners.pausedAt),
        lte(adBanners.startsAt, now),
        gt(adBanners.endsAt, now),
      ),
    )
    .orderBy(asc(adBanners.approvedAt));
  if (rows.length === 0) return [];
  // Solo de comercios aprobados (uno suspendido deja de mostrarse).
  const merchants = await listApprovedMerchantsInCity(db, citySlug, { merchantIds: [...new Set(rows.map((r) => r.merchantId))], now });
  const bySlug = new Map((merchants ?? []).map((m) => [m.id, m]));
  const [opens, offersBy, categories] = await Promise.all([bannerProducts(db, rows), publicOffersByMerchant(db, [...bySlug.keys()], now), listPublicCategories(db, "MERCHANT")]);
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const products = new Map((await listCityOrderableProducts(db, [...bySlug.values()], [...new Set(opens.values())], true)).map((p) => [p.productId, p]));
  return rows.flatMap((b) => {
    const m = bySlug.get(b.merchantId);
    // Un comercio cerrado no se publicita (ADR 0073).
    if (!m?.openNow || !b.imagePath) return [];
    const offers = offersBy.get(m.id) ?? [];
    const offer = b.target === AdTarget.OFFER ? offers.find((o) => o.id === b.promotionId) : undefined;
    // Una oferta pausada, terminada o sin productos no se promociona: el cliente no la encontraría (ADR 0128).
    if (b.target === AdTarget.OFFER && !offer) return [];
    const product = products.get(opens.get(b.id) ?? "") ?? null;
    const copy = offer
      ? adCopy({ target: AdTarget.OFFER, merchantName: m.displayName, offer, product })
      : product
        ? adCopy({ target: AdTarget.PRODUCT, merchantName: m.displayName, product, offers })
        : // El producto ya no está: el banner sigue, con el comercio.
          adCopy({ target: AdTarget.MERCHANT, merchantName: m.displayName, category: categoryName.get(m.categoryId) ?? "" });
    const ageRestricted = Boolean(product?.ageRestricted || offer?.ageRestricted) || [b.title, copy.title, copy.detail].some((text) => text && isAlcoholicProduct(text));
    if (ageRestricted && !adult) return [];
    return [{ id: b.id, ageRestricted, imageUrl: mediaUrl(b.imagePath)!, title: b.title, merchant: { slug: m.slug, name: m.displayName }, productId: product?.productId ?? null, copy }];
  });
}

/** Impresión o clic: contador del día (hora de Argentina). Ignora banners que no existen. */
export async function trackBanner(db: Db, bannerId: string, kind: "impression" | "click", channel: EventChannel = "APP", now = new Date()): Promise<void> {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(now);
  const [exists] = await db.select({ id: adBanners.id }).from(adBanners).where(eq(adBanners.id, bannerId));
  if (!exists) return;
  const web = channel === "WEB" ? 1 : 0;
  const inc =
    kind === "impression"
      ? { impressions: 1, clicks: 0, webImpressions: web, webClicks: 0 }
      : { impressions: 0, clicks: 1, webImpressions: 0, webClicks: web };
  await db
    .insert(adBannerStats)
    .values({ bannerId, day, ...inc })
    .onConflictDoUpdate({
      target: [adBannerStats.bannerId, adBannerStats.day],
      set:
        kind === "impression"
          ? { impressions: sql`${adBannerStats.impressions} + 1`, webImpressions: sql`${adBannerStats.webImpressions} + ${web}` }
          : { clicks: sql`${adBannerStats.clicks} + 1`, webClicks: sql`${adBannerStats.webClicks} + ${web}` },
    });
}

export { BANNER };

/** El banner existe y es de ese comercio (para atribuirle un pedido, ADR 0050). */
export async function isMerchantBanner(db: DbOrTx, bannerId: string, merchantId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: adBanners.id })
    .from(adBanners)
    .where(and(eq(adBanners.id, bannerId), eq(adBanners.merchantId, merchantId)));
  return Boolean(row);
}

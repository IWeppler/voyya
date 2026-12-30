import { randomUUID } from "node:crypto";

import { and, desc, eq, gt } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { conflict, notFound, serviceUnavailable } from "../../lib/errors";
import { formatARSWhole } from "@pedilo/domain";
import { type Actor, recordAudit } from "../audit/service";
import { adjustForAd } from "../billing/service";
import { getMerchantAccess } from "../merchants/service";
import { enqueueAdminAlert, enqueueAdNotification } from "../notifications/service";
import type { ProviderPayment } from "../payments/gateway";
import type { PaymentsContext } from "../payments/service";
import { activateFeatured, assertFeaturedSlot, type FeaturedDto, featuredDto, featuredPath, getMerchantFeatured, loadFeatured } from "./featured";
import { adBannerEvents, adBanners, AdBannerStatus, adCheckouts, featuredPlacements } from "./schema";
import { assertMerchantVisible, assertOfferStillOn, assertSlot, type BannerDto, bannerDto, bannerPath, dueOf, getMerchantBanner, loadBanner, publishBanner } from "./service";

/**
 * Pago de la publicidad, en la cuenta de Voyya: con Mercado Pago (ADR 0105 y 0106) o por
 * transferencia, que confirma el admin (ADR 0132). Un destacado se
 * paga al elegirlo: no lleva imagen que revisar. Un banner se paga con la imagen ya
 * aprobada, y al acreditarse el banner se publica solo: lo confirma el webhook o, si no llegó, la
 * pantalla del comercio al volver de pagar.
 */

const REFERENCE_PREFIX = "ad:";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Un link sin usar se reutiliza este rato, si el monto no cambió. */
const REUSE_MS = 60 * 60 * 1000;
const TTL_MS = 24 * 60 * 60 * 1000;
/** Hasta cuándo se consulta a Mercado Pago por un cobro que no se confirmó. */
const SYNC_MS = 3 * 24 * 60 * 60 * 1000;

export const isAdPayment = (p: ProviderPayment) => p.externalReference?.startsWith(REFERENCE_PREFIX) ?? false;

/** ¿Se puede cobrar en el momento? Sin la cuenta de Voyya, los banners van a la liquidación. */
export const canPayOnline = (ctx: PaymentsContext | null) => Boolean(ctx?.platformAccessToken);

/** Crea (o reutiliza) el link de pago de un banner aprobado. Solo el dueño. */
export async function createBannerCheckout(
  db: Db,
  ctx: PaymentsContext | null,
  merchantId: string,
  bannerId: string,
  userId: string,
  now = new Date(),
): Promise<{ url: string; amountMinor: number }> {
  await getMerchantAccess(db, merchantId, userId, { owner: true });
  const b = await loadBanner(db, merchantId, bannerId);
  if (b.status !== AdBannerStatus.AWAITING_PAYMENT) throw conflict("Este banner no tiene un pago pendiente", { reason: "NOT_AWAITING_PAYMENT" });
  platformToken(ctx);
  // Antes de cobrar: que el comercio se vea, que haya lugar y que lo que promociona siga en pie.
  await assertMerchantVisible(db, merchantId, b.cityId);
  await assertOfferStillOn(db, b, now);
  await db.transaction((tx) => assertSlot(tx, b, now));
  return checkoutFor(db, ctx, { column: "bannerId", id: bannerId, amountMinor: dueOf(b), description: "Banner en el inicio de Voyya", returnPath: bannerPath(b), userId }, now);
}

function platformToken(ctx: PaymentsContext | null) {
  if (!ctx?.platformAccessToken) throw serviceUnavailable("El pago no está disponible en este momento. Probá más tarde.", { reason: "CHECKOUT_UNAVAILABLE" });
  return { ctx, token: ctx.platformAccessToken };
}

/** El link de Mercado Pago de un banner o un destacado: se reutiliza uno reciente por el mismo monto. */
async function checkoutFor(
  db: Db,
  maybeCtx: PaymentsContext | null,
  s: { column: "bannerId" | "featuredId"; id: string; amountMinor: number; description: string; returnPath: string; userId: string },
  now: Date,
): Promise<{ url: string; amountMinor: number }> {
  const { ctx, token } = platformToken(maybeCtx);
  const { amountMinor } = s;
  const [recent] = await db
    .select()
    .from(adCheckouts)
    .where(
      and(
        eq(adCheckouts[s.column], s.id),
        eq(adCheckouts.status, "PENDING"),
        eq(adCheckouts.amountMinor, amountMinor),
        gt(adCheckouts.createdAt, new Date(now.getTime() - REUSE_MS)),
      ),
    )
    .orderBy(desc(adCheckouts.createdAt))
    .limit(1);
  if (recent) return { url: recent.checkoutUrl, amountMinor };

  const id = randomUUID();
  const preference = await ctx.gateway.createCheckoutPreference(
    token,
    {
      transactionAmount: amountMinor / 100,
      externalReference: `${REFERENCE_PREFIX}${id}`,
      description: s.description,
      notificationUrl: ctx.notificationUrl,
      returnUrl: `${ctx.panelUrl ?? "http://localhost:3000"}${s.returnPath}?pago=1`,
      expiresAt: new Date(now.getTime() + TTL_MS),
    },
    id,
  );
  await db.insert(adCheckouts).values({ id, [s.column]: s.id, amountMinor, checkoutUrl: preference.url, createdBy: s.userId, createdAt: now });
  return { url: preference.url, amountMinor };
}

/** El link para pagar un destacado que eligió el comercio (ADR 0106). Solo el dueño. */
export async function createFeaturedCheckout(
  db: Db,
  ctx: PaymentsContext | null,
  merchantId: string,
  featuredId: string,
  userId: string,
  now = new Date(),
): Promise<{ url: string; amountMinor: number }> {
  await getMerchantAccess(db, merchantId, userId, { owner: true });
  const f = await loadFeatured(db, merchantId, featuredId);
  if (f.status !== "AWAITING_PAYMENT") throw conflict("Este destacado no tiene un pago pendiente", { reason: "NOT_AWAITING_PAYMENT" });
  platformToken(ctx);
  await assertMerchantVisible(db, merchantId, f.cityId);
  await db.transaction((tx) => assertFeaturedSlot(tx, f, now));
  return checkoutFor(db, ctx, { column: "featuredId", id: f.id, amountMinor: f.priceMinor, description: "Destacado en la lista de Voyya", returnPath: featuredPath(f), userId }, now);
}

/**
 * Aplica un pago a su banner o destacado. Idempotente. La plata que entró siempre cuenta: si espera
 * el pago se publica (aunque el cupo se haya llenado mientras pagaba); si estaba en otro estado,
 * queda pago para cuando se apruebe; y lo que sobre (pagó dos links) va a favor en su liquidación.
 * Si Mercado Pago devuelve la plata, la publicidad se baja (ADR 0128).
 * Devuelve un error si el pago no corresponde.
 */
export async function applyAdPayment(db: Db, provider: ProviderPayment, now = new Date()): Promise<string | null> {
  const checkoutId = (provider.externalReference ?? "").slice(REFERENCE_PREFIX.length);
  if (!isAdPayment(provider) || !UUID.test(checkoutId)) return "El pago no es de una publicidad";
  if (REVERSED.includes(provider.status)) return reverseAdPayment(db, checkoutId, provider.id, now);
  if (provider.status !== "approved") return null;
  return db.transaction(async (tx) => {
    const [checkout] = await tx.select().from(adCheckouts).where(eq(adCheckouts.id, checkoutId)).for("update");
    if (!checkout) return "Cobro desconocido";
    if (checkout.status === "APPROVED") {
      if (checkout.refundedAt && checkout.providerPaymentId === provider.id) return "Mercado Pago volvió a acreditar un pago que había devuelto: revisá esa publicidad";
      return checkout.providerPaymentId === provider.id ? null : "Pagaron dos veces la misma publicidad: devolver este pago desde Mercado Pago";
    }
    if (Math.round(provider.transactionAmount * 100) !== checkout.amountMinor) return "El monto del pago no coincide con el cobro";

    await tx.update(adCheckouts).set({ status: "APPROVED", providerPaymentId: provider.id, paidAt: now }).where(eq(adCheckouts.id, checkout.id));
    await settleAd(tx, checkout, { userId: checkout.createdBy, requestId: "mp-ads" }, { paymentId: provider.id, byAdmin: false }, now);
    return null;
  });
}

/** Entró la plata de un cobro: publica lo que esperaba el pago y, lo que sobra, va a favor en la liquidación. */
async function settleAd(
  tx: DbOrTx,
  checkout: typeof adCheckouts.$inferSelect,
  actor: Actor,
  payment: { paymentId: string; byAdmin: boolean },
  now: Date,
): Promise<void> {
  const { paymentId } = payment;
  const credit = async (merchantId: string, creditMinor: number, what: string) => {
    await adjustForAd(tx, merchantId, -creditMinor, `Pago de más por ${what}`, checkout.createdBy);
    await tx.update(adCheckouts).set({ creditedMinor: creditMinor }).where(eq(adCheckouts.id, checkout.id));
  };

  if (checkout.featuredId) {
    const [f] = await tx.select().from(featuredPlacements).where(eq(featuredPlacements.id, checkout.featuredId)).for("update");
    const waiting = f!.status === "AWAITING_PAYMENT";
    if (waiting) await activateFeatured(tx, f!, now);
    else await credit(f!.merchantId, checkout.amountMinor, "el destacado");
    await recordAudit(tx, actor, {
      action: "featured.paid",
      entityType: "featured_placement",
      entityId: f!.id,
      after: { paymentId, amountMinor: checkout.amountMinor, creditMinor: waiting ? 0 : checkout.amountMinor },
    });
    return;
  }

  const [row] = await tx.select().from(adBanners).where(eq(adBanners.id, checkout.bannerId!)).for("update");
  const b = row!;
  const applied = Math.min(checkout.amountMinor, dueOf(b));
  const creditMinor = checkout.amountMinor - applied;
  const paidMinor = b.paidMinor + applied;
  await tx.insert(adBannerEvents).values({ bannerId: b.id, action: "PAID", actorUserId: actor.userId });
  if (creditMinor > 0) await credit(b.merchantId, creditMinor, `el banner «${b.title}»`);
  await recordAudit(tx, actor, {
    action: "ad_banner.paid",
    entityType: "ad_banner",
    entityId: b.id,
    after: { paymentId, amountMinor: checkout.amountMinor, creditMinor },
  });
  if (b.status === AdBannerStatus.AWAITING_PAYMENT && paidMinor >= b.priceMinor) await publishBanner(tx, b, paidMinor, payment.byAdmin, now);
  else await tx.update(adBanners).set({ paidMinor, updatedAt: now }).where(eq(adBanners.id, b.id));
}

/** Lo que guarda `checkoutUrl` en un cobro por transferencia: no hay link de Mercado Pago. */
const TRANSFER = "transfer";
const paidAlready = () => conflict("Esta publicidad no tiene un pago pendiente", { reason: "NOT_AWAITING_PAYMENT" });

/**
 * El admin recibió la transferencia de un banner aprobado (ADR 0132): se publica como si hubiera pagado
 * con Mercado Pago. La plata ya entró, así que sale aunque el cupo se haya llenado mientras tanto.
 */
export async function confirmBannerTransfer(db: Db, bannerId: string, actor: Actor, now = new Date()): Promise<BannerDto> {
  return db.transaction(async (tx) => {
    // Bloqueado: confirmarlo dos veces no lo cobra dos veces.
    const [b] = await tx.select().from(adBanners).where(eq(adBanners.id, bannerId)).for("update");
    if (!b) throw notFound("Banner");
    if (b.status !== AdBannerStatus.AWAITING_PAYMENT) throw paidAlready();
    await transferFor(tx, { bannerId, amountMinor: dueOf(b) }, actor, now);
    return bannerDto(tx, (await tx.select().from(adBanners).where(eq(adBanners.id, bannerId)))[0]!);
  });
}

/** Lo mismo para un destacado. */
export async function confirmFeaturedTransfer(db: Db, featuredId: string, actor: Actor, now = new Date()): Promise<FeaturedDto> {
  return db.transaction(async (tx) => {
    const [f] = await tx.select().from(featuredPlacements).where(eq(featuredPlacements.id, featuredId)).for("update");
    if (!f) throw notFound("Destacado");
    if (f.status !== "AWAITING_PAYMENT") throw paidAlready();
    await transferFor(tx, { featuredId, amountMinor: f.priceMinor }, actor, now);
    return featuredDto(tx, (await tx.select().from(featuredPlacements).where(eq(featuredPlacements.id, featuredId)))[0]!);
  });
}

async function transferFor(tx: DbOrTx, s: { bannerId?: string; featuredId?: string; amountMinor: number }, actor: Actor, now: Date): Promise<void> {
  const [checkout] = await tx
    .insert(adCheckouts)
    .values({ ...s, status: "APPROVED", checkoutUrl: TRANSFER, createdBy: actor.userId, createdAt: now, paidAt: now })
    .returning();
  await settleAd(tx, checkout!, actor, { paymentId: TRANSFER, byAdmin: true }, now);
}

const REVERSED = ["refunded", "charged_back"];

/**
 * Mercado Pago devolvió el pago (un reembolso o un desconocimiento de la tarjeta). Lo que había ido a
 * favor en la liquidación vuelve a deberse, y si lo que queda pago no alcanza, la publicidad deja de
 * mostrarse: el banner vuelve a esperar el pago y el destacado se da de baja. Idempotente.
 */
async function reverseAdPayment(db: Db, checkoutId: string, paymentId: string, now: Date): Promise<string | null> {
  return db.transaction(async (tx) => {
    const [checkout] = await tx.select().from(adCheckouts).where(eq(adCheckouts.id, checkoutId)).for("update");
    // Otro pago del mismo link (el que hubo que devolver a mano) no toca esta publicidad.
    if (!checkout || checkout.refundedAt || checkout.providerPaymentId !== paymentId) return null;
    await tx.update(adCheckouts).set({ refundedAt: now }).where(eq(adCheckouts.id, checkout.id));
    const used = checkout.amountMinor - checkout.creditedMinor;
    const { merchantId, what, down, owedMinor } = checkout.featuredId
      ? await reverseFeatured(tx, checkout.featuredId, used, now)
      : await reverseBanner(tx, checkout.bannerId!, used, checkout.createdBy, now);
    await adjustForAd(tx, merchantId, checkout.creditedMinor + owedMinor, `Mercado Pago devolvió un pago de ${what}`, checkout.createdBy);

    const amount = formatARSWhole(checkout.amountMinor);
    const path = checkout.featuredId ? featuredPath({ merchantId, id: checkout.featuredId }) : bannerPath({ merchantId, id: checkout.bannerId! });
    if (down) {
      await enqueueAdNotification(tx, {
        kind: "AD_UPDATE",
        merchantId,
        payload: { title: "Tu publicidad dejó de mostrarse", body: `Mercado Pago devolvió el pago de ${amount} de ${what}.`, url: path, tag: `ad-refund-${checkout.id}` },
      });
    }
    await enqueueAdminAlert(tx, {
      kind: "PAYMENT_REVERSED",
      merchantId,
      payload: {
        title: "Mercado Pago devolvió un pago de publicidad",
        body: `${amount} de ${what}. ${down ? "Ya no se muestra." : "No cambió lo que se muestra."}`,
        url: "/ads",
        tag: `admin-ad-refund-${checkout.id}`,
      },
    });
    await recordAudit(tx, { userId: checkout.createdBy, requestId: "mp-ads" }, {
      action: "ad_payment.reversed",
      entityType: checkout.featuredId ? "featured_placement" : "ad_banner",
      entityId: (checkout.featuredId ?? checkout.bannerId)!,
      after: { paymentId, amountMinor: checkout.amountMinor, creditedMinor: checkout.creditedMinor, owedMinor, down },
    });
    return null;
  });
}

type Reversed = { merchantId: string; what: string; down: boolean; owedMinor: number };

async function reverseFeatured(tx: DbOrTx, id: string, usedMinor: number, now: Date): Promise<Reversed> {
  const [f] = await tx.select().from(featuredPlacements).where(eq(featuredPlacements.id, id)).for("update");
  const down = usedMinor > 0 && !f!.cancelledAt && f!.endsAt > now;
  if (down) await tx.update(featuredPlacements).set({ cancelledAt: now }).where(eq(featuredPlacements.id, id));
  return { merchantId: f!.merchantId, what: "tu destacado", down, owedMinor: 0 };
}

async function reverseBanner(tx: DbOrTx, id: string, usedMinor: number, actorUserId: string, now: Date): Promise<Reversed> {
  const [b] = await tx.select().from(adBanners).where(eq(adBanners.id, id)).for("update");
  const fromBanner = Math.min(usedMinor, b!.paidMinor);
  const paidMinor = b!.paidMinor - fromBanner;
  const down = b!.status === AdBannerStatus.APPROVED && b!.endsAt > now && paidMinor < b!.priceMinor;
  await tx
    .update(adBanners)
    .set({ paidMinor, ...(down && { status: AdBannerStatus.AWAITING_PAYMENT, pausedAt: null }), updatedAt: now })
    .where(eq(adBanners.id, id));
  await tx.insert(adBannerEvents).values({ bannerId: id, action: "REFUNDED", actorUserId });
  // Lo que ya no estaba en el banner había ido a favor al reenviarlo más barato: vuelve a deberse.
  return { merchantId: b!.merchantId, what: `el banner «${b!.title}»`, down, owedMinor: usedMinor - fromBanner };
}

/** El banner para la pantalla del comercio. Con `sync`, antes confirma con Mercado Pago lo que no se acreditó. */
export async function getBannerStatus(
  db: Db,
  ctx: PaymentsContext | null,
  merchantId: string,
  bannerId: string,
  userId: string,
  opts: { sync: boolean; now?: Date },
): Promise<BannerDto> {
  const banner = await getMerchantBanner(db, merchantId, bannerId, userId);
  if (!opts.sync || banner.status !== AdBannerStatus.AWAITING_PAYMENT) return banner;
  await syncPending(db, ctx, "bannerId", bannerId, opts.now ?? new Date());
  return getMerchantBanner(db, merchantId, bannerId, userId);
}

/** Lo mismo para un destacado (ADR 0106). */
export async function getFeaturedStatus(
  db: Db,
  ctx: PaymentsContext | null,
  merchantId: string,
  featuredId: string,
  userId: string,
  opts: { sync: boolean; now?: Date },
): Promise<FeaturedDto> {
  const featured = await getMerchantFeatured(db, merchantId, featuredId, userId);
  if (!opts.sync || featured.phase !== "AWAITING_PAYMENT") return featured;
  await syncPending(db, ctx, "featuredId", featuredId, opts.now ?? new Date());
  return getMerchantFeatured(db, merchantId, featuredId, userId);
}

async function syncPending(db: Db, ctx: PaymentsContext | null, column: "bannerId" | "featuredId", id: string, now: Date): Promise<void> {
  const token = ctx?.platformAccessToken;
  if (!ctx || !token) return;
  const pending = await db
    .select({ id: adCheckouts.id })
    .from(adCheckouts)
    .where(and(eq(adCheckouts[column], id), eq(adCheckouts.status, "PENDING"), gt(adCheckouts.createdAt, new Date(now.getTime() - SYNC_MS))));
  for (const checkout of pending) {
    try {
      const approved = (await ctx.gateway.searchPayments(token, `${REFERENCE_PREFIX}${checkout.id}`)).find((p) => p.status === "approved");
      if (approved) await applyAdPayment(db, approved, now);
    } catch {
      // Sin respuesta de Mercado Pago: lo confirma el webhook o la próxima consulta.
    }
  }
}

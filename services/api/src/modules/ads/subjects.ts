import { type AdCopy, adCopy, AdTarget, discountLabel, PromotionKind } from "@pedilo/domain";
import { and, asc, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { badRequest } from "../../lib/errors";
import { mediaUrl } from "../../lib/media";
import { categories } from "../catalog/schema";
import { products } from "../menu/schema";
import { listCityOrderableProducts } from "../menu/service";
import { merchants } from "../merchants/schema";
import { getMerchantAccess } from "../merchants/service";
import { promotions } from "../promotions/schema";
import { productsOf, publicOffersByMerchant } from "../promotions/service";
import type { AdBannerRow } from "./schema";

/**
 * Qué promociona un banner (ADR 0106): el comercio, un producto o una oferta. De ahí salen el
 * nombre, la foto que se propone y a dónde lleva el toque.
 */

export interface AdSubjectDto {
  target: AdTarget;
  /** Null si es el comercio. */
  id: string | null;
  title: string;
  /** «20% menos» en una oferta. */
  detail: string | null;
  /** Precio de un producto. */
  priceMinor: number | null;
  imageUrl: string | null;
  /** Cuándo termina la oferta: la publicidad no puede durar más. */
  endsAt: string | null;
  /** Lo que va a decir el banner (ADR 0140). */
  copy: AdCopy;
}

/** La foto de una oferta es la propia (ADR 0103) o, si no tiene, la de uno de sus productos. */
async function offerImages(db: DbOrTx, rows: Array<{ id: string; imagePath: string | null; imageStatus: string | null }>): Promise<Map<string, string>> {
  const images = new Map(rows.flatMap((r) => (r.imagePath && r.imageStatus !== "REJECTED" ? [[r.id, r.imagePath] as const] : [])));
  const byOffer = await productsOf(db, rows.filter((r) => !images.has(r.id)).map((r) => r.id));
  const ids = [...new Set([...byOffer.values()].flat())];
  if (ids.length === 0) return images;
  const photos = await db
    .select({ id: products.id, imagePath: products.imagePath })
    .from(products)
    .where(inArray(products.id, ids))
    .orderBy(asc(products.sortOrder), asc(products.id));
  for (const [offerId, productIds] of byOffer) {
    const photo = photos.find((p) => p.imagePath && productIds.includes(p.id));
    if (photo) images.set(offerId, photo.imagePath!);
  }
  return images;
}

const sellable = (merchantId: string) => and(eq(products.merchantId, merchantId), eq(products.active, true), eq(products.available, true));
const promotable = (merchantId: string, now: Date) =>
  and(
    eq(promotions.merchantId, merchantId),
    eq(promotions.kind, PromotionKind.OFFER),
    eq(promotions.active, true),
    or(isNull(promotions.endsAt), gt(promotions.endsAt, now)),
  );

/** Todo lo que el comercio puede promocionar ahora: primero él, después sus ofertas y sus productos. */
export async function listAdSubjects(db: Db, merchantId: string, userId: string, now = new Date()): Promise<AdSubjectDto[]> {
  await getMerchantAccess(db, merchantId, userId);
  const [[merchant], offers, items] = await Promise.all([
    db
      .select({ name: merchants.displayName, slug: merchants.slug, cover: merchants.coverPath, category: categories.name })
      .from(merchants)
      .innerJoin(categories, eq(categories.id, merchants.categoryId))
      .where(eq(merchants.id, merchantId)),
    db.select().from(promotions).where(promotable(merchantId, now)).orderBy(desc(promotions.createdAt)),
    db
      .select({ id: products.id, name: products.name, priceMinor: products.priceMinor, imagePath: products.imagePath })
      .from(products)
      .where(sellable(merchantId))
      // Primero los que tienen foto: ya traen la imagen del banner.
      .orderBy(sql`${products.imagePath} IS NULL`, asc(products.sortOrder), asc(products.name)),
  ]);
  const shop = { id: merchantId, slug: merchant!.slug, displayName: merchant!.name, openNow: true };
  const [images, byOffer, live, orderable] = await Promise.all([
    offerImages(db, offers),
    productsOf(db, offers.map((o) => o.id)),
    publicOffersByMerchant(db, [merchantId], now),
    listCityOrderableProducts(db, [shop], items.map((p) => p.id), true),
  ]);
  const byId = new Map(orderable.map((p) => [p.productId, p]));
  const merchantName = merchant!.name;
  const offerCopy = (o: (typeof offers)[number]) => {
    const productIds = o.allProducts ? null : (byOffer.get(o.id) ?? []);
    const inOffer = (productIds ?? []).flatMap((id) => byId.get(id) ?? []);
    const rule = { discountType: o.discountType, value: o.value, payQuantity: o.payQuantity, productIds, minSubtotalMinor: o.minSubtotalMinor, maxDiscountMinor: o.maxDiscountMinor };
    return adCopy({
      target: AdTarget.OFFER,
      merchantName,
      offer: { ...rule, label: discountLabel(o), productNames: productIds && inOffer.map((p) => p.name) },
      product: inOffer.length === 1 ? inOffer[0]! : null,
    });
  };
  const none = { detail: null, priceMinor: null, endsAt: null };
  return [
    { ...none, target: AdTarget.MERCHANT, id: null, title: merchantName, imageUrl: mediaUrl(merchant!.cover), copy: adCopy({ target: AdTarget.MERCHANT, merchantName, category: merchant!.category }) },
    ...offers.map((o) => ({
      ...none,
      target: AdTarget.OFFER,
      id: o.id,
      title: o.title,
      detail: discountLabel(o),
      imageUrl: mediaUrl(images.get(o.id)),
      endsAt: o.endsAt?.toISOString() ?? null,
      copy: offerCopy(o),
    })),
    ...items.map((p) => ({ ...none, target: AdTarget.PRODUCT, id: p.id, title: p.name, priceMinor: p.priceMinor, imageUrl: mediaUrl(p.imagePath), copy: adCopy({ target: AdTarget.PRODUCT, merchantName, product: byId.get(p.id) ?? { productId: p.id, name: p.name, fromPriceMinor: p.priceMinor, priceFrom: false }, offers: live.get(merchantId) ?? [] }) })),
  ];
}

/** Lo elegido, si es del comercio y se puede pedir. */
export async function resolveSubject(db: DbOrTx, merchantId: string, target: AdTarget, id: string | null, now = new Date()): Promise<{ title: string; endsAt: Date | null }> {
  if (target === AdTarget.MERCHANT) {
    const [m] = await db.select({ title: merchants.displayName }).from(merchants).where(eq(merchants.id, merchantId));
    return { title: m!.title, endsAt: null };
  }
  if (target === AdTarget.PRODUCT) {
    const [p] = id ? await db.select({ title: products.name }).from(products).where(and(eq(products.id, id), sellable(merchantId))) : [];
    if (!p) throw badRequest("Elegí un producto disponible de tu catálogo", { field: "targetId" });
    return { title: p.title, endsAt: null };
  }
  const [o] = id ? await db.select({ title: promotions.title, endsAt: promotions.endsAt }).from(promotions).where(and(eq(promotions.id, id), promotable(merchantId, now))) : [];
  if (!o) throw badRequest("Elegí una oferta activa", { field: "targetId" });
  return o;
}

/** La misma foto que se le mostró al elegir. */
export async function subjectImagePath(db: DbOrTx, merchantId: string, target: AdTarget, id: string | null): Promise<string | null> {
  if (target === AdTarget.MERCHANT) {
    const [m] = await db.select({ path: merchants.coverPath }).from(merchants).where(eq(merchants.id, merchantId));
    return m?.path ?? null;
  }
  if (!id) return null;
  if (target === AdTarget.PRODUCT) {
    const [p] = await db.select({ path: products.imagePath }).from(products).where(and(eq(products.id, id), eq(products.merchantId, merchantId)));
    return p?.path ?? null;
  }
  const rows = await db.select().from(promotions).where(and(eq(promotions.id, id), eq(promotions.merchantId, merchantId)));
  return (await offerImages(db, rows)).get(id) ?? null;
}

/**
 * El producto que abre cada banner, si se puede pedir ahora: el elegido o, en una oferta de un solo
 * producto, ese. Sin producto, el toque abre el comercio.
 */
export async function bannerProducts(db: DbOrTx, rows: AdBannerRow[]): Promise<Map<string, string>> {
  const byOffer = await productsOf(db, rows.flatMap((b) => (b.promotionId ? [b.promotionId] : [])));
  const opens = new Map(
    rows.flatMap((b) => {
      const ofOffer = b.promotionId ? byOffer.get(b.promotionId) : undefined;
      const id = b.productId ?? (ofOffer?.length === 1 ? ofOffer[0]! : null);
      return id ? [[b.id, id] as const] : [];
    }),
  );
  if (opens.size === 0) return opens;
  const ok = await db
    .select({ id: products.id })
    .from(products)
    .where(and(inArray(products.id, [...new Set(opens.values())]), eq(products.active, true), eq(products.available, true)));
  const orderable = new Set(ok.map((p) => p.id));
  return new Map([...opens].filter(([, id]) => orderable.has(id)));
}

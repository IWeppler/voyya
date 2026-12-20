/**
 * Anuncios y destacados de la demo (ADR 0106). Se cargan ya publicados y sin cobro: no pasan por la
 * revisión ni por el pago, para no avisarle a nadie ni ensuciar la liquidación. Necesitan las fotos,
 * así que van después de `seedDemoImages`.
 *
 * Idempotente: se saltea el comercio que ya tiene uno vigente, y respeta el cupo de la ciudad.
 */
import { AdTarget } from "@pedilo/domain";
import { and, count, eq, gt, isNull } from "drizzle-orm";

import { mediaBytes, media, mediaPath, processBanner } from "../lib/media";
import { slugify } from "../lib/slug";
import { getAdSettings } from "../modules/ads/service";
import { devUserId } from "../scripts/dev-users";
import type { Db } from "./client";
import { DEMO_BANNERS, DEMO_FEATURED } from "./demo-extra";
import { adBanners, cities, featuredPlacements, merchants, products } from "./schema";

const DAYS = 30;

export async function seedDemoAds(db: Db): Promise<{ banners: number; featured: number; skipped: string[] }> {
  const out = { banners: 0, featured: 0, skipped: [] as string[] };
  const now = new Date();
  const endsAt = new Date(now.getTime() + DAYS * 86_400_000);
  const settings = await getAdSettings(db);
  const [city] = await db.select({ id: cities.id }).from(cities).where(eq(cities.slug, "tostado"));
  if (!city) throw new Error("No existe la ciudad tostado");
  const merchantOf = async (name: string) => (await db.select().from(merchants).where(eq(merchants.slug, slugify(name))))[0];

  const liveBanners = and(eq(adBanners.cityId, city.id), eq(adBanners.status, "APPROVED"), gt(adBanners.endsAt, now));
  for (const b of DEMO_BANNERS) {
    const m = await merchantOf(b.merchant);
    if (!m) continue;
    const live = await db.select({ merchantId: adBanners.merchantId }).from(adBanners).where(liveBanners);
    if (live.some((x) => x.merchantId === m.id)) continue;
    if (live.length >= settings.maxBannersPerCity) {
      out.skipped.push(`${b.merchant} / anuncio: no queda lugar en la ciudad`);
      continue;
    }
    const [product] = b.product ? await db.select().from(products).where(and(eq(products.merchantId, m.id), eq(products.name, b.product))) : [];
    const source = product ? product.imagePath : m.coverPath;
    if (!source) {
      out.skipped.push(`${b.merchant} / anuncio: falta la foto`);
      continue;
    }
    // La foto puede ser más chica que un banner: se avisa y se sigue con el resto.
    const bytes = await mediaBytes(source);
    const image = bytes && (await processBanner(bytes, { x: 50, y: 50 }).catch(() => null));
    if (!image) {
      out.skipped.push(`${b.merchant} / anuncio: la foto no sirve para un banner`);
      continue;
    }
    const path = mediaPath(m.id, "banner");
    await media.put(path, image, "image/webp");
    await db.insert(adBanners).values({
      merchantId: m.id,
      cityId: city.id,
      target: product ? AdTarget.PRODUCT : AdTarget.MERCHANT,
      productId: product?.id ?? null,
      title: product?.name ?? m.displayName,
      imagePath: path,
      status: "APPROVED",
      startsAt: now,
      endsAt,
      approvedAt: now,
    });
    out.banners++;
  }

  for (const name of DEMO_FEATURED) {
    const m = await merchantOf(name);
    if (!m) continue;
    const vigente = and(eq(featuredPlacements.cityId, city.id), eq(featuredPlacements.status, "ACTIVE"), isNull(featuredPlacements.cancelledAt), gt(featuredPlacements.endsAt, now));
    const [own] = await db.select({ id: featuredPlacements.id }).from(featuredPlacements).where(and(vigente, eq(featuredPlacements.merchantId, m.id)));
    if (own) continue;
    const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(featuredPlacements).where(vigente);
    if (n >= settings.maxFeaturedPerCity) {
      out.skipped.push(`${name} / destacado: no queda lugar en la ciudad`);
      continue;
    }
    await db.insert(featuredPlacements).values({ merchantId: m.id, cityId: city.id, startsAt: now, endsAt, priceMinor: 0, status: "ACTIVE", createdBy: devUserId("ignacio") });
    out.featured++;
  }
  return out;
}

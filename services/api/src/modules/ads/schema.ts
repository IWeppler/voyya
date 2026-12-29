import type { AdPlacement, AdTarget } from "@pedilo/domain";
import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { timestamps } from "../../lib/timestamps";
// Solo para FKs (excepción documentada en ARCHITECTURE §4).
import { cities } from "../geography/schema";
import { products } from "../menu/schema";
import { merchants } from "../merchants/schema";
import { promotions } from "../promotions/schema";

export const AdBannerStatus = {
  DRAFT: "DRAFT",
  IN_REVIEW: "IN_REVIEW",
  /** La imagen está bien: falta que el comercio pague (ADR 0105). */
  AWAITING_PAYMENT: "AWAITING_PAYMENT",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;
export type AdBannerStatus = (typeof AdBannerStatus)[keyof typeof AdBannerStatus];

export type FeaturedStatus = "AWAITING_PAYMENT" | "ACTIVE";

/**
 * Banners de los comercios (ADR 0048): se muestran en la home de la app de una ciudad, con la
 * etiqueta «Publicidad». Pasan por moderación; «programado», «activo» y «finalizado» salen de las
 * fechas. Aprobado, el contenido no se cambia (solo pausar). Se paga con Mercado Pago antes de salir
 * (ADR 0105); sin la cuenta de Voyya configurada, se suma a la liquidación.
 */
export const adBanners = pgTable(
  "ad_banners",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    cityId: uuid("city_id")
      .notNull()
      .references(() => cities.id, { onDelete: "restrict" }),
    /** Qué promociona (ADR 0106): define a dónde lleva el toque. */
    target: text("target").$type<AdTarget>().notNull().default("MERCHANT"),
    /** El producto, si promociona uno. Si se borra, el toque abre el comercio. */
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    /** La oferta, si promociona una. */
    promotionId: uuid("promotion_id").references(() => promotions.id, { onDelete: "set null" }),
    /** Texto alternativo y nombre en el panel: lo que promociona. */
    title: text("title").notNull(),
    imagePath: text("image_path"),
    status: text("status").$type<AdBannerStatus>().notNull().default("DRAFT"),
    /** Motivo concreto del último rechazo («La imagen tiene texto ilegible…»). */
    rejectionReason: text("rejection_reason"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    /** Precio del paquete al enviarlo (ADR 0106); se cobra antes de publicarse. */
    priceMinor: integer("price_minor").notNull().default(0),
    /** Lo que ya se cobró por este banner. Si se corrige y se reenvía, solo se cobra la diferencia. */
    paidMinor: integer("paid_minor").notNull().default(0),
    /** Pausado por el comercio: deja de verse, no se devuelve el cobro. */
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("ad_banners_city_idx").on(t.cityId, t.status, t.endsAt),
    index("ad_banners_merchant_idx").on(t.merchantId, t.createdAt),
    check("ad_banners_status_check", sql`${t.status} IN ('DRAFT', 'IN_REVIEW', 'AWAITING_PAYMENT', 'APPROVED', 'REJECTED')`),
    check("ad_banners_target_check", sql`${t.target} IN ('MERCHANT', 'PRODUCT', 'OFFER')`),
    check("ad_banners_dates_check", sql`${t.endsAt} > ${t.startsAt}`),
    check("ad_banners_price_check", sql`${t.priceMinor} >= 0 AND ${t.paidMinor} >= 0`),
    check("ad_banners_rejected_check", sql`${t.status} <> 'REJECTED' OR ${t.rejectionReason} IS NOT NULL`),
  ],
);

/** Historial de moderación: envíos, aprobaciones, rechazos con motivo, pausas. */
export const adBannerEvents = pgTable(
  "ad_banner_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bannerId: uuid("banner_id")
      .notNull()
      .references(() => adBanners.id, { onDelete: "cascade" }),
    action: text("action").$type<"CREATED" | "EDITED" | "SUBMITTED" | "APPROVED" | "REJECTED" | "PAID" | "REFUNDED" | "PAUSED" | "RESUMED">().notNull(),
    reason: text("reason"),
    actorUserId: uuid("actor_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ad_banner_events_banner_idx").on(t.bannerId, t.createdAt)],
);

/** Cobro de un banner con Mercado Pago, en la cuenta de Voyya (ADR 0105). */
export const adCheckouts = pgTable(
  "ad_checkouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Se paga un banner o un destacado (ADR 0106): uno de los dos. */
    bannerId: uuid("banner_id").references(() => adBanners.id, { onDelete: "restrict" }),
    featuredId: uuid("featured_id").references(() => featuredPlacements.id, { onDelete: "restrict" }),
    amountMinor: integer("amount_minor").notNull(),
    status: text("status").$type<"PENDING" | "APPROVED">().notNull().default("PENDING"),
    checkoutUrl: text("checkout_url").notNull(),
    providerPaymentId: text("provider_payment_id"),
    createdBy: uuid("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    /** La parte del pago que sobró y fue a favor en la liquidación. */
    creditedMinor: integer("credited_minor").notNull().default(0),
    /** Mercado Pago devolvió la plata (ADR 0128): deja de contar como ingreso. */
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
  },
  (t) => [
    index("ad_checkouts_banner_idx").on(t.bannerId, t.createdAt),
    index("ad_checkouts_paid_idx").on(t.paidAt).where(sql`${t.paidAt} IS NOT NULL`),
    uniqueIndex("ad_checkouts_payment_unique").on(t.providerPaymentId),
    index("ad_checkouts_featured_idx").on(t.featuredId, t.createdAt),
    check("ad_checkouts_subject_check", sql`(${t.bannerId} IS NULL) <> (${t.featuredId} IS NULL)`),
    check("ad_checkouts_amount_check", sql`${t.amountMinor} > 0`),
    check("ad_checkouts_status_check", sql`${t.status} IN ('PENDING', 'APPROVED') AND (${t.status} = 'APPROVED') = (${t.paidAt} IS NOT NULL)`),
  ],
).enableRLS();

/** Impresiones y clics por día (contadores; un registro por banner y día). */
export const adBannerStats = pgTable(
  "ad_banner_stats",
  {
    bannerId: uuid("banner_id")
      .notNull()
      .references(() => adBanners.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    impressions: integer("impressions").notNull().default(0),
    clicks: integer("clicks").notNull().default(0),
    /** La parte que vino de la web pública (ADR 0108): ya está contada en el total. */
    webImpressions: integer("web_impressions").notNull().default(0),
    webClicks: integer("web_clicks").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.bannerId, t.day] })],
);

/**
 * Configuración de la publicidad (ADR 0048), editable desde el admin: una sola fila (id = 1).
 * La tarifa vigente se copia en cada banner al enviarlo a revisión; cambiarla no toca los ya cotizados.
 */
export const adSettings = pgTable(
  "ad_settings",
  {
    id: smallint("id").primaryKey().default(1),
    /** Cuántos banners aprobados puede haber a la vez en una ciudad. */
    maxBannersPerCity: integer("max_banners_per_city").notNull(),
    /** Cuántos comercios destacados puede haber a la vez en una ciudad: los primeros lugares de la lista. */
    maxFeaturedPerCity: integer("max_featured_per_city").notNull().default(2),
    updatedBy: uuid("updated_by"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("ad_settings_single_row_check", sql`${t.id} = 1`),
    check("ad_settings_values_check", sql`${t.maxBannersPerCity} BETWEEN 1 AND 50`),
    check("ad_settings_featured_check", sql`${t.maxFeaturedPerCity} BETWEEN 1 AND 5`),
  ],
);

/**
 * «Destacado» (ADR 0073): un comercio va en los primeros lugares de la lista de su ciudad, con la
 * etiqueta «Publicidad», entre dos fechas. Lo carga el admin; se cobra al crearlo, en la
 * liquidación (como los banners). Cancelarlo lo saca de la lista y no devuelve el cobro.
 * Un comercio cerrado no se muestra destacado.
 */
export const featuredPlacements = pgTable(
  "featured_placements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    cityId: uuid("city_id")
      .notNull()
      .references(() => cities.id, { onDelete: "restrict" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    /** Precio del paquete al crearlo (ADR 0106). */
    priceMinor: integer("price_minor").notNull(),
    /** El que compra el comercio espera el pago: hasta entonces no se ve ni ocupa lugar (ADR 0106). */
    status: text("status").$type<FeaturedStatus>().notNull().default("ACTIVE"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdBy: uuid("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("featured_placements_city_idx").on(t.cityId, t.endsAt),
    check("featured_placements_dates_check", sql`${t.endsAt} > ${t.startsAt}`),
    index("featured_placements_merchant_idx").on(t.merchantId, t.createdAt),
    check("featured_placements_status_check", sql`${t.status} IN ('AWAITING_PAYMENT', 'ACTIVE')`),
    check("featured_placements_price_check", sql`${t.priceMinor} >= 0`),
  ],
);

/**
 * Lo que rindió cada destacado: impresiones y clics por día y por lugar donde se vio (el inicio o la
 * lista con «Publicidad»). Contadores, como los de los banners.
 */
export const featuredPlacementStats = pgTable(
  "featured_placement_stats",
  {
    placementId: uuid("placement_id")
      .notNull()
      .references(() => featuredPlacements.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    surface: text("surface").$type<"HOME" | "LIST">().notNull(),
    impressions: integer("impressions").notNull().default(0),
    clicks: integer("clicks").notNull().default(0),
    /** La parte que vino de la web pública (ADR 0108): ya está contada en el total. */
    webImpressions: integer("web_impressions").notNull().default(0),
    webClicks: integer("web_clicks").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.placementId, t.day, t.surface] }),
    check("featured_placement_stats_surface_check", sql`${t.surface} IN ('HOME', 'LIST')`),
  ],
).enableRLS();

export type AdBannerRow = typeof adBanners.$inferSelect;
export type FeaturedPlacementRow = typeof featuredPlacements.$inferSelect;

/**
 * Paquetes de publicidad (ADR 0106): cada lugar se vende por duración, con el precio que pone el
 * admin. Un lugar sin paquetes no se ofrece.
 */
export const adPackages = pgTable(
  "ad_packages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placement: text("placement").$type<AdPlacement>().notNull(),
    hours: integer("hours").notNull(),
    priceMinor: integer("price_minor").notNull(),
    /** El que viene elegido y marcado como recomendado. Uno por lugar como mucho. */
    recommended: boolean("recommended").notNull().default(false),
  },
  (t) => [
    uniqueIndex("ad_packages_duration_unique").on(t.placement, t.hours),
    uniqueIndex("ad_packages_recommended_unique").on(t.placement).where(sql`${t.recommended}`),
    check("ad_packages_placement_check", sql`${t.placement} IN ('BANNER', 'FEATURED')`),
    check("ad_packages_hours_check", sql`${t.hours} BETWEEN 1 AND 2160`),
    check("ad_packages_price_check", sql`${t.priceMinor} >= 0`),
  ],
).enableRLS();

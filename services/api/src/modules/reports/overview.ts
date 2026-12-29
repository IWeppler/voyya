import { OrderStatus } from "@pedilo/domain";
import { and, count, eq, gte, inArray, isNull, lt, min, notExists, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

import type { DbOrTx } from "../../db/client";
import { imageReviews } from "../ad-review/schema";
import { adBanners, adCheckouts } from "../ads/schema";
import { commissionEntries, subscriptionPayments } from "../billing/schema";
import { claims } from "../claims/schema";
import { courierProfiles } from "../deliveries/schema";
import { merchants } from "../merchants/schema";
import { orderEvents, orders } from "../orders/schema";
import { countHeldPlatformCredits } from "../promotions/credit-review";
import { promotions } from "../promotions/schema";
import { adminLiveBoard } from "./live";
import { addDays, localToday } from "./sales";

/**
 * El inicio del admin (ADR 0105): qué espera una decisión suya y cómo viene el día.
 */

export interface AdminPending {
  /** Pedidos que nadie del comercio vio: hay que llamar. */
  unseenOrders: number;
  blockedRefunds: number;
  webhookErrors: number;
  /** Reclamos que esperan la decisión de Voyya. */
  claims: number;
  /** Banners e imágenes de ofertas que la IA no resolvió. */
  ads: number;
  /** Créditos por promos de Voyya en revisión (ADR 0129). */
  platformCredits: number;
  merchants: number;
  couriers: number;
  total: number;
}

/** Si la IA no la resolvió en este rato (el worker está apagado), también le toca al admin. */
const AUTO_REVIEW_MS = 5 * 60 * 1000;

export async function adminPending(db: DbOrTx, now = new Date()): Promise<AdminPending> {
  const notWithAi = (subjectId: PgColumn) =>
    notExists(
      db
        .select({ one: sql`1` })
        .from(imageReviews)
        .where(and(eq(imageReviews.subjectId, subjectId), eq(imageReviews.status, "PENDING"), gte(imageReviews.createdAt, new Date(now.getTime() - AUTO_REVIEW_MS)))),
    );
  const one = async (query: Promise<{ n: number }[]>) => (await query)[0]!.n;
  const [live, escalated, banners, promoImages, newMerchants, newCouriers, platformCredits] = await Promise.all([
    adminLiveBoard(db, now),
    one(db.select({ n: count() }).from(claims).where(eq(claims.status, "ESCALATED"))),
    one(db.select({ n: count() }).from(adBanners).where(and(eq(adBanners.status, "IN_REVIEW"), notWithAi(adBanners.id)))),
    one(db.select({ n: count() }).from(promotions).where(and(eq(promotions.imageStatus, "IN_REVIEW"), notWithAi(promotions.id)))),
    one(db.select({ n: count() }).from(merchants).where(eq(merchants.status, "PENDING_REVIEW"))),
    one(db.select({ n: count() }).from(courierProfiles).where(eq(courierProfiles.status, "PENDING_REVIEW"))),
    countHeldPlatformCredits(db),
  ]);
  const pending = {
    unseenOrders: live.alertCount,
    blockedRefunds: live.blockedRefunds.length,
    webhookErrors: live.webhookErrors.length,
    claims: escalated,
    ads: banners + promoImages,
    platformCredits,
    merchants: newMerchants,
    couriers: newCouriers,
  };
  return { ...pending, total: Object.values(pending).reduce((a, b) => a + b, 0) };
}

export interface DayTotals {
  /** Completados: entregados o retirados. */
  orders: number;
  /** Lo que vendieron los comercios (productos, sin envío ni tarifa de servicio). */
  salesMinor: number;
  /** Lo que entró para Voyya: tarifa de servicio, cuotas y publicidad. */
  incomeMinor: number;
}

export interface AdminToday {
  date: string;
  today: DayTotals;
  /** El mismo día de la semana pasada, hasta esta misma hora: si no, a la mañana siempre se ve mal. */
  lastWeek: DayTotals;
}

const COMPLETED = [OrderStatus.DELIVERED, OrderStatus.PICKED_UP];

export async function adminToday(db: DbOrTx, timeZone: string, now = new Date()): Promise<AdminToday> {
  const date = localToday(timeZone, now);
  const [today, lastWeek] = await Promise.all([
    dayTotals(db, date, now, timeZone),
    dayTotals(db, addDays(date, -7), new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), timeZone),
  ]);
  return { date, today, lastWeek };
}

async function dayTotals(db: DbOrTx, date: string, until: Date, timeZone: string): Promise<DayTotals> {
  const since = sql`(${date}::date::timestamp AT TIME ZONE ${timeZone})`;
  const within = (at: PgColumn): SQL => and(gte(at, since), lt(at, until))!;
  const total = (column: PgColumn) => sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);

  const completed = db
    .select({ orderId: orderEvents.orderId, at: min(orderEvents.createdAt).as("completed_at") })
    .from(orderEvents)
    .where(and(inArray(orderEvents.toStatus, COMPLETED), within(orderEvents.createdAt)))
    .groupBy(orderEvents.orderId)
    .as("completed");
  const [sales, fees, banners, adFees] = await Promise.all([
    db
      .select({ orders: count(), salesMinor: total(orders.subtotalMinor), feeMinor: total(orders.serviceFeeMinor) })
      .from(completed)
      .innerJoin(orders, eq(orders.id, completed.orderId))
      .where(inArray(orders.status, COMPLETED)),
    db.select({ n: total(subscriptionPayments.amountMinor) }).from(subscriptionPayments).where(within(subscriptionPayments.createdAt)),
    db.select({ n: total(adCheckouts.amountMinor) }).from(adCheckouts).where(and(within(adCheckouts.paidAt), isNull(adCheckouts.refundedAt))),
    db.select({ n: total(commissionEntries.amountMinor) }).from(commissionEntries).where(and(eq(commissionEntries.kind, "AD_FEE"), within(commissionEntries.createdAt))),
  ]);
  const { orders: n, salesMinor, feeMinor } = sales[0]!;
  return { orders: n, salesMinor, incomeMinor: feeMinor + fees[0]!.n + banners[0]!.n + adFees[0]!.n };
}

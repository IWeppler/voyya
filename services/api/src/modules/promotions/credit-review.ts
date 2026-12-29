import { OrderStatus, PaymentMethod, PLATFORM_CREDIT, type PlatformCreditReason } from "@pedilo/domain";
import { and, count, desc, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";

import type { Db, DbOrTx, Tx } from "../../db/client";
import { badRequest, conflict } from "../../lib/errors";
import { type Actor, recordAudit } from "../audit/service";
import { creditPlatformPromotion } from "../billing/service";
import { customerProfiles, users } from "../identity/schema";
import { branches, merchantMembers, merchants } from "../merchants/schema";
import { getMerchantAccess } from "../merchants/service";
import { orders } from "../orders/schema";
import { platformPromotionRedemptions as redemptions, platformPromotions } from "./schema";
import { phoneKey } from "./service";

/**
 * Pedidos falsos con promos que paga Voyya (ADR 0129). Un comercio podría pedirse a sí mismo, marcar
 * el pedido como entregado y quedarse con el crédito. Dos barreras: quien es del comercio no recibe
 * la promo ahí, y el crédito de un pedido con señales raras espera la decisión del admin.
 */

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** La misma dirección escrita distinto: sin tildes, mayúsculas ni signos. */
export const normalizeAddress = (line: string) =>
  line
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** ¿Quien pide es del comercio? Por la cuenta, o por un teléfono del comercio, sus sucursales o su equipo. */
export async function isFromMerchant(db: DbOrTx, merchantId: string, customer: { userId: string | null; phone?: string | null | undefined }): Promise<boolean> {
  if (customer.userId) {
    const [member] = await db
      .select({ id: merchantMembers.id })
      .from(merchantMembers)
      .where(and(eq(merchantMembers.merchantId, merchantId), eq(merchantMembers.userId, customer.userId)));
    if (member) return true;
  }
  const key = phoneKey(customer.phone);
  if (!key) return false;
  const [own, ofBranches, ofMembers] = await Promise.all([
    db.select({ phone: merchants.contactPhone }).from(merchants).where(eq(merchants.id, merchantId)),
    db.select({ phone: branches.phone }).from(branches).where(eq(branches.merchantId, merchantId)),
    db
      .select({ phone: customerProfiles.phone, login: users.phone })
      .from(merchantMembers)
      .innerJoin(users, eq(users.id, merchantMembers.userId))
      .leftJoin(customerProfiles, eq(customerProfiles.userId, merchantMembers.userId))
      .where(eq(merchantMembers.merchantId, merchantId)),
  ]);
  return [...own, ...ofBranches, ...ofMembers, ...ofMembers.map((m) => ({ phone: m.login }))].some((x) => phoneKey(x.phone) === key);
}

type CompletedOrder = typeof orders.$inferSelect;

async function reasonsToHold(tx: DbOrTx, order: CompletedOrder, now: Date): Promise<PlatformCreditReason[]> {
  const reasons: PlatformCreditReason[] = [];
  if (await isFromMerchant(tx, order.merchantId, { userId: order.customerUserId, phone: order.customerPhone })) reasons.push("OWN_SHOP");

  const minutes = (now.getTime() - order.createdAt.getTime()) / MINUTE;
  if (minutes < (order.status === OrderStatus.DELIVERED ? PLATFORM_CREDIT.minDeliveryMinutes : PLATFORM_CREDIT.minPickupMinutes)) reasons.push("TOO_FAST");

  // Otra cuenta con el mismo teléfono o la misma dirección ya usó una promo de Voyya en este comercio.
  const others = await tx
    .select({ userId: orders.customerUserId, phone: orders.customerPhone, address: orders.deliveryAddressLine })
    .from(redemptions)
    .innerJoin(orders, eq(orders.id, redemptions.orderId))
    .where(
      and(
        eq(orders.merchantId, order.merchantId),
        ne(orders.id, order.id),
        eq(redemptions.status, "APPLIED"),
        gt(redemptions.createdAt, new Date(now.getTime() - PLATFORM_CREDIT.sharedDays * DAY)),
      ),
    );
  const phone = phoneKey(order.customerPhone);
  const address = order.deliveryAddressLine ? normalizeAddress(order.deliveryAddressLine) : "";
  const shared = others.some(
    (o) => o.userId !== order.customerUserId && ((phone && phoneKey(o.phone) === phone) || (address && o.address && normalizeAddress(o.address) === address)),
  );
  if (shared) reasons.push("SHARED_ACCOUNTS");

  // En efectivo o transferencia no hay un cobro que lo respalde: solo algunos por semana entran solos.
  if (order.paymentMethod !== PaymentMethod.MERCADO_PAGO) {
    const [row] = await tx
      .select({ n: count() })
      .from(redemptions)
      .innerJoin(orders, eq(orders.id, redemptions.orderId))
      .where(
        and(
          eq(orders.merchantId, order.merchantId),
          ne(orders.paymentMethod, PaymentMethod.MERCADO_PAGO),
          eq(redemptions.creditStatus, "CREDITED"),
          isNull(redemptions.creditReviewedAt),
          gt(redemptions.creditAt, new Date(now.getTime() - 7 * DAY)),
        ),
      );
    if (row!.n >= PLATFORM_CREDIT.maxOfflinePerWeek) reasons.push("WEEKLY_LIMIT");
  }
  return reasons;
}

/** El pedido se completó: acredita el descuento de Voyya, o lo deja en revisión. Una sola vez por pedido. */
export async function settlePlatformCredit(tx: Tx, order: CompletedOrder, now: Date): Promise<void> {
  if (order.platformDiscountMinor <= 0) return;
  // De a uno por comercio: completar varios juntos no saltea el límite semanal.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`platform-credit:${order.merchantId}`}))`);
  const [use] = await tx.select({ creditStatus: redemptions.creditStatus }).from(redemptions).where(eq(redemptions.orderId, order.id));
  if (use?.creditStatus) return;
  const reasons = await reasonsToHold(tx, order, now);
  const held = reasons.length > 0;
  await tx
    .update(redemptions)
    .set({ creditStatus: held ? "HELD" : "CREDITED", creditReasons: held ? reasons : null, creditAt: now })
    .where(eq(redemptions.orderId, order.id));
  if (!held) await creditPlatformPromotion(tx, order);
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export interface PlatformCreditDto {
  orderId: string;
  code: string;
  merchant: { id: string; name: string };
  customer: { name: string; phone: string };
  address: string | null;
  promotion: string;
  discountMinor: number;
  totalMinor: number;
  paymentMethod: PaymentMethod;
  /** Cuánto pasó entre que se pidió y se completó. */
  minutes: number;
  reasons: PlatformCreditReason[];
  completedAt: string;
}

/** Los que esperan decisión, juntos por comercio y los más viejos primero. */
export async function listHeldPlatformCredits(db: Db): Promise<PlatformCreditDto[]> {
  const rows = await db
    .select({ o: orders, r: redemptions, title: platformPromotions.title })
    .from(redemptions)
    .innerJoin(orders, eq(orders.id, redemptions.orderId))
    .innerJoin(platformPromotions, eq(platformPromotions.id, redemptions.promotionId))
    .where(eq(redemptions.creditStatus, "HELD"))
    .orderBy(orders.merchantId, redemptions.creditAt)
    .limit(300);
  return rows.map(({ o, r, title }) => ({
    orderId: o.id,
    code: o.code,
    merchant: { id: o.merchantId, name: o.merchantName },
    customer: { name: o.customerName, phone: o.customerPhone },
    address: o.deliveryAddressLine,
    promotion: title,
    discountMinor: r.discountMinor,
    totalMinor: o.totalMinor,
    paymentMethod: o.paymentMethod,
    minutes: Math.max(0, Math.round((r.creditAt!.getTime() - o.createdAt.getTime()) / MINUTE)),
    reasons: r.creditReasons ?? [],
    completedAt: r.creditAt!.toISOString(),
  }));
}

export async function countHeldPlatformCredits(db: DbOrTx): Promise<number> {
  const [row] = await db.select({ n: count() }).from(redemptions).where(eq(redemptions.creditStatus, "HELD"));
  return row!.n;
}

/** Aprueba (se acreditan ahora) o rechaza (no se acreditan, con un motivo que ve el comercio). Todos o ninguno. */
export async function decidePlatformCredits(
  db: Db,
  input: { orderIds: string[]; approve: boolean; note?: string | null | undefined },
  actor: Actor,
  now = new Date(),
): Promise<{ decided: number }> {
  const ids = [...new Set(input.orderIds)];
  const note = input.note?.trim() || null;
  if (!input.approve && !note) throw badRequest("Escribí el motivo: lo ve el comercio", { field: "note" });
  return db.transaction(async (tx) => {
    const held = await tx
      .select({ orderId: redemptions.orderId })
      .from(redemptions)
      .where(and(inArray(redemptions.orderId, ids), eq(redemptions.creditStatus, "HELD")))
      .for("update");
    if (held.length !== ids.length) throw conflict("Alguno ya se decidió. Actualizá la lista.", { reason: "NOT_HELD" });
    const rows = await tx.select().from(orders).where(inArray(orders.id, ids));
    const creditStatus = input.approve ? ("CREDITED" as const) : ("REJECTED" as const);
    await tx.update(redemptions).set({ creditStatus, creditNote: note, creditReviewedAt: now, creditReviewedBy: actor.userId }).where(inArray(redemptions.orderId, ids));
    for (const order of rows) {
      if (input.approve) await creditPlatformPromotion(tx, order);
      await recordAudit(tx, actor, {
        action: input.approve ? "platform_credit.approve" : "platform_credit.reject",
        entityType: "order",
        entityId: order.id,
        after: { merchantId: order.merchantId, amountMinor: order.platformDiscountMinor, note },
      });
    }
    return { decided: ids.length };
  });
}

// ---------------------------------------------------------------------------
// Comercio
// ---------------------------------------------------------------------------

export interface MerchantPlatformCreditsDto {
  /** Sin las señales: contarlas enseñaría a esquivarlas. */
  held: { orders: number; amountMinor: number };
  rejected: Array<{ orderId: string; code: string; amountMinor: number; note: string; at: string }>;
}

export async function merchantPlatformCredits(db: Db, merchantId: string, userId: string, now = new Date()): Promise<MerchantPlatformCreditsDto> {
  await getMerchantAccess(db, merchantId, userId);
  const rows = await db
    .select({ r: redemptions, code: orders.code })
    .from(redemptions)
    .innerJoin(orders, eq(orders.id, redemptions.orderId))
    .where(and(eq(orders.merchantId, merchantId), inArray(redemptions.creditStatus, ["HELD", "REJECTED"])))
    .orderBy(desc(redemptions.creditAt));
  const held = rows.filter(({ r }) => r.creditStatus === "HELD");
  const since = new Date(now.getTime() - 30 * DAY);
  return {
    held: { orders: held.length, amountMinor: held.reduce((sum, { r }) => sum + r.discountMinor, 0) },
    rejected: rows
      .filter(({ r }) => r.creditStatus === "REJECTED" && r.creditReviewedAt! > since)
      .map(({ r, code }) => ({ orderId: r.orderId, code, amountMinor: r.discountMinor, note: r.creditNote ?? "", at: r.creditReviewedAt!.toISOString() })),
  };
}

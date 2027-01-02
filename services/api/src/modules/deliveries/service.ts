import { randomInt } from "node:crypto";

import {
  MIN_RATINGS_PUBLIC,
  ACTIVE_COURIER_STATUSES,
  COURIER_IDLE_HOURS,
  MAX_ACTIVE_DELIVERIES,
  type AdultPart,
  type AgeCheckResult,
  ageRefusalReason,
  argentinePhoneKeys,
  canRevealDropoffAddress,
  COURIER_LOCATION_MAX_AGE_MS,
  courierDeliveryActions,
  courierReleaseAt,
  CourierStatus,
  CUSTOMER_TRACKING_STATUSES,
  deliveryStateMachine,
  DeliveryStatus,
  formatARS,
  isAgeRefusal,
  settlesAccount,
  type Vehicle,
} from "@pedilo/domain";
import { and, asc, desc, eq, exists, gt, inArray, isNotNull, isNull, lt, lte, max, notExists, notInArray, or, type SQL, sql } from "drizzle-orm";

import type { Db, DbOrTx, Tx } from "../../db/client";
import { AppError, badRequest, conflict, ErrorCode, forbidden, isUniqueViolation, notFound } from "../../lib/errors";
import { publishLive } from "../../lib/live-events";
import { type Actor, recordAudit } from "../audit/service";
import { cities } from "../geography/schema";
import { branches } from "../merchants/schema";
import { deliveryRatings } from "../ratings/schema";
import { getMerchantAccess, getMerchantNames } from "../merchants/service";
import { NotificationKind } from "../notifications/schema";
import {
  enqueueCourierNotifications,
  enqueueMerchantDeliveryNotification,
  releasePendingNotifications,
  removeCourierPushToken,
  saveCourierPushToken,
  skipPendingNotifications,
} from "../notifications/service";
import {
  courierLocations,
  courierMerchantEntries,
  type CourierMerchantEntryKind,
  courierProfiles,
  type CourierProfileRow,
  deliveries,
  deliveryDeclines,
  deliveryEvents,
  type DeliveryRow,
  merchantCouriers,
} from "./schema";

/**
 * Reparto (SPEC §9, ADR 0014). Desacoplado de pedidos: no importa nada del módulo `orders`.
 *
 * - Pedidos → reparto: comandos (`requestDelivery`, `cancelDeliveriesForOrder`).
 * - Reparto → pedidos: eventos (`onDeliveryStatusChange`), en la misma transacción.
 * - Aceptar una oferta es un UPDATE condicional: nunca hay dos ganadores.
 */

// ---------------------------------------------------------------------------
// Eventos hacia otros módulos
// ---------------------------------------------------------------------------

export interface DeliveryStatusEvent {
  deliveryId: string;
  orderId: string | null;
  from: DeliveryStatus;
  to: DeliveryStatus;
  reason: string | null;
  /** Qué pasó con el DNI al entregar lo +18, y quién lo contestó. */
  ageCheck: { result: AgeCheckResult; userId: string } | null;
}
export type DeliveryStatusListener = (tx: Tx, event: DeliveryStatusEvent) => Promise<void>;

const listeners = new Set<DeliveryStatusListener>();

/** El comercio y el repartidor quedaron a mano: los pedidos cuyo efectivo tenía ya están cobrados (ADR 0118). */
export type CourierSettledListener = (tx: Tx, event: { merchantId: string; courierId: string; actor: Actor }) => Promise<void>;
const settledListeners = new Set<CourierSettledListener>();
export function onCourierSettled(listener: CourierSettledListener): void {
  settledListeners.add(listener);
}

/** Suscribe un módulo a los cambios de estado (lo conecta `app.ts`). Idempotente. */
export function onDeliveryStatusChange(listener: DeliveryStatusListener): void {
  listeners.add(listener);
}

type ActorType = "MERCHANT" | "COURIER" | "SYSTEM";

async function changeStatus(
  tx: Tx,
  row: DeliveryRow,
  to: DeliveryStatus,
  actor: { type: ActorType; userId: string | null; courierId?: string | null; reason?: string | null; eventId?: string | null; ageCheck?: AgeCheckResult | null },
  set: Partial<typeof deliveries.$inferInsert> = {},
): Promise<DeliveryRow> {
  if (!deliveryStateMachine.canTransition(row.status, to)) {
    throw conflict("Ese cambio de estado del reparto no es válido ahora", { reason: "INVALID_TRANSITION", status: row.status, to });
  }
  const [updated] = await tx
    .update(deliveries)
    .set({ status: to, version: row.version + 1, statusReason: actor.reason ?? null, ...set })
    .where(and(eq(deliveries.id, row.id), eq(deliveries.version, row.version)))
    .returning();
  if (!updated) throw conflict("El reparto cambió mientras tanto. Actualizá y probá de nuevo.", { reason: "STALE" });
  await tx.insert(deliveryEvents).values({
    deliveryId: row.id,
    fromStatus: row.status,
    toStatus: to,
    actorType: actor.type,
    actorUserId: actor.userId,
    courierId: actor.courierId ?? row.courierId,
    reason: actor.reason ?? null,
    eventId: actor.eventId ?? null,
  });
  // Terminó (o soltó) su último reparto activo: deja de compartir ubicación (ADR 0022).
  if (row.courierId && !ACTIVE_COURIER_STATUSES.includes(to)) await clearLocationIfIdle(tx, row.courierId);
  if (row.status === DeliveryStatus.OFFERED && to !== DeliveryStatus.OFFERED) await offerClosed(tx, row.id);
  // Se canceló un envío que ya tomó (ADR 0054): que no vaya a buscarlo.
  if (to === DeliveryStatus.CANCELLED && row.courierId && actor.type !== "COURIER") {
    await notifyCourier(tx, row, row.courierId, {
      title: `Se canceló el envío ${row.reference}`,
      body: `${row.pickupName} lo canceló: no lo retires.${actor.reason ? ` Motivo: ${actor.reason}.` : ""}`,
      url: "/active",
      tag: deliveryTag(row.id),
    });
  }
  // Incidencia del repartidor (ADR 0067): el comercio se entera aunque no tenga el tablero abierto.
  if (actor.type === "COURIER" && (to === DeliveryStatus.COURIER_CANCELLED || to === DeliveryStatus.DELIVERY_FAILED)) {
    await notifyMerchantIncident(tx, row, to, actor.reason ?? null);
  }
  for (const listener of listeners) {
    await listener(tx, { deliveryId: row.id, orderId: row.orderId, from: row.status, to, reason: actor.reason ?? null, ageCheck: actor.ageCheck && actor.userId ? { result: actor.ageCheck, userId: actor.userId } : null });
  }
  await publishDeliveryLive(tx, row);
  return updated;
}

/** En vivo (ADR 0059): el tablero del comercio, el seguimiento del cliente y la app del repartidor. */
async function publishDeliveryLive(tx: DbOrTx, row: Pick<DeliveryRow, "merchantId" | "orderId" | "courierId">) {
  await publishLive(
    tx,
    { topic: `merchant:${row.merchantId}`, event: { type: "orders", ...(row.orderId && { orderId: row.orderId }) } },
    ...(row.orderId ? [{ topic: `order:${row.orderId}` as const, event: { type: "order" as const, orderId: row.orderId } }] : []),
    ...(row.courierId ? [{ topic: `courier:${row.courierId}` as const, event: { type: "deliveries" as const } }] : []),
  );
}

// ---------------------------------------------------------------------------
// Avisos de ofertas a los repartidores (ADR 0025)
// ---------------------------------------------------------------------------

/** Canal de Android de las novedades de sus envíos y su cuenta (ADR 0054): lo crea la app. */
async function notifyMerchantIncident(
  tx: DbOrTx,
  row: DeliveryRow,
  to: typeof DeliveryStatus.COURIER_CANCELLED | typeof DeliveryStatus.DELIVERY_FAILED,
  reason: string | null,
): Promise<void> {
  const [courier] = row.courierId
    ? await tx.select({ name: courierProfiles.displayName }).from(courierProfiles).where(eq(courierProfiles.id, row.courierId))
    : [];
  const who = courier?.name ?? "El repartidor";
  const why = reason ? ` Motivo: ${reason}.` : "";
  await enqueueMerchantDeliveryNotification(tx, {
    kind: NotificationKind.DELIVERY_INCIDENT,
    merchantId: row.merchantId,
    orderId: row.orderId,
    payload:
      to === DeliveryStatus.COURIER_CANCELLED
        ? {
            title: `${who} dejó el envío ${row.reference}`,
            body: `Todavía no lo retiró.${why} Volvé a publicarlo para que lo tome otro repartidor.`,
            url: `/m/${row.merchantId}/orders`,
            tag: `delivery-incident-${row.id}`,
          }
        : {
            title: `No se pudo entregar ${row.reference}`,
            body: `${who} no pudo entregarlo.${why}${row.cashToCollectMinor > 0 ? " No cobró el efectivo." : ""} Coordiná la devolución del pedido.`,
            url: `/m/${row.merchantId}/orders`,
            tag: `delivery-incident-${row.id}`,
          },
  });
}

export const DELIVERIES_CHANNEL_ID = "deliveries";
const deliveryTag = (deliveryId: string) => `delivery-${deliveryId}`;

/** Aviso a un repartidor sobre un envío suyo o su cuenta con un comercio (ADR 0054). */
async function notifyCourier(
  tx: DbOrTx,
  d: { merchantId: string; orderId: string | null },
  courierId: string,
  payload: { title: string; body: string; url: string; tag: string },
): Promise<void> {
  await skipPendingNotifications(tx, payload.tag, "Hay un aviso más nuevo");
  await enqueueCourierNotifications(tx, {
    kind: NotificationKind.DELIVERY_UPDATE,
    merchantId: d.merchantId,
    orderId: d.orderId,
    courierIds: [courierId],
    payload: { ...payload, channelId: DELIVERIES_CHANNEL_ID },
  });
}

/** Canal de Android de las ofertas: lo crea la app (sonido, importancia máxima). */
export const OFFER_CHANNEL_ID = "offers";
const offerTag = (deliveryId: string) => `offer-${deliveryId}`;

/**
 * Quién puede tomar la oferta, con el mismo criterio que la bandeja (`listOffers`): aprobados y
 * disponibles de la ciudad, que cobran al menos su mínimo y que no la rechazaron.
 */
async function eligibleCourierIds(tx: DbOrTx, d: DeliveryRow): Promise<string[]> {
  const rows = await tx
    .select({ id: courierProfiles.id })
    .from(courierProfiles)
    .where(
      and(
        eq(courierProfiles.cityId, d.cityId),
        eq(courierProfiles.status, CourierStatus.APPROVED),
        eq(courierProfiles.available, true),
        lte(courierProfiles.minFeeMinor, d.courierFeeMinor + d.tipMinor),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(deliveryDeclines)
            .where(and(eq(deliveryDeclines.deliveryId, d.id), eq(deliveryDeclines.courierId, courierProfiles.id))),
        ),
      ),
    );
  return rows.map((r) => r.id);
}

/**
 * La oferta se publicó (o cambió su pago): avisa a quienes pueden tomarla, aunque tengan la app
 * cerrada. Sin la dirección exacta, como en la bandeja. Vence con la oferta.
 */
async function notifyOffer(tx: Tx, d: DeliveryRow, now = new Date()): Promise<DeliveryRow> {
  await skipPendingNotifications(tx, offerTag(d.id), "La oferta cambió");
  const eligible = await eligibleCourierIds(tx, d);
  // Repartidores del comercio (ADR 0052): la ven solos durante la ventana; al resto le llega después.
  const team = new Set(await eligibleTeamIds(tx, d, eligible));
  // «Solo los míos» (ADR 0101): la prioridad dura toda la oferta y al resto no le llega.
  const priorityUntil = d.teamOnly
    ? d.offerExpiresAt
    : team.size === 0
      ? null
      : new Date(Math.min(now.getTime() + PRIORITY_WINDOW_MS, d.offerExpiresAt?.getTime() ?? Number.POSITIVE_INFINITY));
  // Sin equipo y sin prioridad anterior (lo más común) no hay nada que guardar.
  const row =
    priorityUntil === null && d.priorityUntil === null
      ? d
      : ((await tx.update(deliveries).set({ priorityUntil }).where(eq(deliveries.id, d.id)).returning()) as [DeliveryRow])[0];

  const cash = d.cashToCollectMinor > 0 ? ` · Cobrás ${formatARS(d.cashToCollectMinor)} en efectivo` : "";
  const fee = formatARS(d.courierFeeMinor + d.tipMinor);
  const payload = {
    body: `Retirás en ${d.pickupName} · Llevás a ${d.dropoffArea}${cash}`,
    url: "/",
    tag: offerTag(d.id),
    channelId: OFFER_CHANNEL_ID,
    ...(d.offerExpiresAt && { expiresAt: d.offerExpiresAt.toISOString() }),
  };
  const base = { kind: NotificationKind.DELIVERY_OFFERED, merchantId: d.merchantId, orderId: d.orderId };
  await enqueueCourierNotifications(tx, { ...base, courierIds: [...team], payload: { ...payload, title: `Para vos primero: envío por ${fee}` } });
  if (d.teamOnly) return row;
  await enqueueCourierNotifications(tx, {
    ...base,
    courierIds: eligible.filter((id) => !team.has(id)),
    payload: { ...payload, title: `Envío por ${fee}` },
    ...(priorityUntil && { sendAt: priorityUntil }),
  });
  return row;
}

/** Cuánto tiempo la oferta es solo para los repartidores del comercio (ADR 0052). */
export const PRIORITY_WINDOW_MS = 90_000;

/**
 * El repartidor puede ver o tomar la oferta: está abierta a todos o, durante la prioridad, es del
 * equipo del comercio.
 */
const offerOpenTo = (db: DbOrTx, courierId: string, now: Date) =>
  or(
    isNull(deliveries.priorityUntil),
    lte(deliveries.priorityUntil, now),
    exists(
      db
        .select({ one: sql`1` })
        .from(merchantCouriers)
        .where(and(eq(merchantCouriers.merchantId, deliveries.merchantId), eq(merchantCouriers.courierId, courierId))),
    ),
  );

/** La oferta dejó de estar abierta: los avisos que no salieron todavía ya no se mandan. */
const offerClosed = (tx: DbOrTx, deliveryId: string) => skipPendingNotifications(tx, offerTag(deliveryId), "La oferta ya no está abierta");

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface CourierDto {
  id: string;
  displayName: string;
  phone: string;
  vehicle: Vehicle;
  cityId: string;
  minFeeMinor: number;
  status: CourierStatus;
  statusReason: string | null;
  available: boolean;
  createdAt: string;
}

const toCourierDto = (c: CourierProfileRow): CourierDto => ({
  id: c.id,
  displayName: c.displayName,
  phone: c.phone,
  vehicle: c.vehicle,
  cityId: c.cityId,
  minFeeMinor: c.minFeeMinor,
  status: c.status,
  statusReason: c.statusReason,
  available: c.available,
  createdAt: c.createdAt.toISOString(),
});

/** Lo que ve un repartidor antes de aceptar: sin dirección exacta ni datos del destinatario. */
export interface OfferDto {
  id: string;
  reference: string;
  pickupName: string;
  pickupAddress: string;
  dropoffArea: string;
  packageDescription: string;
  courierFeeMinor: number;
  tipMinor: number;
  cashToCollectMinor: number;
  /** La comida ya está lista para retirar; si no, el repartidor sabe que puede esperar. */
  pickupReady: boolean;
  expiresAt: string;
  /** Sos repartidor del comercio y la ves antes que el resto (ADR 0052). */
  priority: boolean;
}

const toOfferDto = (d: DeliveryRow, now: Date): OfferDto => ({
  id: d.id,
  reference: d.reference,
  pickupName: d.pickupName,
  pickupAddress: d.pickupAddress,
  dropoffArea: d.dropoffArea,
  packageDescription: d.packageDescription,
  courierFeeMinor: d.courierFeeMinor,
  tipMinor: d.tipMinor,
  cashToCollectMinor: d.cashToCollectMinor,
  pickupReady: d.pickupReadyAt !== null,
  expiresAt: d.offerExpiresAt!.toISOString(),
  priority: d.priorityUntil !== null && d.priorityUntil > now,
});

export interface DeliveryDto {
  id: string;
  orderId: string | null;
  reference: string;
  status: DeliveryStatus;
  version: number;
  /** «Tostado, Santa Fe»: las direcciones se guardan sin ciudad. */
  city: string;
  /** `location`: la de la sucursal, si el comercio la cargó. */
  pickup: { name: string; address: string; phone: string | null; location: { lat: number; lng: number } | null };
  /** `location`: punto exacto que marcó el cliente (ADR 0023); como la dirección, solo asignado. */
  dropoff: { area: string; address: string | null; notes: string | null; location: { lat: number; lng: number } | null };
  recipient: { name: string; phone: string | null } | null;
  packageDescription: string;
  courierFeeMinor: number;
  tipMinor: number;
  cashToCollectMinor: number;
  /** Lleva algo +18: hay que ver el DNI al entregar (spec 001). */
  ageCheck: AdultPart | null;
  pickupReady: boolean;
  courier: { id: string; name: string; phone: string; vehicle: Vehicle } | null;
  /** Para marcar entregado hay que ingresar el PIN que tiene el cliente (ADR 0016). */
  pinRequired: boolean;
  /** Solo para el comercio: el repartidor nunca lo ve. */
  pin: string | null;
  pinLocked: boolean;
  /** Última ubicación del repartidor (solo para el comercio, con un reparto en curso; ADR 0022). */
  courierLocation: CourierLocationDto | null;
  offerExpiresAt: string | null;
  /** Hasta cuándo la oferta es solo para los repartidores del comercio (ADR 0052). */
  priorityUntil: string | null;
  /** «Solo los míos» y nadie del equipo la puede tomar ahora: la oferta no le llega a nadie (ADR 0116). */
  teamUnavailable: boolean;
  /** Desde cuándo el comercio puede buscar otro repartidor (ADR 0118). Solo para el comercio. */
  releaseAt: string | null;
  statusReason: string | null;
  assignedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** `reveal`: mostrar destino y destinatario (comercio siempre; repartidor solo asignado). */
function toDeliveryDto(
  d: DeliveryRow,
  courier: CourierProfileRow | undefined,
  reveal: boolean,
  showPin: boolean,
  hideRecipientPhone: boolean,
  place: { city: string; pickup: { lat: number; lng: number } | null },
  location: CourierLocationDto | null = null,
  teamUnavailable = false,
): DeliveryDto {
  return {
    id: d.id,
    orderId: d.orderId,
    reference: d.reference,
    status: d.status,
    version: d.version,
    city: place.city,
    pickup: { name: d.pickupName, address: d.pickupAddress, phone: d.pickupPhone, location: place.pickup },
    dropoff: {
      area: d.dropoffArea,
      address: reveal ? d.dropoffAddress : null,
      notes: reveal ? d.dropoffNotes : null,
      location: reveal && d.dropoffLat !== null && d.dropoffLng !== null ? { lat: d.dropoffLat, lng: d.dropoffLng } : null,
    },
    recipient: reveal
      ? {
          name: d.recipientName,
          phone:
            hideRecipientPhone && (d.status === DeliveryStatus.DELIVERED || d.status === DeliveryStatus.DELIVERY_FAILED)
              ? null
              : d.recipientPhone,
        }
      : null,
    packageDescription: d.packageDescription,
    courierFeeMinor: d.courierFeeMinor,
    tipMinor: d.tipMinor,
    cashToCollectMinor: d.cashToCollectMinor,
    ageCheck: d.adultMinor === null ? null : { amountMinor: d.adultMinor, everything: d.adultOnly },
    pickupReady: d.pickupReadyAt !== null,
    courier: courier ? { id: courier.id, name: courier.displayName, phone: courier.phone, vehicle: courier.vehicle } : null,
    pinRequired: d.pinRequired,
    pin: showPin && d.pinRequired ? d.dropoffPin : null,
    pinLocked: d.pinRequired && d.pinAttempts >= MAX_PIN_ATTEMPTS,
    courierLocation: location,
    offerExpiresAt: d.offerExpiresAt?.toISOString() ?? null,
    priorityUntil: d.status === DeliveryStatus.OFFERED ? (d.priorityUntil?.toISOString() ?? null) : null,
    teamUnavailable,
    releaseAt: showPin ? (courierReleaseAt(d)?.toISOString() ?? null) : null,
    statusReason: d.statusReason,
    assignedAt: d.assignedAt?.toISOString() ?? null,
    pickedUpAt: d.pickedUpAt?.toISOString() ?? null,
    deliveredAt: d.deliveredAt?.toISOString() ?? null,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

/** Quién del equipo del comercio puede tomar la oferta, entre los que se le puede ofrecer. */
async function eligibleTeamIds(tx: DbOrTx, d: DeliveryRow, eligible: string[]): Promise<string[]> {
  if (eligible.length === 0) return [];
  const rows = await tx
    .select({ id: merchantCouriers.courierId })
    .from(merchantCouriers)
    .where(and(eq(merchantCouriers.merchantId, d.merchantId), inArray(merchantCouriers.courierId, eligible)));
  return rows.map((r) => r.id);
}

/** Ofertas «Solo los míos» que nadie del equipo puede tomar ahora: no disponibles, con un mínimo más alto o ya la rechazaron. */
async function withoutTeam(db: DbOrTx, rows: DeliveryRow[]): Promise<Set<string>> {
  const open = rows.filter((r) => r.status === DeliveryStatus.OFFERED && r.teamOnly);
  const stuck = await Promise.all(open.map(async (r) => ((await eligibleTeamIds(db, r, await eligibleCourierIds(db, r))).length === 0 ? r.id : null)));
  return new Set(stuck.filter((id): id is string => id !== null));
}

/** `forMerchant`: incluye el PIN y la ubicación del repartidor. */
async function withCouriers(
  db: DbOrTx,
  rows: DeliveryRow[],
  reveal: (d: DeliveryRow) => boolean,
  forMerchant = false,
  hideRecipientPhone = false,
): Promise<DeliveryDto[]> {
  const ids = [...new Set(rows.map((r) => r.courierId).filter((x): x is string => x !== null))];
  const [couriers, locations, towns, shops, unreachable] = await Promise.all([
    ids.length ? db.select().from(courierProfiles).where(inArray(courierProfiles.id, ids)) : [],
    forMerchant ? freshLocations(db, ids) : new Map<string, CourierLocationDto>(),
    rows.length ? db.select({ id: cities.id, name: cities.name, province: cities.province }).from(cities).where(inArray(cities.id, rows.map((r) => r.cityId))) : [],
    rows.length ? db.select({ id: branches.id, lat: branches.lat, lng: branches.lng }).from(branches).where(inArray(branches.id, rows.map((r) => r.branchId))) : [],
    forMerchant ? withoutTeam(db, rows) : new Set<string>(),
  ]);
  const byId = new Map(couriers.map((c) => [c.id, c]));
  const cityOf = new Map(towns.map((c) => [c.id, `${c.name}, ${c.province}`]));
  const shopAt = new Map(shops.map((b) => [b.id, b.lat !== null && b.lng !== null ? { lat: b.lat, lng: b.lng } : null]));
  return rows.map((r) =>
    toDeliveryDto(
      r,
      r.courierId ? byId.get(r.courierId) : undefined,
      reveal(r),
      forMerchant,
      hideRecipientPhone,
      { city: cityOf.get(r.cityId)!, pickup: shopAt.get(r.branchId) ?? null },
      r.courierId && ACTIVE_COURIER_STATUSES.includes(r.status) ? (locations.get(r.courierId) ?? null) : null,
      unreachable.has(r.id),
    ),
  );
}

// ---------------------------------------------------------------------------
// Comandos desde pedidos
// ---------------------------------------------------------------------------

export interface DeliveryRequest {
  orderId: string;
  reference: string;
  merchantId: string;
  branchId: string;
  cityId: string;
  pickup: { name: string; address: string; phone: string | null };
  dropoff: { area: string; address: string; notes: string | null; location?: { lat: number; lng: number } | null };
  recipient: { name: string; phone: string };
  packageDescription: string;
  cashToCollectMinor: number;
  /** Lo +18 del pedido; null = no lleva. */
  adult: AdultPart | null;
  /** El pedido ya está listo al pedir el repartidor. */
  pickupReady?: boolean;
}

export const DEFAULT_OFFER_MINUTES = 10;
/** Intentos de PIN antes de bloquear (el comercio lo desbloquea). */
export const MAX_PIN_ATTEMPTS = 5;

/** Crea el delivery de un pedido y lo publica como oferta (SPEC §9.2). Un activo por pedido. */
export async function requestDelivery(
  tx: Tx,
  req: DeliveryRequest,
  offer: { feeMinor: number; offerMinutes: number; actorUserId: string; requirePin?: boolean; teamOnly?: boolean },
  now = new Date(),
): Promise<string> {
  let row: DeliveryRow;
  try {
    [row] = (await tx
      .insert(deliveries)
      .values({
        source: "ORDER",
        orderId: req.orderId,
        reference: req.reference,
        merchantId: req.merchantId,
        branchId: req.branchId,
        cityId: req.cityId,
        status: DeliveryStatus.DELIVERY_NEEDED,
        pickupName: req.pickup.name,
        pickupAddress: req.pickup.address,
        pickupPhone: req.pickup.phone,
        dropoffArea: req.dropoff.area,
        dropoffAddress: req.dropoff.address,
        dropoffNotes: req.dropoff.notes,
        dropoffLat: req.dropoff.location?.lat ?? null,
        dropoffLng: req.dropoff.location?.lng ?? null,
        recipientName: req.recipient.name,
        recipientPhone: req.recipient.phone,
        packageDescription: req.packageDescription,
        courierFeeMinor: offer.feeMinor,
        cashToCollectMinor: req.cashToCollectMinor,
        adultMinor: req.adult?.amountMinor ?? null,
        adultOnly: req.adult?.everything ?? false,
        pickupReadyAt: req.pickupReady ? now : null,
        pinRequired: offer.requirePin ?? true,
        dropoffPin: (offer.requirePin ?? true) ? String(randomInt(0, 10_000)).padStart(4, "0") : null,
        teamOnly: offer.teamOnly ?? false,
      })
      .returning()) as [DeliveryRow];
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict("Este pedido ya tiene un reparto en curso", { reason: "DELIVERY_EXISTS" });
    throw err;
  }
  await tx.insert(deliveryEvents).values({
    deliveryId: row.id,
    fromStatus: null,
    toStatus: DeliveryStatus.DELIVERY_NEEDED,
    actorType: "MERCHANT",
    actorUserId: offer.actorUserId,
  });
  const offered = await changeStatus(
    tx,
    row,
    DeliveryStatus.OFFERED,
    { type: "MERCHANT", userId: offer.actorUserId },
    { offerExpiresAt: new Date(now.getTime() + offer.offerMinutes * 60_000) },
  );
  await notifyOffer(tx, offered, now);
  return row.id;
}

/**
 * Se canceló el pedido: se cancela su reparto si todavía no salió (SPEC §9.0). Con el paquete en
 * manos del repartidor no se cancela (el pedido tampoco se puede cancelar en ese punto).
 */
/** El comercio marcó el pedido como listo: el repartidor (o quien mire la oferta) lo ve. */
export async function markPickupReady(tx: Tx, orderId: string, now = new Date()): Promise<void> {
  const ready = await tx
    .update(deliveries)
    .set({ pickupReadyAt: now })
    .where(and(eq(deliveries.orderId, orderId), isNull(deliveries.pickupReadyAt)))
    .returning();
  // Si ya hay repartidor yendo a buscarlo, se le avisa que puede pasar (ADR 0054).
  for (const d of ready) {
    if (!d.courierId || (d.status !== DeliveryStatus.ASSIGNED && d.status !== DeliveryStatus.ARRIVING_PICKUP)) continue;
    await notifyCourier(tx, d, d.courierId, {
      title: `Listo para retirar: ${d.reference}`,
      body: `Ya lo podés buscar en ${d.pickupName}, ${d.pickupAddress}.`,
      url: "/active",
      tag: deliveryTag(d.id),
    });
  }
}

export async function cancelDeliveriesForOrder(tx: Tx, orderId: string, reason: string | null): Promise<void> {
  const rows = await tx
    .select()
    .from(deliveries)
    .where(and(eq(deliveries.orderId, orderId), notInArray(deliveries.status, [DeliveryStatus.CANCELLED, DeliveryStatus.DELIVERED, DeliveryStatus.DELIVERY_FAILED])))
    .for("update");
  for (const row of rows) {
    if (deliveryStateMachine.canTransition(row.status, DeliveryStatus.CANCELLED)) {
      await changeStatus(tx, row, DeliveryStatus.CANCELLED, { type: "SYSTEM", userId: null, reason: reason ?? "Se canceló el pedido" }, { offerExpiresAt: null });
    }
  }
}

/** Repartos vigentes (no cancelados) de varios pedidos, para mostrarlos en el panel. */
export async function getDeliveriesForOrders(db: DbOrTx, orderIds: string[]): Promise<Map<string, DeliveryDto>> {
  if (orderIds.length === 0) return new Map();
  const rows = await db
    .select()
    .from(deliveries)
    .where(and(inArray(deliveries.orderId, orderIds), notInArray(deliveries.status, [DeliveryStatus.CANCELLED])));
  const dtos = await withCouriers(db, rows, () => true, true);
  return new Map(dtos.map((d) => [d.orderId!, d]));
}

/** Último cambio en los repartos del comercio (para el pulso del tablero). */
export async function lastDeliveryChange(db: DbOrTx, merchantId: string): Promise<string> {
  const [row] = await db
    .select({ at: sql<string | null>`max(${deliveries.updatedAt})::text` })
    .from(deliveries)
    .where(eq(deliveries.merchantId, merchantId));
  return row?.at ?? "0";
}

/** Quiénes son los repartidores del comercio y si están disponibles (para el pulso del tablero). */
export async function teamVersion(db: DbOrTx, merchantId: string): Promise<string> {
  const rows = await db
    .select({ id: courierProfiles.id, available: courierProfiles.available, status: courierProfiles.status })
    .from(merchantCouriers)
    .innerJoin(courierProfiles, eq(courierProfiles.id, merchantCouriers.courierId))
    .where(eq(merchantCouriers.merchantId, merchantId))
    .orderBy(asc(courierProfiles.id));
  return rows.map((r) => `${r.id.slice(0, 8)}${r.available && r.status === CourierStatus.APPROVED ? "+" : "-"}`).join("");
}

// ---------------------------------------------------------------------------
// Comercio
// ---------------------------------------------------------------------------

async function loadMerchantDelivery(tx: DbOrTx, merchantId: string, deliveryId: string): Promise<DeliveryRow> {
  const [row] = await tx
    .select()
    .from(deliveries)
    .where(and(eq(deliveries.id, deliveryId), eq(deliveries.merchantId, merchantId)))
    .for("update");
  if (!row) throw notFound("Reparto");
  return row;
}

async function deliveryDto(db: DbOrTx, id: string, reveal: boolean, showPin = false, hideRecipientPhone = false): Promise<DeliveryDto> {
  const [row] = await db.select().from(deliveries).where(eq(deliveries.id, id));
  if (!row) throw notFound("Reparto");
  return (await withCouriers(db, [row], () => reveal, showPin, hideRecipientPhone))[0]!;
}

/** Volver a ofertar (nadie aceptó, el repartidor canceló o para subir la tarifa). */
export async function reofferDelivery(
  db: Db,
  merchantId: string,
  deliveryId: string,
  offer: { feeMinor: number; offerMinutes: number },
  userId: string,
  now = new Date(),
): Promise<DeliveryDto> {
  await getMerchantAccess(db, merchantId, userId);
  await db.transaction(async (tx) => {
    const row = await loadMerchantDelivery(tx, merchantId, deliveryId);
    // Con alguien yendo solo se vuelve a ofertar por `releaseCourier`, pasado el plazo.
    if (row.courierId) throw conflict("Ya hay un repartidor con este envío", { reason: "COURIER_ASSIGNED" });
    // Volver a ofertar la abre a todos, aunque fuera «Solo los míos»: es la salida si nadie del equipo la toma.
    const set = {
      courierFeeMinor: offer.feeMinor,
      offerExpiresAt: new Date(now.getTime() + offer.offerMinutes * 60_000),
      courierId: null,
      teamOnly: false,
    };
    // Ya publicada: solo se actualiza la tarifa y el plazo.
    let offered: DeliveryRow;
    if (row.status === DeliveryStatus.OFFERED) {
      [offered] = (await tx
        .update(deliveries)
        .set({ ...set, version: row.version + 1 })
        .where(eq(deliveries.id, row.id))
        .returning()) as [DeliveryRow];
    } else {
      offered = await changeStatus(tx, row, DeliveryStatus.OFFERED, { type: "MERCHANT", userId }, set);
    }
    // Con la tarifa nueva, quien la había rechazado la vuelve a ver (y le llega el aviso).
    await tx.delete(deliveryDeclines).where(eq(deliveryDeclines.deliveryId, row.id));
    await notifyOffer(tx, offered, now);
  });
  return deliveryDto(db, deliveryId, true, true);
}

/**
 * El repartidor lo tomó y no viene (ADR 0118): pasado el plazo, el comercio busca otro. Se le avisa que ya
 * no lo busque y no se le vuelve a ofrecer. Misma tarifa y mismos destinatarios («Solo los míos» se respeta).
 */
export async function releaseCourier(db: Db, merchantId: string, deliveryId: string, userId: string, now = new Date()): Promise<DeliveryDto> {
  await getMerchantAccess(db, merchantId, userId);
  await db.transaction(async (tx) => {
    const row = await loadMerchantDelivery(tx, merchantId, deliveryId);
    if (row.status !== DeliveryStatus.ASSIGNED && row.status !== DeliveryStatus.ARRIVING_PICKUP) {
      throw conflict("El envío cambió mientras tanto. Fijate cómo está ahora.", { reason: "INVALID_TRANSITION", status: row.status });
    }
    const releaseAt = courierReleaseAt(row);
    if (!releaseAt || releaseAt > now) {
      throw conflict("Todavía está a tiempo de venir a buscarlo", { reason: "TOO_EARLY", releaseAt: releaseAt?.toISOString() ?? null });
    }
    const courierId = row.courierId!;
    const offered = await changeStatus(
      tx,
      row,
      DeliveryStatus.OFFERED,
      { type: "MERCHANT", userId },
      { courierId: null, assignedAt: null, pinAttempts: 0, lastWrongPin: null, offerExpiresAt: new Date(now.getTime() + DEFAULT_OFFER_MINUTES * 60_000) },
    );
    await tx.insert(deliveryDeclines).values({ deliveryId, courierId }).onConflictDoNothing();
    await notifyCourier(tx, row, courierId, {
      title: `El envío ${row.reference} pasó a otro repartidor`,
      body: `${row.pickupName} no pudo esperar más. Ya no lo retires.`,
      url: "/active",
      tag: deliveryTag(row.id),
    });
    await notifyOffer(tx, offered, now);
  });
  return deliveryDto(db, deliveryId, true, true);
}

export async function cancelDeliveryByMerchant(
  db: Db,
  merchantId: string,
  deliveryId: string,
  reason: string,
  userId: string,
): Promise<DeliveryDto> {
  await getMerchantAccess(db, merchantId, userId);
  await db.transaction(async (tx) => {
    const row = await loadMerchantDelivery(tx, merchantId, deliveryId);
    // Ya lo tomó alguien (ADR 0118): está yendo y no se le saca el envío. Cancelar el pedido entero sí lo cancela.
    if (row.status === DeliveryStatus.ASSIGNED || row.status === DeliveryStatus.ARRIVING_PICKUP) {
      throw conflict("Ya hay un repartidor yendo a buscarlo. Si no viene, vas a poder buscar otro.", { reason: "COURIER_ASSIGNED" });
    }
    if (!deliveryStateMachine.canTransition(row.status, DeliveryStatus.CANCELLED)) {
      throw conflict("El repartidor ya retiró el pedido: no se puede cancelar el reparto", { reason: "ALREADY_PICKED_UP" });
    }
    await changeStatus(tx, row, DeliveryStatus.CANCELLED, { type: "MERCHANT", userId, reason }, { offerExpiresAt: null });
  });
  return deliveryDto(db, deliveryId, true, true);
}

export async function listMerchantDeliveries(db: Db, merchantId: string, userId: string): Promise<DeliveryDto[]> {
  await getMerchantAccess(db, merchantId, userId);
  const rows = await db
    .select()
    .from(deliveries)
    .where(eq(deliveries.merchantId, merchantId))
    .orderBy(desc(deliveries.createdAt))
    .limit(100);
  return withCouriers(db, rows, () => true, true);
}

// ---------------------------------------------------------------------------
// Repartidor
// ---------------------------------------------------------------------------

async function myCourier(db: DbOrTx, userId: string): Promise<CourierProfileRow> {
  const [row] = await db.select().from(courierProfiles).where(eq(courierProfiles.userId, userId));
  if (!row) throw notFound("Perfil de repartidor");
  return row;
}

function assertApproved(c: CourierProfileRow) {
  if (c.status !== CourierStatus.APPROVED) {
    throw forbidden(
      c.status === CourierStatus.PENDING_REVIEW ? "Tu perfil está en revisión" : "Tu perfil de repartidor no está habilitado",
    );
  }
}

export interface CourierInput {
  displayName: string;
  phone: string;
  vehicle: Vehicle;
  cityId: string;
  minFeeMinor?: number | undefined;
}

export async function registerCourier(db: Db, userId: string, input: CourierInput): Promise<CourierDto> {
  try {
    const [row] = await db
      .insert(courierProfiles)
      .values({ userId, ...input, minFeeMinor: input.minFeeMinor ?? 0 })
      .returning();
    return toCourierDto(row!);
  } catch (err) {
    if (isUniqueViolation(err)) throw conflict("Ya tenés un perfil de repartidor", { reason: "ALREADY_REGISTERED" });
    throw err;
  }
}

/** Mi perfil, con los comercios que me sumaron a su equipo (ADR 0052). */
export async function getMyCourier(db: Db, userId: string): Promise<CourierDto & { teams: Array<{ merchantId: string; name: string }> }> {
  const courier = await myCourier(db, userId);
  const ids = (await db.select({ id: merchantCouriers.merchantId }).from(merchantCouriers).where(eq(merchantCouriers.courierId, courier.id))).map(
    (r) => r.id,
  );
  const names = await getMerchantNames(db, ids);
  return {
    ...toCourierDto(courier),
    teams: ids.map((id) => ({ merchantId: id, name: names.get(id) ?? "Comercio" })).sort((a, b) => a.name.localeCompare(b.name, "es")),
  };
}

export async function updateMyCourier(
  db: Db,
  userId: string,
  input: Partial<Pick<CourierInput, "displayName" | "phone" | "vehicle" | "minFeeMinor">> & { available?: boolean | undefined },
): Promise<CourierDto> {
  const current = await myCourier(db, userId);
  if (input.available) assertApproved(current);
  const [row] = await db
    .update(courierProfiles)
    .set({
      ...(input.displayName !== undefined && { displayName: input.displayName }),
      ...(input.phone !== undefined && { phone: input.phone }),
      ...(input.vehicle !== undefined && { vehicle: input.vehicle }),
      ...(input.minFeeMinor !== undefined && { minFeeMinor: input.minFeeMinor }),
      ...(input.available !== undefined && { available: input.available }),
      lastSeenAt: new Date(),
    })
    .where(eq(courierProfiles.id, current.id))
    .returning();
  // Los comercios de su equipo ven quién está disponible: se les actualiza solo (ADR 0116).
  if (row!.available !== current.available) {
    const teams = await db.select({ id: merchantCouriers.merchantId }).from(merchantCouriers).where(eq(merchantCouriers.courierId, current.id));
    await publishLive(db, ...teams.map((t) => ({ topic: `merchant:${t.id}` as const, event: { type: "orders" as const } })));
  }
  return toCourierDto(row!);
}

/** Registra el celular del repartidor para recibir ofertas con la app cerrada (ADR 0025). Idempotente. */
export async function registerCourierPushToken(db: Db, userId: string, expoToken: string): Promise<void> {
  const courier = await myCourier(db, userId);
  await saveCourierPushToken(db, courier.id, expoToken);
}

/** Al cerrar sesión, el celular deja de recibir avisos. */
export async function unregisterCourierPushToken(db: Db, userId: string, expoToken: string): Promise<void> {
  const courier = await myCourier(db, userId);
  await removeCourierPushToken(db, courier.id, expoToken);
}

/** La app consulta cada pocos segundos: alcanza con anotar la última vez una vez por minuto. */
const LAST_SEEN_EVERY_MS = 60_000;
async function touchLastSeen(db: Db, courier: CourierProfileRow, now: Date): Promise<void> {
  if (courier.lastSeenAt && now.getTime() - courier.lastSeenAt.getTime() < LAST_SEEN_EVERY_MS) return;
  await db.update(courierProfiles).set({ lastSeenAt: now }).where(eq(courierProfiles.id, courier.id));
}

/**
 * Quien se olvidó «Disponible» prendido deja de figurar (ADR 0126): 12 h sin abrir la app y sin envíos
 * en curso. Sus comercios lo ven al momento.
 */
export async function turnOffIdleCouriers(db: Db, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - COURIER_IDLE_HOURS * 60 * 60 * 1000);
  const rows = await db
    .update(courierProfiles)
    .set({ available: false })
    .where(
      and(
        eq(courierProfiles.available, true),
        or(isNull(courierProfiles.lastSeenAt), lt(courierProfiles.lastSeenAt, cutoff)),
        notExists(
          db
            .select({ one: sql`1` })
            .from(deliveries)
            .where(and(eq(deliveries.courierId, courierProfiles.id), inArray(deliveries.status, [...ACTIVE_COURIER_STATUSES]))),
        ),
      ),
    )
    .returning({ id: courierProfiles.id });
  if (rows.length === 0) return 0;
  const teams = await db
    .selectDistinct({ id: merchantCouriers.merchantId })
    .from(merchantCouriers)
    .where(inArray(merchantCouriers.courierId, rows.map((r) => r.id)));
  await publishLive(db, ...teams.map((t) => ({ topic: `merchant:${t.id}` as const, event: { type: "orders" as const } })));
  return rows.length;
}

/**
 * Ofertas abiertas para el repartidor: su ciudad, que no vencieron, que pagan al menos su mínimo
 * y que no rechazó. Hora del servidor: el reloj del teléfono no cuenta (SPEC §9.3).
 */
export async function listOffers(db: Db, userId: string, now = new Date()): Promise<OfferDto[]> {
  const courier = await myCourier(db, userId);
  assertApproved(courier);
  await touchLastSeen(db, courier, now);
  if (!courier.available) return [];
  const rows = await db
    .select()
    .from(deliveries)
    .where(
      and(
        eq(deliveries.status, DeliveryStatus.OFFERED),
        eq(deliveries.cityId, courier.cityId),
        gt(deliveries.offerExpiresAt, now),
        sql`${deliveries.courierFeeMinor} + ${deliveries.tipMinor} >= ${courier.minFeeMinor}`,
        offerOpenTo(db, courier.id, now),
        notExists(
          db
            .select({ one: sql`1` })
            .from(deliveryDeclines)
            .where(and(eq(deliveryDeclines.deliveryId, deliveries.id), eq(deliveryDeclines.courierId, courier.id))),
        ),
      ),
    )
    .orderBy(asc(deliveries.offerExpiresAt));
  return rows.map((r) => toOfferDto(r, now));
}

/**
 * Aceptar una oferta (SPEC §9.2): un UPDATE condicional sobre el estado y el vencimiento. Si dos
 * repartidores aceptan a la vez, solo uno ve la fila actualizada; el otro recibe OFFER_TAKEN.
 */
export async function acceptOffer(db: Db, userId: string, deliveryId: string, now = new Date()): Promise<DeliveryDto> {
  const courier = await myCourier(db, userId);
  assertApproved(courier);
  await db.transaction(async (tx) => {
    // Frena una aceptación que llega justo cuando elimina la cuenta o lo suspenden, y dos suyas a la vez.
    const [current] = await tx.select().from(courierProfiles).where(eq(courierProfiles.id, courier.id)).for("update");
    assertApproved(current!);
    const carrying = await tx
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(and(eq(deliveries.courierId, courier.id), inArray(deliveries.status, [...ACTIVE_COURIER_STATUSES])));
    if (carrying.length >= MAX_ACTIVE_DELIVERIES) {
      throw conflict(`Ya tenés ${carrying.length} envíos en curso. Terminá uno para tomar otro.`, { reason: "TOO_MANY_ACTIVE" });
    }
    const [won] = await tx
      .update(deliveries)
      .set({
        status: DeliveryStatus.ASSIGNED,
        courierId: courier.id,
        assignedAt: now,
        offerExpiresAt: null,
        priorityUntil: null,
        version: sql`${deliveries.version} + 1`,
      })
      .where(
        and(
          eq(deliveries.id, deliveryId),
          eq(deliveries.status, DeliveryStatus.OFFERED),
          eq(deliveries.cityId, courier.cityId),
          gt(deliveries.offerExpiresAt, now),
          offerOpenTo(tx, courier.id, now),
        ),
      )
      .returning();
    if (!won) {
      const [row] = await tx.select().from(deliveries).where(eq(deliveries.id, deliveryId));
      if (!row || row.cityId !== courier.cityId) throw notFound("Oferta");
      if (row.status === DeliveryStatus.OFFERED && row.priorityUntil && row.priorityUntil > now && row.offerExpiresAt && row.offerExpiresAt > now) {
        throw conflict("Por ahora la oferta es para los repartidores del comercio", { reason: "OFFER_RESERVED" });
      }
      if (row.status === DeliveryStatus.OFFERED || row.status === DeliveryStatus.OFFER_EXPIRED) {
        throw conflict("La oferta venció", { reason: "OFFER_EXPIRED" });
      }
      throw conflict("Otro repartidor la aceptó primero", { reason: "OFFER_TAKEN" });
    }
    await tx.insert(deliveryEvents).values({
      deliveryId,
      fromStatus: DeliveryStatus.OFFERED,
      toStatus: DeliveryStatus.ASSIGNED,
      actorType: "COURIER",
      actorUserId: userId,
      courierId: courier.id,
    });
    await offerClosed(tx, deliveryId);
    for (const listener of listeners) {
      await listener(tx, { deliveryId, orderId: won.orderId, from: DeliveryStatus.OFFERED, to: DeliveryStatus.ASSIGNED, reason: null, ageCheck: null });
    }
    await publishDeliveryLive(tx, won);
  });
  return deliveryDto(db, deliveryId, true);
}

/** Rechazar no penaliza: solo deja de mostrársela (SPEC §9.2). */
export async function declineOffer(db: Db, userId: string, deliveryId: string, now = new Date()): Promise<void> {
  const courier = await myCourier(db, userId);
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(deliveries).where(eq(deliveries.id, deliveryId)).for("update");
    if (!row || row.cityId !== courier.cityId) throw notFound("Oferta");
    await tx.insert(deliveryDeclines).values({ deliveryId, courierId: courier.id }).onConflictDoNothing();
    // Si ya no queda nadie del equipo del comercio que pueda tomarla, se abre a todos sin esperar.
    if (row.status !== DeliveryStatus.OFFERED || !row.priorityUntil || row.priorityUntil <= now) return;
    // «Solo los míos»: no se abre a todos; el comercio la vuelve a ofertar si quiere. Si era el último, se entera ya.
    if (row.teamOnly) {
      await tx.update(deliveries).set({ updatedAt: now }).where(eq(deliveries.id, row.id));
      await publishDeliveryLive(tx, row);
      return;
    }
    if ((await eligibleTeamIds(tx, row, await eligibleCourierIds(tx, row))).length > 0) return;
    await tx.update(deliveries).set({ priorityUntil: now }).where(eq(deliveries.id, row.id));
    await releasePendingNotifications(tx, offerTag(row.id), now);
  });
}

/** Repartos del repartidor: en curso (con destino completo) o terminados (últimos 50). */
export async function listMyDeliveries(db: Db, userId: string, scope: "active" | "done"): Promise<DeliveryDto[]> {
  const courier = await myCourier(db, userId);
  if (scope === "active") {
    const rows = await db
      .select()
      .from(deliveries)
      .where(and(eq(deliveries.courierId, courier.id), inArray(deliveries.status, [...ACTIVE_COURIER_STATUSES])))
      .orderBy(asc(deliveries.assignedAt));
    return withCouriers(db, rows, (d) => canRevealDropoffAddress(d.status), false, true);
  }
  // Terminados: los que entregó o fallaron (los que canceló ya no son suyos).
  const rows = await db
    .select()
    .from(deliveries)
    .where(and(eq(deliveries.courierId, courier.id), inArray(deliveries.status, [DeliveryStatus.DELIVERED, DeliveryStatus.DELIVERY_FAILED])))
    .orderBy(desc(deliveries.updatedAt))
    .limit(50);
  return withCouriers(db, rows, (d) => canRevealDropoffAddress(d.status), false, true);
}

/**
 * Cambio de estado del repartidor asignado. `eventId` lo genera la app por cada acción: si la
 * misma acción llega dos veces (reintento tras perder señal), la segunda no hace nada.
 */
export async function courierUpdateStatus(
  db: Db,
  userId: string,
  deliveryId: string,
  input: {
    to: DeliveryStatus;
    reason?: string | null | undefined;
    eventId: string;
    pin?: string | null | undefined;
    ageCheck?: AgeCheckResult | null | undefined;
  },
  opts: {
    /** Se prende cuando la app que pregunta por el DNI está publicada: las anteriores no podrían terminar. */
    requireAgeCheck?: boolean;
  } = {},
): Promise<DeliveryDto> {
  const courier = await myCourier(db, userId);
  const [seen] = await db.select({ id: deliveryEvents.id }).from(deliveryEvents).where(eq(deliveryEvents.eventId, input.eventId));
  if (seen) return deliveryDto(db, deliveryId, true, false, true);
  const [carried] = await db
    .select({ adultMinor: deliveries.adultMinor, adultOnly: deliveries.adultOnly })
    .from(deliveries)
    .where(and(eq(deliveries.id, deliveryId), eq(deliveries.courierId, courier.id)));
  const delivering = input.to === DeliveryStatus.DELIVERED;
  const finishing = delivering || input.to === DeliveryStatus.DELIVERY_FAILED;
  // Solo cuenta si lleva algo +18 y en el momento de entregarlo.
  const ageCheck = finishing && carried && carried.adultMinor !== null ? (input.ageCheck ?? null) : null;
  if (delivering && carried && carried.adultMinor !== null && !ageCheck && opts.requireAgeCheck) {
    throw conflict("Tiene productos +18: confirmá si viste el DNI. Si la app no te lo pregunta, actualizala.", { reason: "AGE_CHECK_REQUIRED" });
  }
  const refused = isAgeRefusal(ageCheck) ? ageCheck : null;
  // Todo era +18 y no se pudo entregar: no queda nada que dejar.
  const to = delivering && refused && carried?.adultOnly ? DeliveryStatus.DELIVERY_FAILED : input.to;
  if (to === DeliveryStatus.DELIVERED) await checkPin(db, courier.id, deliveryId, input.pin);

  try {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(deliveries)
        .where(and(eq(deliveries.id, deliveryId), eq(deliveries.courierId, courier.id)))
        .for("update");
      if (!row) throw notFound("Reparto");
      const action = courierDeliveryActions(row.status).find((a) => a.to === to);
      if (!action) throw conflict("Ese cambio de estado no es válido ahora", { reason: "INVALID_TRANSITION", status: row.status, to });
      const reason = refused ? ageRefusalReason(refused) : input.reason?.trim() || null;
      if (action.needsReason && !reason) throw badRequest("Indicá el motivo", { field: "reason" });

      const now = new Date();
      const updated = await changeStatus(
        tx,
        row,
        to,
        { type: "COURIER", userId, courierId: courier.id, reason, eventId: input.eventId, ageCheck },
        {
          ...(to === DeliveryStatus.PICKED_UP && { pickedUpAt: now }),
          ...(to === DeliveryStatus.DELIVERED && { deliveredAt: now }),
          // Lo +18 volvió al comercio: el cliente no lo paga y el repartidor no debe ese efectivo.
          ...(to === DeliveryStatus.DELIVERED && refused && { cashToCollectMinor: Math.max(0, row.cashToCollectMinor - (row.adultMinor ?? 0)) }),
          // Canceló antes de retirar: deja de ser suyo y el comercio puede volver a ofertar.
          ...(to === DeliveryStatus.COURIER_CANCELLED && { courierId: null, assignedAt: null }),
        },
      );
      if (to === DeliveryStatus.DELIVERED) await recordDeliveryEntries(tx, updated);
    });
  } catch (err) {
    // La misma acción llegó dos veces a la vez: la primera ganó.
    if (!isUniqueViolation(err)) throw err;
  }
  return deliveryDto(db, deliveryId, true, false, true);
}

/**
 * PIN de entrega (SPEC §9.2). Cada error suma un intento (se guarda aunque la acción falle); al
 * llegar al máximo se bloquea hasta que el comercio lo desbloquee.
 */
async function checkPin(db: Db, courierId: string, deliveryId: string, pin: string | null | undefined): Promise<void> {
  // Con el envío bloqueado: muchos intentos a la vez se cuentan de a uno (ADR 0125). El error se
  // devuelve en vez de lanzarse para que el intento quede guardado.
  const error = await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ pinRequired: deliveries.pinRequired, dropoffPin: deliveries.dropoffPin, attempts: deliveries.pinAttempts, lastWrong: deliveries.lastWrongPin })
      .from(deliveries)
      .where(and(eq(deliveries.id, deliveryId), eq(deliveries.courierId, courierId)))
      .for("update");
    if (!row?.pinRequired) return null;
    if (row.attempts >= MAX_PIN_ATTEMPTS) {
      return conflict("Se bloqueó el PIN por demasiados intentos. Llamá al comercio para que lo desbloquee.", { reason: "PIN_LOCKED" });
    }
    if (!pin) return badRequest("Pedile el PIN de entrega al cliente", { field: "pin" });
    if (pin.trim() === row.dropoffPin) return null;
    // El mismo PIN equivocado otra vez suele ser un reintento sin señal: no gasta otro intento.
    const attempts = pin.trim() === row.lastWrong ? row.attempts : row.attempts + 1;
    await tx.update(deliveries).set({ pinAttempts: attempts, lastWrongPin: pin.trim() }).where(eq(deliveries.id, deliveryId));
    const left = MAX_PIN_ATTEMPTS - attempts;
    return conflict(left > 0 ? `El PIN no es correcto. Te quedan ${left} intentos.` : "El PIN no es correcto y se bloqueó.", {
      reason: left > 0 ? "PIN_INVALID" : "PIN_LOCKED",
      attemptsLeft: left,
    });
  });
  if (error) throw error;
}

/** El comercio desbloquea el PIN (p. ej. después de confirmar por teléfono con el cliente). */
export async function resetPinAttempts(db: Db, merchantId: string, deliveryId: string, userId: string): Promise<DeliveryDto> {
  await getMerchantAccess(db, merchantId, userId);
  const [row] = await db
    .update(deliveries)
    .set({ pinAttempts: 0, lastWrongPin: null })
    .where(and(eq(deliveries.id, deliveryId), eq(deliveries.merchantId, merchantId)))
    .returning({ id: deliveries.id });
  if (!row) throw notFound("Reparto");
  return deliveryDto(db, deliveryId, true, true);
}

/** Lo que el cliente ve del reparto de su pedido: PIN (mientras no se entregó) y quién lo lleva. */
export interface CustomerDeliveryInfo {
  status: DeliveryStatus;
  pin: string | null;
  /**
   * Quién lo lleva: primer nombre, vehículo, su promedio como lo califican los clientes (desde
   * `MIN_RATINGS_PUBLIC` calificaciones) y cuántos envíos entregó. Nunca su teléfono.
   */
  courier: { name: string; vehicle: Vehicle; rating: { average: number; count: number } | null; deliveries: number } | null;
  /** Dónde está el repartidor: solo con el paquete ya retirado y un punto reciente (ADR 0022). */
  courierLocation: CourierLocationDto | null;
}

export async function getCustomerDeliveryInfo(db: DbOrTx, orderId: string): Promise<CustomerDeliveryInfo | null> {
  const [row] = await db
    .select()
    .from(deliveries)
    .where(and(eq(deliveries.orderId, orderId), notInArray(deliveries.status, [DeliveryStatus.CANCELLED])));
  if (!row) return null;
  const tracking = row.courierId !== null && CUSTOMER_TRACKING_STATUSES.includes(row.status);
  const [[courier], locations] = await Promise.all([
    row.courierId ? db.select().from(courierProfiles).where(eq(courierProfiles.id, row.courierId)) : [],
    tracking ? freshLocations(db, [row.courierId!]) : new Map<string, CourierLocationDto>(),
  ]);
  const open = !["DELIVERED", "DELIVERY_FAILED"].includes(row.status);
  return {
    status: row.status,
    pin: row.pinRequired && open ? row.dropoffPin : null,
    // Solo el primer nombre: el cliente no necesita el teléfono del repartidor.
    courier: courier
      ? { name: courier.displayName.split(" ")[0]!, vehicle: courier.vehicle, ...(await courierReputation(db, courier.id)) }
      : null,
    courierLocation: tracking ? (locations.get(row.courierId!) ?? null) : null,
  };
}

/** Promedio de los clientes (desde el mínimo público) y envíos entregados de un repartidor. */
async function courierReputation(db: DbOrTx, courierId: string) {
  const [[stars], [done]] = await Promise.all([
    db
      .select({ average: sql<number | null>`avg(${deliveryRatings.stars})::float`, count: sql<number>`count(*)::int` })
      .from(deliveryRatings)
      .where(and(eq(deliveryRatings.courierId, courierId), eq(deliveryRatings.kind, "COURIER_BY_CUSTOMER"))),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(deliveries)
      .where(and(eq(deliveries.courierId, courierId), eq(deliveries.status, DeliveryStatus.DELIVERED))),
  ]);
  const count = stars?.count ?? 0;
  return {
    rating: count >= MIN_RATINGS_PUBLIC && stars?.average != null ? { average: Math.round(stars.average * 10) / 10, count } : null,
    deliveries: done?.count ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Seguimiento en vivo (ADR 0022)
// ---------------------------------------------------------------------------

export interface CourierLocationDto {
  lat: number;
  lng: number;
  accuracyM: number | null;
  /** Cuándo se tomó el punto (hora del servidor). */
  recordedAt: string;
}

/** Un punto que llega con más antigüedad que esto ya no sirve para seguir el envío: se ignora. */
export const MAX_LOCATION_INPUT_AGE_MS = 5 * 60 * 1000;

/** Últimas ubicaciones recientes de varios repartidores (las viejas no se muestran). */
async function freshLocations(db: DbOrTx, courierIds: string[], now = new Date()): Promise<Map<string, CourierLocationDto>> {
  if (courierIds.length === 0) return new Map();
  const rows = await db
    .select()
    .from(courierLocations)
    .where(
      and(
        inArray(courierLocations.courierId, courierIds),
        gt(courierLocations.recordedAt, new Date(now.getTime() - COURIER_LOCATION_MAX_AGE_MS)),
      ),
    );
  return new Map(
    rows.map((l) => [l.courierId, { lat: l.lat, lng: l.lng, accuracyM: l.accuracyM, recordedAt: l.recordedAt.toISOString() }]),
  );
}

/** Si al repartidor no le queda ningún reparto activo, se borra su ubicación. */
async function clearLocationIfIdle(db: DbOrTx, courierId: string): Promise<void> {
  const [active] = await db
    .select({ id: deliveries.id })
    .from(deliveries)
    .where(and(eq(deliveries.courierId, courierId), inArray(deliveries.status, [...ACTIVE_COURIER_STATUSES])))
    .limit(1);
  if (!active) await db.delete(courierLocations).where(eq(courierLocations.courierId, courierId));
}

/**
 * El repartidor manda dónde está. Solo se guarda con un reparto en curso; si no tiene ninguno se
 * borra lo que hubiera y se responde `sharing: false` para que la app deje de mandar.
 *
 * El teléfono manda la antigüedad del punto (`ageMs`), no su hora: un reloj mal puesto no rompe
 * nada. Un punto más viejo que el guardado (llegó tarde, fuera de orden) no lo pisa.
 */
export async function updateCourierLocation(
  db: Db,
  userId: string,
  input: { lat: number; lng: number; accuracyM?: number | null | undefined; ageMs?: number | undefined },
  now = new Date(),
): Promise<{ sharing: boolean }> {
  const courier = await myCourier(db, userId);
  const [active] = await db
    .select({ id: deliveries.id })
    .from(deliveries)
    .where(and(eq(deliveries.courierId, courier.id), inArray(deliveries.status, [...ACTIVE_COURIER_STATUSES])))
    .limit(1);
  if (!active) {
    await db.delete(courierLocations).where(eq(courierLocations.courierId, courier.id));
    // Con un envío en curso se acepta aunque lo hayan suspendido: lo tiene que terminar (ADR 0084).
    assertApproved(courier);
    return { sharing: false };
  }
  const ageMs = Math.max(0, input.ageMs ?? 0);
  if (ageMs > MAX_LOCATION_INPUT_AGE_MS) return { sharing: true };
  const point = {
    lat: input.lat,
    lng: input.lng,
    accuracyM: input.accuracyM == null ? null : Math.round(input.accuracyM),
    recordedAt: new Date(now.getTime() - ageMs),
    receivedAt: now,
  };
  await db
    .insert(courierLocations)
    .values({ courierId: courier.id, ...point })
    .onConflictDoUpdate({
      target: courierLocations.courierId,
      set: point,
      setWhere: sql`excluded.recorded_at > ${courierLocations.recordedAt}`,
    });
  await touchLastSeen(db, courier, now);
  // El mapa del cliente se mueve en vivo (ADR 0059): solo con el pedido ya en camino.
  const following = await db
    .select({ orderId: deliveries.orderId })
    .from(deliveries)
    .where(and(eq(deliveries.courierId, courier.id), inArray(deliveries.status, [...CUSTOMER_TRACKING_STATUSES]), isNotNull(deliveries.orderId)));
  await publishLive(db, ...following.map((f) => ({ topic: `order:${f.orderId}` as const, event: { type: "order" as const, orderId: f.orderId! } })));
  return { sharing: true };
}

/** Red de seguridad: borra ubicaciones viejas que quedaron (la app dejó de mandar). */
export async function purgeStaleCourierLocations(db: Db, now = new Date()): Promise<number> {
  const rows = await db
    .delete(courierLocations)
    .where(lte(courierLocations.recordedAt, new Date(now.getTime() - COURIER_LOCATION_MAX_AGE_MS)))
    .returning({ id: courierLocations.courierId });
  return rows.length;
}

// ---------------------------------------------------------------------------
// Cuenta comercio ↔ repartidor (SPEC §8.3, ADR 0016)
// ---------------------------------------------------------------------------

/**
 * La cuenta entre un comercio y un repartidor cambia de a un movimiento por vez: si dos personas registran
 * la misma plata juntas, la segunda ve lo que hizo la primera (ADR 0118). Va antes de bloquear pedidos.
 */
export async function lockCourierAccount(tx: Tx, merchantId: string, courierId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`courier-account:${merchantId}:${courierId}`}, 0))`);
}

/** Al entregar: el comercio le debe el pago (+ propina) y el repartidor le debe el efectivo cobrado. */
async function recordDeliveryEntries(tx: Tx, d: DeliveryRow): Promise<void> {
  await lockCourierAccount(tx, d.merchantId, d.courierId!);
  const values: Array<typeof courierMerchantEntries.$inferInsert> = [];
  const fee = d.courierFeeMinor + d.tipMinor;
  if (fee > 0) {
    values.push({ merchantId: d.merchantId, courierId: d.courierId!, deliveryId: d.id, kind: "DELIVERY_FEE", amountMinor: fee, description: `Envío ${d.reference}` });
  }
  if (d.cashToCollectMinor > 0) {
    values.push({
      merchantId: d.merchantId,
      courierId: d.courierId!,
      deliveryId: d.id,
      kind: "CASH_COLLECTED",
      amountMinor: -d.cashToCollectMinor,
      description: `Efectivo cobrado ${d.reference}`,
    });
  }
  if (values.length) await tx.insert(courierMerchantEntries).values(values).onConflictDoNothing();
}

export interface CourierAccountEntryDto {
  id: string;
  kind: CourierMerchantEntryKind;
  amountMinor: number;
  description: string;
  deliveryId: string | null;
  createdAt: string;
}

const toAccountEntry = (e: typeof courierMerchantEntries.$inferSelect): CourierAccountEntryDto => ({
  id: e.id,
  kind: e.kind,
  amountMinor: e.amountMinor,
  description: e.description,
  deliveryId: e.deliveryId,
  createdAt: e.createdAt.toISOString(),
});

async function pairBalances(db: DbOrTx, where: ReturnType<typeof eq>) {
  return db
    .select({
      merchantId: courierMerchantEntries.merchantId,
      courierId: courierMerchantEntries.courierId,
      balance: sql<number>`sum(${courierMerchantEntries.amountMinor})::int`,
      lastAt: sql<Date>`max(${courierMerchantEntries.createdAt})`,
    })
    .from(courierMerchantEntries)
    .where(where)
    .groupBy(courierMerchantEntries.merchantId, courierMerchantEntries.courierId);
}

export interface MerchantCourierBalanceDto {
  courier: { id: string; name: string; phone: string; vehicle: Vehicle };
  /** Positivo: le debés al repartidor. Negativo: el repartidor te debe. */
  balanceMinor: number;
  lastEntryAt: string;
}

export async function listMerchantCourierBalances(db: Db, merchantId: string, userId: string): Promise<MerchantCourierBalanceDto[]> {
  await getMerchantAccess(db, merchantId, userId);
  const rows = await pairBalances(db, eq(courierMerchantEntries.merchantId, merchantId));
  if (rows.length === 0) return [];
  const couriers = await db.select().from(courierProfiles).where(inArray(courierProfiles.id, rows.map((r) => r.courierId)));
  const byId = new Map(couriers.map((c) => [c.id, c]));
  return rows
    .map((r) => {
      const c = byId.get(r.courierId)!;
      return {
        courier: { id: c.id, name: c.displayName, phone: c.phone, vehicle: c.vehicle },
        balanceMinor: r.balance,
        lastEntryAt: new Date(r.lastAt).toISOString(),
      };
    })
    .sort((a, b) => Math.abs(b.balanceMinor) - Math.abs(a.balanceMinor));
}

export async function getMerchantCourierAccount(db: Db, merchantId: string, courierId: string, userId: string) {
  await getMerchantAccess(db, merchantId, userId);
  const entries = await db
    .select()
    .from(courierMerchantEntries)
    .where(and(eq(courierMerchantEntries.merchantId, merchantId), eq(courierMerchantEntries.courierId, courierId)))
    .orderBy(desc(courierMerchantEntries.createdAt))
    .limit(200);
  if (entries.length === 0) throw notFound("Cuenta con el repartidor");
  const [c] = await db.select().from(courierProfiles).where(eq(courierProfiles.id, courierId));
  const [total] = await pairBalances(db, and(eq(courierMerchantEntries.merchantId, merchantId), eq(courierMerchantEntries.courierId, courierId))!);
  return {
    courier: { id: c!.id, name: c!.displayName, phone: c!.phone, vehicle: c!.vehicle },
    balanceMinor: total?.balance ?? 0,
    entries: entries.map(toAccountEntry),
  };
}

/**
 * El comercio registra un pago: le pagó al repartidor (TO_COURIER, baja lo que le debe) o el
 * repartidor le rindió efectivo (FROM_COURIER). Solo con repartidores con los que ya trabajó.
 */
export async function recordCourierPayment(
  db: Db,
  merchantId: string,
  courierId: string,
  input: { direction: "TO_COURIER" | "FROM_COURIER"; amountMinor: number; note?: string | null | undefined; expectedBalanceMinor?: number | undefined },
  actor: Actor,
) {
  await getMerchantAccess(db, merchantId, actor.userId);
  await db.transaction(async (tx) => {
    await lockCourierAccount(tx, merchantId, courierId);
    const [existing] = await tx
      .select({ id: courierMerchantEntries.id })
      .from(courierMerchantEntries)
      .where(and(eq(courierMerchantEntries.merchantId, merchantId), eq(courierMerchantEntries.courierId, courierId)))
      .limit(1);
    if (!existing) throw notFound("Cuenta con el repartidor");
    const pair = and(eq(courierMerchantEntries.merchantId, merchantId), eq(courierMerchantEntries.courierId, courierId))!;
    const before = (await pairBalances(tx, pair))[0]?.balance ?? 0;
    if (input.expectedBalanceMinor !== undefined && input.expectedBalanceMinor !== before) {
      throw conflict("La cuenta cambió mientras tanto. Fijate si el pago ya está anotado antes de registrarlo de nuevo.", {
        reason: "BALANCE_CHANGED",
        balanceMinor: before,
      });
    }
    const signed = await insertPayment(tx, merchantId, courierId, input, actor);
    if (settlesAccount(before, before + signed)) {
      for (const listener of settledListeners) await listener(tx, { merchantId, courierId, actor });
    }
  });
  return getMerchantCourierAccount(db, merchantId, courierId, actor.userId);
}

/** El efectivo que cobró un repartidor al entregar cada pedido, por pedido (ADR 0118). */
export async function deliveredCash(
  tx: DbOrTx,
  orderIds: string[],
): Promise<Map<string, { courierId: string; cashMinor: number }>> {
  if (orderIds.length === 0) return new Map();
  const rows = await tx
    .select({ orderId: deliveries.orderId, courierId: deliveries.courierId, cashMinor: deliveries.cashToCollectMinor })
    .from(deliveries)
    .where(and(inArray(deliveries.orderId, orderIds), eq(deliveries.status, DeliveryStatus.DELIVERED), gt(deliveries.cashToCollectMinor, 0)));
  return new Map(rows.map((r) => [r.orderId!, { courierId: r.courierId!, cashMinor: r.cashMinor }]));
}

/** Un repartidor lo tiene asignado y cobra el efectivo al entregarlo: todavía no lo puede tener el comercio. */
export async function courierWillCollect(tx: DbOrTx, orderId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: deliveries.id })
    .from(deliveries)
    .where(and(eq(deliveries.orderId, orderId), inArray(deliveries.status, [...ACTIVE_COURIER_STATUSES]), gt(deliveries.cashToCollectMinor, 0)))
    .limit(1);
  return row !== undefined;
}

/** Asiento del efectivo que el repartidor le entregó al comercio por unos pedidos. */
export async function recordCashReceived(
  tx: Tx,
  input: { merchantId: string; courierId: string; amountMinor: number; codes: string[] },
  actor: Actor,
): Promise<void> {
  // No entregó nada: lo que cobró sigue en su cuenta como deuda.
  if (input.amountMinor === 0) return;
  await insertPayment(tx, input.merchantId, input.courierId, { direction: "FROM_COURIER", amountMinor: input.amountMinor, note: input.codes.join(", ") }, actor);
}

/** Registra el pago, le avisa al repartidor y devuelve el monto con el signo de la cuenta. */
async function insertPayment(
  tx: Tx,
  merchantId: string,
  courierId: string,
  input: { direction: "TO_COURIER" | "FROM_COURIER"; amountMinor: number; note?: string | null | undefined },
  actor: Actor,
): Promise<number> {
  const note = input.note?.trim();
  const description =
    (input.direction === "TO_COURIER" ? "Pago al repartidor" : "Efectivo rendido por el repartidor") + (note ? ` · ${note}` : "");
  const amountMinor = input.direction === "TO_COURIER" ? -input.amountMinor : input.amountMinor;
  const [row] = await tx
    .insert(courierMerchantEntries)
    .values({ merchantId, courierId, kind: "PAYMENT", amountMinor, description, createdBy: actor.userId })
    .returning({ id: courierMerchantEntries.id });
  const names = await getMerchantNames(tx, [merchantId]);
  const merchantName = names.get(merchantId) ?? "El comercio";
  await notifyCourier(tx, { merchantId, orderId: null }, courierId, {
    title: input.direction === "TO_COURIER" ? `${merchantName} te pagó ${formatARS(input.amountMinor)}` : `Rendiste ${formatARS(input.amountMinor)}`,
    body:
      input.direction === "TO_COURIER"
        ? "Lo registró en tu cuenta con el comercio. Si no te llegó, hablalo con ellos."
        : `${merchantName} registró que le entregaste ese efectivo.`,
    url: "/profile",
    tag: `account-${merchantId}-${row!.id}`,
  });
  await recordAudit(tx, actor, {
    action: "courier_account.payment",
    entityType: "merchant",
    entityId: merchantId,
    after: { entryId: row!.id, courierId, direction: input.direction, amountMinor: input.amountMinor },
  });
  return amountMinor;
}

export interface CourierBalanceDto {
  merchant: { id: string; name: string };
  /** Positivo: el comercio te debe. Negativo: le debés al comercio (efectivo cobrado). */
  balanceMinor: number;
  entries: CourierAccountEntryDto[];
}

/** Saldos del repartidor con cada comercio, con los últimos movimientos. */
export async function listCourierBalances(db: Db, userId: string): Promise<CourierBalanceDto[]> {
  const courier = await myCourier(db, userId);
  const rows = await pairBalances(db, eq(courierMerchantEntries.courierId, courier.id));
  if (rows.length === 0) return [];
  const [names, entries] = await Promise.all([
    getMerchantNames(db, rows.map((r) => r.merchantId)),
    db
      .select()
      .from(courierMerchantEntries)
      .where(eq(courierMerchantEntries.courierId, courier.id))
      .orderBy(desc(courierMerchantEntries.createdAt))
      .limit(200),
  ]);
  return rows.map((r) => ({
    merchant: { id: r.merchantId, name: names.get(r.merchantId) ?? "—" },
    balanceMinor: r.balance,
    entries: entries.filter((e) => e.merchantId === r.merchantId).slice(0, 20).map(toAccountEntry),
  }));
}

export interface CourierEarningsPeriod {
  delivered: number;
  failed: number;
  /** Tarifas y propinas de lo entregado. Es lo generado: el pago lo hace cada comercio. */
  earnedMinor: number;
  tipsMinor: number;
}
export type CourierEarningsDto = Record<"today" | "thisWeek" | "lastWeek" | "thisMonth", CourierEarningsPeriod>;

/** Lo que generó el repartidor (ADR 0084), con los días de su ciudad. La semana empieza el lunes. */
export async function getCourierEarnings(db: Db, userId: string, now = new Date()): Promise<CourierEarningsDto> {
  const courier = await myCourier(db, userId);
  const [city] = await db.select({ timezone: cities.timezone }).from(cities).where(eq(cities.id, courier.cityId));
  const at = sql`timezone(${city!.timezone}::text, coalesce(${deliveries.deliveredAt}, ${deliveries.updatedAt}))`;
  /** Comienzo del día, la semana o el mes de ahora, en la hora de la ciudad. */
  const start = (unit: "day" | "week" | "month") => sql`date_trunc(${sql.raw(`'${unit}'`)}, timezone(${city!.timezone}::text, ${now.toISOString()}::timestamptz))`;
  const period = (since: SQL, until: SQL) => {
    const inside = sql`${at} >= ${since} and ${at} < ${until}`;
    const delivered = sql`${inside} and ${eq(deliveries.status, DeliveryStatus.DELIVERED)}`;
    return {
      delivered: sql<number>`(count(*) filter (where ${delivered}))::int`,
      failed: sql<number>`(count(*) filter (where ${inside} and ${eq(deliveries.status, DeliveryStatus.DELIVERY_FAILED)}))::int`,
      earnedMinor: sql<number>`coalesce(sum(${deliveries.courierFeeMinor} + ${deliveries.tipMinor}) filter (where ${delivered}), 0)::int`,
      tipsMinor: sql<number>`coalesce(sum(${deliveries.tipMinor}) filter (where ${delivered}), 0)::int`,
    };
  };
  const lastWeek = sql`${start("week")} - interval '7 days'`;
  const [row] = await db
    .select({
      today: period(start("day"), sql`${start("day")} + interval '1 day'`),
      thisWeek: period(start("week"), sql`${start("week")} + interval '7 days'`),
      lastWeek: period(lastWeek, start("week")),
      thisMonth: period(start("month"), sql`${start("month")} + interval '1 month'`),
    })
    .from(deliveries)
    .where(
      and(
        eq(deliveries.courierId, courier.id),
        inArray(deliveries.status, [DeliveryStatus.DELIVERED, DeliveryStatus.DELIVERY_FAILED]),
        sql`${at} >= least(${lastWeek}, ${start("month")})`,
      ),
    );
  return row!;
}

// ---------------------------------------------------------------------------
// Vencimiento de ofertas y administración
// ---------------------------------------------------------------------------

/** Pasa a OFFER_EXPIRED las ofertas vencidas sin aceptar. Seguro con varias instancias. */
export async function expireOffers(db: Db, now = new Date(), batchSize = 50): Promise<number> {
  return db.transaction(async (tx) => {
    const due = await tx
      .select()
      .from(deliveries)
      .where(and(eq(deliveries.status, DeliveryStatus.OFFERED), lte(deliveries.offerExpiresAt, now)))
      .limit(batchSize)
      .for("update", { skipLocked: true });
    for (const row of due) {
      await changeStatus(tx, row, DeliveryStatus.OFFER_EXPIRED, { type: "SYSTEM", userId: null, reason: "Nadie aceptó a tiempo" });
    }
    return due.length;
  });
}

export interface AdminCourierDto extends CourierDto {
  userId: string;
  lastSeenAt: string | null;
}

export async function listCouriersForAdmin(db: Db, status?: CourierStatus): Promise<AdminCourierDto[]> {
  const rows = await db
    .select()
    .from(courierProfiles)
    .where(and(isNotNull(courierProfiles.userId), status ? eq(courierProfiles.status, status) : undefined))
    // En revisión primero, el más antiguo arriba (cola). El resto: lo más reciente primero.
    .orderBy(
      sql`case when ${courierProfiles.status} = 'PENDING_REVIEW' then 0 else 1 end`,
      sql`case when ${courierProfiles.status} = 'PENDING_REVIEW' then ${courierProfiles.createdAt} end asc`,
      desc(courierProfiles.createdAt),
    );
  return rows.map((c) => ({ ...toCourierDto(c), userId: c.userId!, lastSeenAt: c.lastSeenAt?.toISOString() ?? null }));
}

/** Entregas de cada repartidor: en total, en los últimos 30 días y la última. */
export async function courierActivityForAdmin(db: Db, now = new Date()) {
  const since = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const rows = await db
    .select({
      courierId: deliveries.courierId,
      total: sql<number>`count(*)`.mapWith(Number),
      recent: sql<number>`count(*) filter (where ${deliveries.deliveredAt} >= ${since}::timestamptz)`.mapWith(Number),
      last: max(deliveries.deliveredAt),
    })
    .from(deliveries)
    .where(and(eq(deliveries.status, "DELIVERED"), isNotNull(deliveries.courierId)))
    .groupBy(deliveries.courierId);
  return new Map(rows.map((r) => [r.courierId, { deliveries: r.total, deliveries30d: r.recent, lastDeliveryAt: r.last?.toISOString() ?? null }]));
}

/** Aprobar, rechazar o suspender (con motivo). Suspender lo saca de disponible. */
export async function reviewCourier(
  db: Db,
  courierId: string,
  to: "APPROVED" | "REJECTED" | "SUSPENDED",
  reason: string | null,
  actor: Actor,
): Promise<AdminCourierDto> {
  if (to !== "APPROVED" && !reason?.trim()) throw badRequest("Indicá el motivo", { field: "reason" });
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(courierProfiles).where(eq(courierProfiles.id, courierId)).for("update");
    if (!current?.userId) throw notFound("Repartidor");
    await tx
      .update(courierProfiles)
      .set({ status: to, statusReason: to === "APPROVED" ? null : reason!.trim(), ...(to !== "APPROVED" && { available: false }) })
      .where(eq(courierProfiles.id, courierId));
    await recordAudit(tx, actor, {
      action: `courier.${to.toLowerCase()}`,
      entityType: "courier",
      entityId: courierId,
      before: { status: current.status },
      after: { status: to, reason },
    });
  });
  const [row] = await db.select().from(courierProfiles).where(eq(courierProfiles.id, courierId));
  return { ...toCourierDto(row!), userId: row!.userId!, lastSeenAt: row!.lastSeenAt?.toISOString() ?? null };
}

/** Cuenta del cliente borrada: los repartos de sus pedidos pierden nombre, teléfono y dirección. */
export async function anonymizeDeliveriesForOrders(tx: DbOrTx, orderIds: string[], placeholders: { name: string; address: string }): Promise<void> {
  if (orderIds.length === 0) return;
  await tx
    .update(deliveries)
    .set({
      recipientName: placeholders.name,
      recipientPhone: "",
      dropoffAddress: placeholders.address,
      dropoffNotes: null,
      dropoffLat: null,
      dropoffLng: null,
    })
    .where(inArray(deliveries.orderId, orderIds));
}

/**
 * El repartidor elimina su cuenta (ADR 0078). El perfil queda sin datos ni usuario, para que los
 * envíos y las cuentas de los comercios sigan cerrando. Devuelve su id, o null si no tenía perfil.
 */
export async function anonymizeCourier(tx: Tx, userId: string): Promise<string | null> {
  const [courier] = await tx.select().from(courierProfiles).where(eq(courierProfiles.userId, userId)).for("update");
  if (!courier) return null;
  const [active] = await tx
    .select({ id: deliveries.id })
    .from(deliveries)
    .where(and(eq(deliveries.courierId, courier.id), inArray(deliveries.status, [...ACTIVE_COURIER_STATUSES])))
    .limit(1);
  if (active) throw conflict("Tenés un envío en curso. Cuando termine, vas a poder eliminar tu cuenta.", { reason: "ACTIVE_DELIVERIES" });
  const balances = await pairBalances(tx, eq(courierMerchantEntries.courierId, courier.id));
  if (balances.some((b) => b.balance < 0)) {
    throw conflict("Le debés efectivo a un comercio. Cuando registre tu pago, vas a poder eliminar tu cuenta.", { reason: "OWES_MERCHANT" });
  }
  await tx
    .update(courierProfiles)
    .set({ userId: null, displayName: "Repartidor eliminado", phone: "", available: false, status: CourierStatus.SUSPENDED, statusReason: "Cuenta eliminada" })
    .where(eq(courierProfiles.id, courier.id));
  await tx.delete(courierLocations).where(eq(courierLocations.courierId, courier.id));
  await tx.delete(merchantCouriers).where(eq(merchantCouriers.courierId, courier.id));
  return courier.id;
}

/** Si el usuario es repartidor (tiene perfil, aprobado o no). */
export async function hasCourierProfile(db: DbOrTx, userId: string): Promise<boolean> {
  const [row] = await db.select({ id: courierProfiles.id }).from(courierProfiles).where(eq(courierProfiles.userId, userId)).limit(1);
  return Boolean(row);
}

/**
 * De estos pedidos, los que un repartidor retiró o entregó (control de fugas, ADR 0038): un pedido
 * cancelado por el comercio que igual salió con repartidor es sospechoso.
 */
export async function orderIdsPickedUpByCourier(db: DbOrTx, orderIds: string[]): Promise<Set<string>> {
  if (orderIds.length === 0) return new Set();
  const rows = await db
    .select({ orderId: deliveries.orderId })
    .from(deliveries)
    .innerJoin(deliveryEvents, eq(deliveryEvents.deliveryId, deliveries.id))
    .where(
      and(
        inArray(deliveries.orderId, orderIds),
        inArray(deliveryEvents.toStatus, [DeliveryStatus.PICKED_UP, DeliveryStatus.DELIVERED]),
      ),
    );
  return new Set(rows.map((r) => r.orderId!).filter(Boolean));
}

// ---------------------------------------------------------------------------
// Calificaciones del reparto (ADR 0044): los datos que necesita el módulo `ratings`
// ---------------------------------------------------------------------------

export interface DeliveryRatingFacts {
  id: string;
  orderId: string | null;
  merchantId: string;
  courierId: string | null;
  reference: string;
  status: DeliveryStatus;
  pickedUpAt: Date | null;
  deliveredAt: Date | null;
  updatedAt: Date;
}

/** Repartos por id o por pedido (los cancelados no cuentan: no hubo reparto). */
export async function deliveryRatingFacts(db: DbOrTx, by: { ids: string[] } | { orderIds: string[] }): Promise<DeliveryRatingFacts[]> {
  const list = "ids" in by ? by.ids : by.orderIds;
  if (list.length === 0) return [];
  return db
    .select({
      id: deliveries.id,
      orderId: deliveries.orderId,
      merchantId: deliveries.merchantId,
      courierId: deliveries.courierId,
      reference: deliveries.reference,
      status: deliveries.status,
      pickedUpAt: deliveries.pickedUpAt,
      deliveredAt: deliveries.deliveredAt,
      updatedAt: deliveries.updatedAt,
    })
    .from(deliveries)
    .where(
      and(
        "ids" in by ? inArray(deliveries.id, list) : inArray(deliveries.orderId, list),
        notInArray(deliveries.status, [DeliveryStatus.CANCELLED]),
      ),
    );
}

/** Id del perfil de repartidor del usuario (404 si no tiene). */
export const getMyCourierId = async (db: DbOrTx, userId: string): Promise<string> => (await myCourier(db, userId)).id;

// ---------------------------------------------------------------------------
// Repartidores del comercio (ADR 0052)
// ---------------------------------------------------------------------------

export interface MerchantCourierDto {
  id: string;
  name: string;
  phone: string;
  vehicle: Vehicle;
  /** Puso «Disponible» en la app. */
  available: boolean;
  addedAt: string;
}

/** Los repartidores del equipo: ven primero las ofertas del comercio, durante 90 segundos. */
export async function listMerchantCouriers(db: Db, merchantId: string, userId: string): Promise<MerchantCourierDto[]> {
  await getMerchantAccess(db, merchantId, userId);
  const rows = await db
    .select({ c: courierProfiles, addedAt: merchantCouriers.createdAt })
    .from(merchantCouriers)
    .innerJoin(courierProfiles, eq(courierProfiles.id, merchantCouriers.courierId))
    .where(eq(merchantCouriers.merchantId, merchantId))
    .orderBy(asc(courierProfiles.displayName));
  return rows.map(({ c, addedAt }) => ({
    id: c.id,
    name: c.displayName,
    phone: c.phone,
    vehicle: c.vehicle,
    available: c.status === CourierStatus.APPROVED && c.available,
    addedAt: addedAt.toISOString(),
  }));
}

/**
 * Suma un repartidor al equipo por su teléfono. Tiene que estar aprobado y trabajar en una ciudad
 * donde el comercio tiene local. Solo el dueño.
 */
export async function addMerchantCourier(db: Db, merchantId: string, phone: string, actor: Actor): Promise<MerchantCourierDto[]> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  // Cada uno lo escribe a su manera (+54 9, 0, 15): se comparan los 10 dígitos de los dos lados.
  const keys = argentinePhoneKeys(phone);
  if (keys.length === 0) throw badRequest("Escribí el teléfono completo, con la característica.", { reason: "INVALID_PHONE" });
  const cityIds = (await db.selectDistinct({ id: branches.cityId }).from(branches).where(eq(branches.merchantId, merchantId))).map((r) => r.id);
  const nearby =
    cityIds.length === 0
      ? []
      : await db
          .select({ id: courierProfiles.id, phone: courierProfiles.phone })
          .from(courierProfiles)
          .where(and(eq(courierProfiles.status, CourierStatus.APPROVED), inArray(courierProfiles.cityId, cityIds)));
  const candidates = nearby.filter((c) => argentinePhoneKeys(c.phone).some((k) => keys.includes(k)));
  if (candidates.length !== 1) {
    throw new AppError(
      404,
      ErrorCode.NOT_FOUND,
      candidates.length === 0
        ? "No hay un repartidor aprobado con ese teléfono en tu ciudad. Pedile que se registre en la app de repartidores."
        : "Hay más de un repartidor con ese teléfono: escribilo completo, con la característica.",
    );
  }
  const courier = candidates[0]!;
  await db.transaction(async (tx) => {
    const [added] = await tx
      .insert(merchantCouriers)
      .values({ merchantId, courierId: courier.id, createdBy: actor.userId })
      .onConflictDoNothing()
      .returning();
    if (added) {
      await recordAudit(tx, actor, { action: "merchant_courier.add", entityType: "merchant", entityId: merchantId, after: { courierId: courier.id } });
    }
  });
  return listMerchantCouriers(db, merchantId, actor.userId);
}

export async function removeMerchantCourier(db: Db, merchantId: string, courierId: string, actor: Actor): Promise<MerchantCourierDto[]> {
  await getMerchantAccess(db, merchantId, actor.userId, { owner: true });
  await db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(merchantCouriers)
      .where(and(eq(merchantCouriers.merchantId, merchantId), eq(merchantCouriers.courierId, courierId)))
      .returning();
    if (removed) {
      await recordAudit(tx, actor, { action: "merchant_courier.remove", entityType: "merchant", entityId: merchantId, before: { courierId } });
    }
  });
  return listMerchantCouriers(db, merchantId, actor.userId);
}

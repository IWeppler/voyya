import { type BranchCalendar, formatARS, type MerchantAlertTopic, merchantAlertTopic, OrderStatus, unansweredReminders, urgentReminders } from "@pedilo/domain";
import { and, asc, eq, gt, inArray, lte, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { forEachConcurrent } from "../../lib/for-each-concurrent";
import { groupBy } from "../../lib/group-by";
import { publishLive } from "../../lib/live-events";
import { getMerchantAccess } from "../merchants/service";
import { orders } from "../orders/schema";
import {
  adminPushSubscriptions,
  courierPushTokens,
  customerPushTokens,
  NotificationAudience,
  NotificationKind,
  notificationOutbox,
  type NotificationOutboxRow,
  OutboxStatus,
  type PushPayload,
  type PushSubscriptionRow,
  pushSubscriptions,
  pushTickets,
} from "./schema";

/**
 * Avisos al comercio por Web Push (ADR 0009). Los hechos dejan un registro en la outbox dentro de
 * su transacción; `processOutbox` los envía después, con reintentos.
 */

// ---------------------------------------------------------------------------
// Envío (inyectable para tests)
// ---------------------------------------------------------------------------

export type PushResult = { ok: true; ticketId?: string } | { ok: false; gone: boolean; error: string };

export interface PushSender {
  send(subscription: Pick<PushSubscriptionRow, "endpoint" | "p256dh" | "auth">, payload: PushPayload): Promise<PushResult>;
}

/** Push a los celulares del cliente y de los repartidores (Expo Push, ADR 0020/0025). */
export interface ExpoPushSender {
  send(expoToken: string, payload: PushPayload): Promise<PushResult>;
}

// ---------------------------------------------------------------------------
// Encolar
// ---------------------------------------------------------------------------

/** Pedido nuevo → aviso al comercio. Llamar dentro de la transacción que crea el pedido. */
export async function enqueueOrderPlaced(
  tx: DbOrTx,
  order: {
    id: string;
    code: string;
    merchantId: string;
    customerName: string;
    /** Para la alerta al admin (ADR 0060). */
    merchantName?: string;
    fulfillmentType: "PICKUP" | "DELIVERY";
    totalMinor: number;
    scheduledFor?: Date | null;
    calendar: BranchCalendar;
    acceptDeadlineAt: Date | null;
  },
  now = new Date(),
): Promise<void> {
  const when = order.scheduledFor
    ? ` · Programado ${new Intl.DateTimeFormat("es-AR", {
        timeZone: order.calendar.timeZone,
        weekday: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(order.scheduledFor)}`
    : "";
  await tx.insert(notificationOutbox).values({
    kind: NotificationKind.ORDER_PLACED,
    merchantId: order.merchantId,
    orderId: order.id,
    payload: {
      title: `Pedido nuevo · ${order.code}`,
      body: `${order.customerName} · ${order.fulfillmentType === "PICKUP" ? "Retiro" : "Envío"} · ${formatARS(order.totalMinor)}${when}`,
      url: `/m/${order.merchantId}/orders`,
      tag: `order-${order.id}`,
      ...(order.acceptDeadlineAt && { expiresAt: order.acceptDeadlineAt.toISOString() }),
    },
  });
  // Alerta al admin a los 3 minutos (ADR 0060). Se descarta al mandarse si el comercio ya lo vio.
  await tx.insert(notificationOutbox).values({
    kind: NotificationKind.ORDER_UNSEEN,
    audience: NotificationAudience.ADMIN,
    merchantId: order.merchantId,
    orderId: order.id,
    nextAttemptAt: new Date(Date.now() + UNSEEN_ALERT_MS),
    payload: {
      title: `Pedido sin ver · ${order.code}`,
      body: `${order.merchantName ?? "El comercio"} no lo vio en 3 minutos · ${formatARS(order.totalMinor)}. Llamalo.`,
      url: "/live",
      tag: `unseen-${order.id}`,
    },
  });
  // Mientras no lo respondan, se insiste (ADR 0122 y 0143). Responderlo los descarta.
  if (order.acceptDeadlineAt) {
    const deadline = order.acceptDeadlineAt;
    const reminders = order.scheduledFor ? unansweredReminders(now, deadline, order.calendar) : urgentReminders(now, deadline);
    if (reminders.length) {
      await tx.insert(notificationOutbox).values(
        reminders.map((at) => ({
          kind: NotificationKind.ORDER_UNANSWERED,
          merchantId: order.merchantId,
          orderId: order.id,
          nextAttemptAt: at,
          payload: {
            title: `${order.customerName} espera tu respuesta · ${order.code}`,
            body: order.scheduledFor
              ? `¿Lo podés hacer?${when}. Aceptalo o rechazalo cuanto antes.`
              : `${formatARS(order.totalMinor)}. Te quedan ${Math.round((deadline.getTime() - at.getTime()) / 60_000)} minutos para aceptarlo.`,
            url: `/m/${order.merchantId}/orders`,
            tag: unansweredTag(order.id),
            topic: order.id.replaceAll("-", ""),
            expiresAt: deadline.toISOString(),
          },
        })),
      );
    }
  }
  await publishLive(tx, { topic: `merchant:${order.merchantId}`, event: { type: "orders", orderId: order.id } });
}

/** Tag de los avisos de «sin responder»: sirve para descartarlos cuando el pedido avanza. */
export const unansweredTag = (orderId: string) => `unanswered-${orderId}`;

/** Pasado este tiempo sin que el comercio vea el pedido, se avisa al admin (ADR 0060). */
export const UNSEEN_ALERT_MS = 3 * 60 * 1000;

// ---------------------------------------------------------------------------
// Suscripciones del comercio
// ---------------------------------------------------------------------------

export interface SubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Registra (o actualiza) el navegador del usuario para recibir avisos de este comercio. */
export async function subscribe(db: Db, merchantId: string, userId: string, input: SubscriptionInput, userAgent: string | null) {
  await getMerchantAccess(db, merchantId, userId);
  await db
    .insert(pushSubscriptions)
    .values({ merchantId, userId, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth, userAgent })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { merchantId, userId, p256dh: input.keys.p256dh, auth: input.keys.auth, userAgent },
    });
}

/** Temas apagados en este dispositivo (ADR 0070). null = el dispositivo no está registrado en el comercio. */
export async function getMutedTopics(db: Db, merchantId: string, userId: string, endpoint: string): Promise<MerchantAlertTopic[] | null> {
  await getMerchantAccess(db, merchantId, userId);
  const [row] = await db
    .select({ mutedTopics: pushSubscriptions.mutedTopics })
    .from(pushSubscriptions)
    .where(and(eq(pushSubscriptions.merchantId, merchantId), eq(pushSubscriptions.endpoint, endpoint)));
  return row ? (row.mutedTopics as MerchantAlertTopic[]) : null;
}

/** Guarda qué temas no quiere recibir este dispositivo. false = no está registrado en el comercio. */
export async function setMutedTopics(db: Db, merchantId: string, userId: string, endpoint: string, muted: MerchantAlertTopic[]): Promise<boolean> {
  await getMerchantAccess(db, merchantId, userId);
  const rows = await db
    .update(pushSubscriptions)
    .set({ mutedTopics: [...new Set(muted)], updatedAt: new Date() })
    .where(and(eq(pushSubscriptions.merchantId, merchantId), eq(pushSubscriptions.endpoint, endpoint)))
    .returning({ id: pushSubscriptions.id });
  return rows.length > 0;
}

export async function unsubscribe(db: Db, merchantId: string, userId: string, endpoint: string) {
  await getMerchantAccess(db, merchantId, userId);
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.merchantId, merchantId), eq(pushSubscriptions.endpoint, endpoint)));
}

/** Registra (o actualiza) el navegador de un admin para recibir las alertas (ADR 0060). */
export async function subscribeAdmin(db: Db, userId: string, input: SubscriptionInput, userAgent: string | null) {
  await db
    .insert(adminPushSubscriptions)
    .values({ userId, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth, userAgent })
    .onConflictDoUpdate({
      target: adminPushSubscriptions.endpoint,
      set: { userId, p256dh: input.keys.p256dh, auth: input.keys.auth, userAgent },
    });
}

export async function unsubscribeAdmin(db: Db, endpoint: string) {
  await db.delete(adminPushSubscriptions).where(eq(adminPushSubscriptions.endpoint, endpoint));
}

/** Aviso de prueba a los navegadores del admin. */
export async function enqueueAdminTest(db: Db) {
  await db.insert(notificationOutbox).values({
    kind: NotificationKind.TEST,
    audience: NotificationAudience.ADMIN,
    payload: { title: "Aviso de prueba", body: "Así te van a llegar las alertas de Voyya.", url: "/live", tag: "admin-test" },
  });
}

/** Aviso de prueba a los dispositivos del comercio (botón «Probar» del panel). */
/** Aviso genérico (reclamos, ADR 0020). Llamar dentro de la transacción del hecho. */
export async function enqueueNotification(
  tx: DbOrTx,
  n: {
    kind: NotificationKind;
    audience: NotificationAudience;
    merchantId: string;
    orderId: string;
    payload: PushPayload;
    /** Mandarlo recién a esta hora (por defecto, ya). */
    sendAt?: Date;
  },
): Promise<void> {
  const { sendAt, ...row } = n;
  await tx.insert(notificationOutbox).values({ ...row, ...(sendAt && { nextAttemptAt: sendAt }) });
  // Lo que merece un aviso también refresca en vivo a quien tiene la pantalla abierta (ADR 0059).
  // El chat avisa solo, y los avisos programados no son una novedad todavía.
  if (n.kind !== NotificationKind.CHAT_MESSAGE && !sendAt) {
    await publishLive(
      tx,
      n.audience === NotificationAudience.MERCHANT
        ? { topic: `merchant:${n.merchantId}`, event: { type: "orders", orderId: n.orderId } }
        : { topic: `order:${n.orderId}`, event: { type: "order", orderId: n.orderId } },
    );
  }
}

/** Alerta a los navegadores del admin. Con `orderId` y `merchantId` si es de un pedido. */
export async function enqueueAdminAlert(
  tx: DbOrTx,
  n: { kind: "REFUND_BLOCKED" | "PAYMENT_REVERSED" | "PUSH_FAILING" | "AGE_CHECK_REFUSED"; merchantId?: string; orderId?: string; payload: PushPayload },
): Promise<void> {
  await tx.insert(notificationOutbox).values({ ...n, audience: NotificationAudience.ADMIN });
}

/** Aviso sobre la publicidad de un comercio (ADR 0105), para el admin o para el comercio. En la transacción del hecho. */
export async function enqueueAdNotification(
  tx: DbOrTx,
  n: { kind: "AD_REVIEW" | "AD_PUBLISHED" | "AD_UPDATE"; merchantId: string; payload: PushPayload },
): Promise<void> {
  const audience = n.kind === NotificationKind.AD_UPDATE ? NotificationAudience.MERCHANT : NotificationAudience.ADMIN;
  // El mismo hecho puede avisar a los dos: cada uno reemplaza solo los suyos.
  const payload = audience === NotificationAudience.ADMIN ? { ...n.payload, tag: `admin-${n.payload.tag}` } : n.payload;
  await skipPendingNotifications(tx, payload.tag, "Hay un aviso más nuevo");
  await tx.insert(notificationOutbox).values({ ...n, payload, audience });
}

/**
 * Aviso a los navegadores del comercio sobre un envío, que puede no tener pedido (ADR 0067).
 * Reemplaza al aviso pendiente con el mismo tag. El tablero ya se refresca con el cambio del reparto.
 */
export async function enqueueMerchantDeliveryNotification(
  tx: DbOrTx,
  n: { kind: NotificationKind; merchantId: string; orderId: string | null; payload: PushPayload },
): Promise<void> {
  await skipPendingNotifications(tx, n.payload.tag, "Hay un aviso más nuevo");
  await tx.insert(notificationOutbox).values({ ...n, audience: NotificationAudience.MERCHANT });
}

/**
 * Oferta de reparto → aviso a cada repartidor que puede tomarla (ADR 0025). Quién puede tomarla lo
 * decide `deliveries`; acá solo se encola, una fila por repartidor, en la transacción de la oferta.
 */
export async function enqueueCourierNotifications(
  tx: DbOrTx,
  n: {
    kind: NotificationKind;
    merchantId: string;
    orderId: string | null;
    courierIds: string[];
    payload: PushPayload;
    /** Mandarlo recién a esta hora (por defecto, ya). */
    sendAt?: Date;
  },
): Promise<void> {
  if (n.courierIds.length === 0) return;
  if (n.kind !== NotificationKind.CHAT_MESSAGE && !n.sendAt) {
    const type = n.kind === NotificationKind.DELIVERY_OFFERED ? ("offers" as const) : ("deliveries" as const);
    await publishLive(tx, ...n.courierIds.map((id) => ({ topic: `courier:${id}` as const, event: { type } })));
  }
  await tx.insert(notificationOutbox).values(
    n.courierIds.map((courierId) => ({
      kind: n.kind,
      audience: NotificationAudience.COURIER,
      merchantId: n.merchantId,
      orderId: n.orderId,
      courierId,
      payload: n.payload,
      ...(n.sendAt && { nextAttemptAt: n.sendAt }),
    })),
  );
}

/**
 * Descarta los avisos todavía sin mandar con este tag (p. ej. la oferta ya la tomó alguien o
 * venció): un reintento tardío no tiene que despertar a nadie por algo que ya no está.
 */
export async function skipPendingNotifications(tx: DbOrTx, tag: string, reason: string): Promise<void> {
  await tx
    .update(notificationOutbox)
    .set({ status: OutboxStatus.SKIPPED, lastError: reason })
    .where(and(eq(notificationOutbox.status, OutboxStatus.PENDING), sql`${notificationOutbox.payload}->>'tag' = ${tag}`));
}

/**
 * Adelanta los avisos todavía sin mandar con este tag (p. ej. terminó antes la prioridad de los
 * repartidores del comercio, ADR 0052): salen en la próxima vuelta del worker.
 */
export async function releasePendingNotifications(tx: DbOrTx, tag: string, now = new Date()): Promise<void> {
  await tx
    .update(notificationOutbox)
    .set({ nextAttemptAt: now })
    .where(
      and(
        eq(notificationOutbox.status, OutboxStatus.PENDING),
        sql`${notificationOutbox.payload}->>'tag' = ${tag}`,
        gt(notificationOutbox.nextAttemptAt, now),
      ),
    );
}

/** El repartidor registra su celular (Expo Push). Si el token era de otro repartidor, pasa a ser suyo. */
export async function saveCourierPushToken(db: DbOrTx, courierId: string, expoToken: string): Promise<void> {
  await db
    .insert(courierPushTokens)
    .values({ courierId, expoToken })
    .onConflictDoUpdate({ target: courierPushTokens.expoToken, set: { courierId } });
}

/** Al cerrar sesión: este celular deja de recibir avisos del repartidor. */
/** El repartidor eliminó su cuenta: ningún celular recibe más avisos suyos. */
export async function forgetCourierPushTokens(tx: DbOrTx, courierId: string): Promise<void> {
  await tx.delete(courierPushTokens).where(eq(courierPushTokens.courierId, courierId));
}

export async function removeCourierPushToken(db: DbOrTx, courierId: string, expoToken: string): Promise<void> {
  await db.delete(courierPushTokens).where(and(eq(courierPushTokens.courierId, courierId), eq(courierPushTokens.expoToken, expoToken)));
}

/** El cliente registra su celular para recibir avisos de un pedido (Expo Push). Idempotente. */
export async function saveCustomerPushToken(db: DbOrTx, orderId: string, expoToken: string): Promise<void> {
  await db.insert(customerPushTokens).values({ orderId, expoToken }).onConflictDoNothing();
}

export async function enqueueTest(db: Db, merchantId: string, userId: string) {
  await getMerchantAccess(db, merchantId, userId);
  await db.insert(notificationOutbox).values({
    kind: NotificationKind.TEST,
    merchantId,
    payload: { title: "Voyya: aviso de prueba", body: "Así te vamos a avisar cuando entre un pedido.", url: `/m/${merchantId}/orders`, tag: "pedilo-test" },
  });
}

// ---------------------------------------------------------------------------
// Worker
// ---------------------------------------------------------------------------

export const MAX_ATTEMPTS = 5;
/** Mientras se envía, la fila queda "tomada" este tiempo (si el proceso muere, se reintenta después). */
const LEASE_MS = 2 * 60 * 1000;
/** Avisos que se mandan a la vez. */
const SEND_CONCURRENCY = 10;
const backoffMs = (attempts: number) => Math.min(30_000 * 2 ** (attempts - 1), 15 * 60 * 1000);

/**
 * Procesa una tanda de avisos pendientes. Seguro con varias instancias: toma filas con SKIP LOCKED
 * y las "alquila" antes de hacer HTTP fuera de la transacción.
 * - Sin push configurado (sender null) o sin dispositivos → SKIPPED.
 * - Llegó a algún dispositivo → SENT. Suscripciones vencidas (404/410) se borran.
 * - Solo errores transitorios → reintento con espera creciente; tras MAX_ATTEMPTS → FAILED.
 */
export async function processOutbox(
  db: Db,
  sender: PushSender | null,
  now = new Date(),
  batchSize = 50,
  expoSender: ExpoPushSender | null = null,
): Promise<number> {
  const claimed: NotificationOutboxRow[] = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(notificationOutbox)
      .where(and(eq(notificationOutbox.status, OutboxStatus.PENDING), lte(notificationOutbox.nextAttemptAt, now)))
      .orderBy(asc(notificationOutbox.nextAttemptAt))
      .limit(batchSize)
      .for("update", { skipLocked: true });
    if (rows.length) {
      await tx
        .update(notificationOutbox)
        .set({ nextAttemptAt: new Date(now.getTime() + LEASE_MS), attempts: sql`${notificationOutbox.attempts} + 1` })
        .where(inArray(notificationOutbox.id, rows.map((r) => r.id)));
    }
    return rows;
  });

  const couriers = claimed.flatMap((r) => (r.audience === NotificationAudience.COURIER && r.courierId ? [r.courierId] : []));
  const courierTokens = groupBy(
    couriers.length ? await db.select().from(courierPushTokens).where(inArray(courierPushTokens.courierId, couriers)) : [],
    (t) => t.courierId,
  );
  const reachedCouriers: string[] = [];
  const tickets: Array<typeof pushTickets.$inferInsert> = [];

  // De a varios a la vez: una oferta avisa a todos los repartidores y el último no puede esperar a que salgan los demás.
  await forEachConcurrent(claimed, SEND_CONCURRENCY, async (row) => {
    const attempts = row.attempts + 1;
    const audience = row.audience;
    const viaExpo = audience === NotificationAudience.CUSTOMER || audience === NotificationAudience.COURIER;
    if (row.payload.expiresAt && new Date(row.payload.expiresAt) <= now) {
      await finish(db, row.id, { status: OutboxStatus.SKIPPED, lastError: "Venció antes de mandarse" });
      return;
    }
    if (row.kind === NotificationKind.ORDER_UNSEEN && !(await stillUnseen(db, row.orderId!))) {
      await finish(db, row.id, { status: OutboxStatus.SKIPPED, lastError: "El comercio ya lo vio o el pedido avanzó" });
      return;
    }
    if (viaExpo ? !expoSender : !sender) {
      await finish(db, row.id, { status: OutboxStatus.SKIPPED, lastError: viaExpo ? "Expo Push no configurado" : "Web Push no configurado (VAPID)" });
      return;
    }

    // Destinos: navegadores del comercio, o celulares del cliente que sigue el pedido o del repartidor.
    const expoTargets = (tokens: Array<{ id: string; expoToken: string }>) =>
      tokens.map((t) => ({
        id: t.id,
        send: async () => {
          const result = await expoSender!.send(t.expoToken, row.payload);
          if (result.ok && result.ticketId) tickets.push({ id: result.ticketId, expoToken: t.expoToken, checkAt: new Date(now.getTime() + RECEIPT_DELAY_MS) });
          return result;
        },
      }));
    const targets: Array<{ id: string; send: () => Promise<PushResult> }> =
      audience === NotificationAudience.CUSTOMER
        ? expoTargets(await db.select().from(customerPushTokens).where(eq(customerPushTokens.orderId, row.orderId!)))
        : audience === NotificationAudience.COURIER
          ? expoTargets(courierTokens.get(row.courierId!) ?? [])
          : audience === NotificationAudience.ADMIN
            ? (await db.select().from(adminPushSubscriptions)).map((s) => ({ id: s.id, send: () => sender!.send(s, row.payload) }))
            : (await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.merchantId, row.merchantId!)))
                // Cada dispositivo puede apagar temas (ADR 0070); la prueba llega siempre.
                .filter((s) => {
                  const topic = merchantAlertTopic(row.kind);
                  return topic === null || !s.mutedTopics.includes(topic);
                })
                .map((s) => ({ id: s.id, send: () => sender!.send(s, row.payload) }));
    if (targets.length === 0) {
      await finish(db, row.id, {
        status: OutboxStatus.SKIPPED,
        lastError:
          audience === NotificationAudience.CUSTOMER
            ? "El cliente no registró su celular"
            : audience === NotificationAudience.COURIER
              ? "El repartidor no registró su celular"
              : audience === NotificationAudience.ADMIN
                ? "Ningún admin activó los avisos"
                : "Ningún dispositivo del comercio recibe este aviso (sin registrar o con el tema apagado)",
      });
      return;
    }

    let delivered = 0;
    const gone: string[] = [];
    const errors: string[] = [];
    const results = await Promise.all(targets.map(async (target) => ({ target, result: await target.send() })));
    for (const { target, result } of results) {
      if (result.ok) {
        delivered++;
        if (audience === NotificationAudience.MERCHANT) {
          await db.update(pushSubscriptions).set({ lastSuccessAt: now }).where(eq(pushSubscriptions.id, target.id));
        } else if (audience === NotificationAudience.COURIER) {
          reachedCouriers.push(target.id);
        } else if (audience === NotificationAudience.ADMIN) {
          await db.update(adminPushSubscriptions).set({ lastSuccessAt: now }).where(eq(adminPushSubscriptions.id, target.id));
        }
      } else if (result.gone) gone.push(target.id);
      else errors.push(result.error);
    }
    if (gone.length) {
      if (audience === NotificationAudience.CUSTOMER) await db.delete(customerPushTokens).where(inArray(customerPushTokens.id, gone));
      else if (audience === NotificationAudience.COURIER) await db.delete(courierPushTokens).where(inArray(courierPushTokens.id, gone));
      else if (audience === NotificationAudience.ADMIN) await db.delete(adminPushSubscriptions).where(inArray(adminPushSubscriptions.id, gone));
      else await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, gone));
    }

    if (delivered > 0 || errors.length === 0) {
      await finish(db, row.id, {
        status: delivered > 0 ? OutboxStatus.SENT : OutboxStatus.SKIPPED,
        deliveredCount: delivered,
        sentAt: delivered > 0 ? now : null,
        lastError: errors[0] ?? (delivered === 0 ? "Todas las suscripciones estaban vencidas" : null),
      });
    } else if (attempts >= MAX_ATTEMPTS) {
      await finish(db, row.id, { status: OutboxStatus.FAILED, lastError: errors[0]! });
    } else {
      await db
        .update(notificationOutbox)
        .set({ nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)), lastError: errors[0]! })
        .where(eq(notificationOutbox.id, row.id));
    }
  });
  if (tickets.length) await db.insert(pushTickets).values(tickets).onConflictDoNothing();
  if (reachedCouriers.length) await db.update(courierPushTokens).set({ lastSuccessAt: now }).where(inArray(courierPushTokens.id, reachedCouriers));
  return claimed.length;
}

// ---------------------------------------------------------------------------
// ¿Llegaron? (ADR 0114)
// ---------------------------------------------------------------------------

/** Resultado de un aviso: `error` null = lo recibió el servicio de Android o Apple. */
export interface PushReceipt {
  error: string | null;
  message: string | null;
}
export interface ExpoReceiptReader {
  /** Los que todavía no tienen resultado no vienen en el mapa. */
  receipts(ticketIds: string[]): Promise<Map<string, PushReceipt>>;
}

/** Expo recomienda esperar 15 minutos y guarda los resultados un día. */
const RECEIPT_DELAY_MS = 15 * 60 * 1000;
const RECEIPT_RETRY_MS = 60 * 60 * 1000;
const RECEIPT_KEPT_MS = 24 * 60 * 60 * 1000;
/** Una alerta cada tanto alcanza: con la configuración mal fallan todos. */
const PUSH_FAILING_EVERY_MS = 12 * 60 * 60 * 1000;

/**
 * Pregunta a Expo si los avisos aceptados llegaron. Un celular que ya no tiene la app se olvida;
 * cualquier otro error (credenciales de Android o Apple, por ejemplo) se registra y avisa al admin.
 */
export async function processPushReceipts(
  db: Db,
  reader: ExpoReceiptReader | null,
  now = new Date(),
  onFailing: (errors: Record<string, number>) => void = () => {},
): Promise<number> {
  await db.delete(pushTickets).where(lte(pushTickets.createdAt, new Date(now.getTime() - RECEIPT_KEPT_MS)));
  if (!reader) return 0;
  const due = await db.select().from(pushTickets).where(lte(pushTickets.checkAt, now)).orderBy(asc(pushTickets.checkAt)).limit(300);
  if (due.length === 0) return 0;
  const receipts = await reader.receipts(due.map((t) => t.id));

  const waiting = due.filter((t) => !receipts.has(t.id));
  const known = due.filter((t) => receipts.has(t.id));
  const gone = known.filter((t) => receipts.get(t.id)!.error === "DeviceNotRegistered").map((t) => t.expoToken);
  const errors: Record<string, number> = {};
  let detail: string | null = null;
  for (const t of known) {
    const { error, message } = receipts.get(t.id)!;
    if (!error || error === "DeviceNotRegistered") continue;
    errors[error] = (errors[error] ?? 0) + 1;
    detail ??= message;
  }
  const failed = Object.values(errors).reduce((n, x) => n + x, 0);

  await db.transaction(async (tx) => {
    if (waiting.length) await tx.update(pushTickets).set({ checkAt: new Date(now.getTime() + RECEIPT_RETRY_MS) }).where(inArray(pushTickets.id, waiting.map((t) => t.id)));
    if (known.length) await tx.delete(pushTickets).where(inArray(pushTickets.id, known.map((t) => t.id)));
    if (gone.length) {
      await tx.delete(customerPushTokens).where(inArray(customerPushTokens.expoToken, gone));
      await tx.delete(courierPushTokens).where(inArray(courierPushTokens.expoToken, gone));
    }
    if (failed === 0) return;
    const [recent] = await tx
      .select({ id: notificationOutbox.id })
      .from(notificationOutbox)
      .where(and(eq(notificationOutbox.kind, NotificationKind.PUSH_FAILING), gt(notificationOutbox.createdAt, new Date(now.getTime() - PUSH_FAILING_EVERY_MS))))
      .limit(1);
    if (recent) return;
    await enqueueAdminAlert(tx, {
      kind: "PUSH_FAILING",
      payload: {
        title: "Los avisos no llegan a los celulares",
        body: `${failed} de ${known.length} fallaron (${Object.keys(errors).join(", ")}). ${detail ?? ""}`.trim().slice(0, 240),
        url: "/live",
        tag: "push-failing",
      },
    });
  });
  if (failed > 0) onFailing(errors);
  return known.length;
}

/**
 * La alerta al admin sale solo si el pedido sigue esperando al comercio y nadie lo vio: si lo vio,
 * lo aceptó, lo rechazó, venció o lo canceló el cliente, ya no hay nada que avisar.
 */
async function stillUnseen(db: Db, orderId: string): Promise<boolean> {
  const [order] = await db.select({ status: orders.status, acknowledgedAt: orders.acknowledgedAt }).from(orders).where(eq(orders.id, orderId));
  return order?.status === OrderStatus.PLACED && order.acknowledgedAt === null;
}

async function finish(
  db: Db,
  id: string,
  values: { status: OutboxStatus; lastError?: string | null; deliveredCount?: number; sentAt?: Date | null },
) {
  await db.update(notificationOutbox).set(values).where(eq(notificationOutbox.id, id));
}

/** Cuenta del cliente borrada: sus celulares dejan de recibir avisos de esos pedidos. */
export async function forgetCustomerPushTokens(tx: DbOrTx, orderIds: string[]): Promise<void> {
  if (orderIds.length === 0) return;
  await tx.delete(customerPushTokens).where(inArray(customerPushTokens.orderId, orderIds));
}

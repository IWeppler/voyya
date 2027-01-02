import { sql } from "drizzle-orm";
import { check, index, jsonb, pgTable, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { timestamps } from "../../lib/timestamps";
// Solo para FKs (excepción documentada en ARCHITECTURE §4).
import { courierProfiles } from "../deliveries/schema";
import { merchants } from "../merchants/schema";
import { orders } from "../orders/schema";

/**
 * Suscripciones Web Push de los navegadores del comercio (ADR 0009). Una por navegador/dispositivo
 * (endpoint único). Se borran solas cuando el servicio de push responde que ya no existen.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    /** Temas que este dispositivo no quiere recibir (ADR 0070, `MerchantAlertTopic`). */
    mutedTopics: text("muted_topics").array().notNull().default(sql`'{}'::text[]`),
    ...timestamps,
  },
  (t) => [uniqueIndex("push_subscriptions_endpoint_unique").on(t.endpoint), index("push_subscriptions_merchant_idx").on(t.merchantId)],
);

/**
 * Navegadores del equipo de Voyya (admin) que reciben las alertas por Web Push (ADR 0060). Una por
 * navegador (endpoint único); se borran solas cuando el servicio de push dice que ya no existen.
 */
export const adminPushSubscriptions = pgTable(
  "admin_push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex("admin_push_subscriptions_endpoint_unique").on(t.endpoint)],
);

export const NotificationKind = {
  ORDER_PLACED: "ORDER_PLACED",
  TEST: "TEST",
  /** Reclamos (ADR 0020): nuevo reclamo para el comercio; novedades para comercio o cliente. */
  CLAIM_OPENED: "CLAIM_OPENED",
  CLAIM_UPDATE: "CLAIM_UPDATE",
  /** Al comercio: está por vencer el plazo para proponer una solución (ADR 0117). */
  CLAIM_DUE: "CLAIM_DUE",
  /** Oferta de reparto nueva (o con mejor pago) para un repartidor. */
  DELIVERY_OFFERED: "DELIVERY_OFFERED",
  /** Control de fugas (ADR 0038): al cliente, un rato después de que el comercio canceló. */
  LEAK_CHECK: "LEAK_CHECK",
  /** Al comercio: tiene un pedido sin responder (ADR 0122 y 0143), o se le venció uno. */
  ORDER_UNANSWERED: "ORDER_UNANSWERED",
  /** Pedido programado: al comercio, el día anterior y una hora antes (se descarta si ya avanzó). */
  SCHEDULED_REMINDER: "SCHEDULED_REMINDER",
  /** Al cliente: su pedido cambió de estado o el repartidor está llegando (ADR 0054). */
  ORDER_STATUS: "ORDER_STATUS",
  /** Al repartidor: novedades de un envío suyo o de su cuenta con un comercio (ADR 0054). */
  DELIVERY_UPDATE: "DELIVERY_UPDATE",
  /** Mensaje nuevo en el chat del pedido (ADR 0058), para cualquiera de las tres partes. */
  CHAT_MESSAGE: "CHAT_MESSAGE",
  /** Al admin: un pedido que nadie del comercio vio en 3 minutos (ADR 0060). */
  ORDER_UNSEEN: "ORDER_UNSEEN",
  /** Al comercio: se pausó por mora y no aparece en la app hasta que pague (ADR 0068). */
  BILLING_PAUSED: "BILLING_PAUSED",
  /** Al comercio: el repartidor dejó un envío o no pudo entregarlo (ADR 0067). */
  DELIVERY_INCIDENT: "DELIVERY_INCIDENT",
  /** Al admin: una imagen de publicidad espera su decisión (ADR 0105). */
  AD_REVIEW: "AD_REVIEW",
  /** Al admin: se publicó una publicidad sin que la revisara una persona (ADR 0105). */
  AD_PUBLISHED: "AD_PUBLISHED",
  /** Al comercio: novedades de su publicidad (ADR 0105). */
  AD_UPDATE: "AD_UPDATE",
  /** Al admin: Mercado Pago no completó una devolución (ADR 0114). */
  REFUND_BLOCKED: "REFUND_BLOCKED",
  /** Al admin: un contracargo o una devolución hecha por fuera de Voyya (ADR 0124). */
  PAYMENT_REVERSED: "PAYMENT_REVERSED",
  /** Lo +18 no se entregó por el control del DNI (spec 001): al comercio y al admin. */
  AGE_CHECK_REFUSED: "AGE_CHECK_REFUSED",
  /** Al admin: Android o Apple rechazan los avisos a los celulares (ADR 0114). */
  PUSH_FAILING: "PUSH_FAILING",
  /** Al admin: un comercio espera revisión (ADR 0121). */
  MERCHANT_SUBMITTED: "MERCHANT_SUBMITTED",
  /** Al comercio: lo aprobaron o tiene algo que corregir (ADR 0121). */
  MERCHANT_REVIEWED: "MERCHANT_REVIEWED",
} as const;
export type NotificationKind = (typeof NotificationKind)[keyof typeof NotificationKind];

/**
 * A quién va el aviso: navegadores del comercio o del admin (Web Push), celulares del cliente del
 * pedido o celulares de un repartidor (Expo Push).
 */
export const NotificationAudience = { MERCHANT: "MERCHANT", CUSTOMER: "CUSTOMER", COURIER: "COURIER", ADMIN: "ADMIN" } as const;
export type NotificationAudience = (typeof NotificationAudience)[keyof typeof NotificationAudience];

export const OutboxStatus = { PENDING: "PENDING", SENT: "SENT", FAILED: "FAILED", SKIPPED: "SKIPPED" } as const;
export type OutboxStatus = (typeof OutboxStatus)[keyof typeof OutboxStatus];

/**
 * Outbox de avisos (SPEC §10, ARCHITECTURE §4): se escribe en la misma transacción que el hecho
 * (p. ej. el pedido) y un worker lo envía con reintentos. Nada se pierde si el proceso se cae.
 */
export const notificationOutbox = pgTable(
  "notification_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").$type<NotificationKind>().notNull(),
    audience: text("audience").$type<NotificationAudience>().notNull().default("MERCHANT"),
    /** Null solo en avisos al admin que no son de un comercio (la prueba del panel). */
    merchantId: uuid("merchant_id").references(() => merchants.id, { onDelete: "cascade" }),
    orderId: uuid("order_id"),
    /** Repartidor destinatario (audience = COURIER): una fila por repartidor. */
    courierId: uuid("courier_id").references(() => courierProfiles.id, { onDelete: "cascade" }),
    /** Título, texto, url y tag de la notificación. */
    payload: jsonb("payload").$type<PushPayload>().notNull(),
    status: text("status").$type<OutboxStatus>().notNull().default("PENDING"),
    attempts: smallint("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error"),
    /** A cuántos dispositivos llegó (notification_sent, SPEC §10). */
    deliveredCount: smallint("delivered_count").notNull().default(0),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("notification_outbox_pending_idx").on(t.nextAttemptAt).where(sql`${t.status} = 'PENDING'`),
    check("notification_outbox_status_check", sql`${t.status} IN ('PENDING', 'SENT', 'FAILED', 'SKIPPED')`),
    check("notification_outbox_audience_check", sql`${t.audience} <> 'CUSTOMER' OR ${t.orderId} IS NOT NULL`),
    check("notification_outbox_courier_check", sql`${t.audience} <> 'COURIER' OR ${t.courierId} IS NOT NULL`),
    check("notification_outbox_merchant_check", sql`${t.audience} = 'ADMIN' OR ${t.merchantId} IS NOT NULL`),
  ],
);

/**
 * Celulares del cliente que siguen un pedido (Expo Push, ADR 0020). El cliente no tiene cuenta
 * (ADR 0007): el token de push se asocia al pedido, registrado con el token de seguimiento.
 */
export const customerPushTokens = pgTable(
  "customer_push_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    expoToken: text("expo_token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("customer_push_tokens_unique").on(t.orderId, t.expoToken)],
);

/**
 * Celulares de los repartidores (Expo Push): reciben las ofertas con la app cerrada. Un token es
 * de un solo repartidor: si otro inicia sesión en ese celular, pasa a ser suyo.
 */
export const courierPushTokens = pgTable(
  "courier_push_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courierId: uuid("courier_id")
      .notNull()
      .references(() => courierProfiles.id, { onDelete: "cascade" }),
    expoToken: text("expo_token").notNull(),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [uniqueIndex("courier_push_tokens_token_unique").on(t.expoToken), index("courier_push_tokens_courier_idx").on(t.courierId)],
);

/**
 * Avisos que Expo aceptó y todavía no se sabe si llegaron (ADR 0114). A los 15 minutos se le
 * pregunta por cada uno y la fila se borra: esto es una lista de pendientes, no un historial.
 */
export const pushTickets = pgTable(
  "push_tickets",
  {
    /** Id que devolvió Expo al aceptar el aviso. */
    id: text("id").primaryKey(),
    expoToken: text("expo_token").notNull(),
    checkAt: timestamp("check_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("push_tickets_check_idx").on(t.checkAt)],
);

export interface PushPayload {
  title: string;
  body: string;
  /** Ruta que abre al tocar la notificación (del panel, o de la app del cliente). */
  url: string;
  /** Notificaciones con el mismo tag se reemplazan (evita duplicados con el aviso de la página). */
  tag: string;
  /** Imagen grande, con URL completa (Web Push). */
  image?: string;
  /** Canal de Android (Expo Push). Las ofertas van por uno propio, con sonido e importancia máxima. */
  channelId?: string;
  /** Pasada esta hora el aviso ya no sirve (p. ej. la oferta venció): no se manda. */
  expiresAt?: string;
  /** Web Push: con el celular sin señal queda en espera solo el último de cada grupo. Hasta 32 letras, números, - o _. */
  topic?: string;
}

export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
export type CourierPushTokenRow = typeof courierPushTokens.$inferSelect;
export type CustomerPushTokenRow = typeof customerPushTokens.$inferSelect;
export type NotificationOutboxRow = typeof notificationOutbox.$inferSelect;

export const EmailKind = {
  ORDER_ACCEPTED: "ORDER_ACCEPTED",
  ORDER_REJECTED: "ORDER_REJECTED",
  ORDER_CANCELLED: "ORDER_CANCELLED",
  ORDER_EXPIRED: "ORDER_EXPIRED",
  CLAIM_UPDATE: "CLAIM_UPDATE",
  /** Al dueño del comercio: cómo salió la revisión (ADR 0121). */
  MERCHANT_APPROVED: "MERCHANT_APPROVED",
  MERCHANT_REJECTED: "MERCHANT_REJECTED",
} as const;
export type EmailKind = (typeof EmailKind)[keyof typeof EmailKind];

/**
 * Outbox de emails al cliente (ADR 0032) y al dueño del comercio (ADR 0121). Se escribe en la transacción del hecho con un snapshot de
 * los datos; el texto y el destinatario (el email vigente del usuario) se resuelven al mandar. Un
 * worker lo envía con reintentos, igual que los avisos push.
 */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").$type<EmailKind>().notNull(),
    userId: uuid("user_id").notNull(),
    orderId: uuid("order_id"),
    /** Datos del mensaje (snapshot del hecho); el texto se arma al mandarlo. */
    data: jsonb("data").$type<EmailData>().notNull(),
    status: text("status").$type<OutboxStatus>().notNull().default("PENDING"),
    attempts: smallint("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error"),
    /** Id del mensaje en el proveedor (para rastrearlo en Resend). */
    providerId: text("provider_id"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("email_outbox_pending_idx").on(t.nextAttemptAt).where(sql`${t.status} = 'PENDING'`),
    check("email_outbox_status_check", sql`${t.status} IN ('PENDING', 'SENT', 'FAILED', 'SKIPPED')`),
  ],
);

export interface OrderEmailData {
  code: string;
  merchantName: string;
  customerName: string;
  fulfillmentType: "PICKUP" | "DELIVERY";
  totalMinor: number;
  items: Array<{ name: string; quantity: number }>;
  reason: string | null;
  /** Se pagó con tarjeta y hay que devolverlo (rechazo, cancelación o vencimiento). */
  refund: boolean;
}

export interface ClaimEmailData {
  orderCode: string;
  title: string;
  body: string;
}

export interface MerchantEmailData {
  merchantId: string;
  merchantName: string;
  /** Qué tiene que corregir, si se rechazó. */
  reason: string | null;
  /** Aprobado, pero no aparece en la app hasta conectar Mercado Pago (ADR 0071). */
  missingCard: boolean;
}

export type EmailData = OrderEmailData | ClaimEmailData | MerchantEmailData;

export type EmailOutboxRow = typeof emailOutbox.$inferSelect;

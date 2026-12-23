import type { ChatReportReason, ChatRole, ChatThread, ContactKind } from "@pedilo/domain";
import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { orders } from "../orders/schema";

/**
 * Mensajes del chat del pedido (ADR 0058). Dos conversaciones por pedido: con el comercio y con el
 * repartidor. La del repartidor guarda cuál: si el envío se reasigna, el nuevo no lee lo anterior.
 */
export const orderMessages = pgTable(
  "order_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    thread: text("thread").$type<ChatThread>().notNull(),
    sender: text("sender").$type<ChatRole>().notNull(),
    /** Conversación con el repartidor: cuál repartidor. */
    courierId: uuid("courier_id"),
    /** Usuario del comercio o del repartidor que escribió (el cliente se identifica con el pedido). */
    senderUserId: uuid("sender_user_id"),
    body: text("body").notNull(),
    /** Se ocultó un teléfono, un mail o un link. */
    hidden: boolean("hidden").notNull().default(false),
    /** Qué tipos de dato se taparon (ADR 0077): PHONE, EMAIL, LINK, HANDLE. Nunca el dato. */
    hiddenKinds: text("hidden_kinds").array().$type<ContactKind[]>().notNull().default(sql`'{}'::text[]`),
    /** Clave que manda la app: un reintento no se guarda dos veces (ADR 0113). */
    clientKey: text("client_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("order_messages_order_idx").on(t.orderId, t.thread, t.createdAt),
    uniqueIndex("order_messages_client_key_unique").on(t.orderId, t.thread, t.sender, t.clientKey),
    check("order_messages_thread_check", sql`${t.thread} IN ('MERCHANT', 'COURIER')`),
    check("order_messages_sender_check", sql`${t.sender} IN ('CUSTOMER', 'MERCHANT', 'COURIER')`),
    check("order_messages_courier_check", sql`${t.thread} <> 'COURIER' OR ${t.courierId} IS NOT NULL`),
  ],
);

/** Hasta cuándo leyó cada parte cada conversación: para los «sin leer» y no repetir avisos. */
export const orderChatReads = pgTable(
  "order_chat_reads",
  {
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    thread: text("thread").$type<ChatThread>().notNull(),
    reader: text("reader").$type<ChatRole>().notNull(),
    readAt: timestamp("read_at", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.thread, t.reader] })],
);

/**
 * Bloqueos del chat (ADR 0112). Valen para la persona, no solo para el pedido: con `customer_user_id`
 * se reconoce al mismo cliente en otro pedido con el mismo comercio o repartidor.
 */
export const chatBlocks = pgTable(
  "chat_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    thread: text("thread").$type<ChatThread>().notNull(),
    blocker: text("blocker").$type<ChatRole>().notNull(),
    customerUserId: uuid("customer_user_id"),
    merchantId: uuid("merchant_id").notNull(),
    courierId: uuid("courier_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("chat_blocks_order_idx").on(t.orderId),
    index("chat_blocks_customer_idx").on(t.customerUserId),
    check("chat_blocks_thread_check", sql`${t.thread} IN ('MERCHANT', 'COURIER')`),
    check("chat_blocks_blocker_check", sql`${t.blocker} IN ('CUSTOMER', 'MERCHANT', 'COURIER')`),
    check("chat_blocks_courier_check", sql`${t.thread} <> 'COURIER' OR ${t.courierId} IS NOT NULL`),
  ],
);

/** Denuncias de una conversación (ADR 0112). Sin copia de los mensajes: se leen del pedido. */
export const chatReports = pgTable(
  "chat_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    thread: text("thread").$type<ChatThread>().notNull(),
    reporter: text("reporter").$type<ChatRole>().notNull(),
    courierId: uuid("courier_id"),
    reason: text("reason").$type<ChatReportReason>().notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    /** Qué se hizo: solo lo ve el equipo. */
    resolution: text("resolution"),
  },
  (t) => [
    index("chat_reports_order_idx").on(t.orderId),
    index("chat_reports_created_idx").on(t.resolvedAt, t.createdAt),
    check("chat_reports_thread_check", sql`${t.thread} IN ('MERCHANT', 'COURIER')`),
    check("chat_reports_reporter_check", sql`${t.reporter} IN ('CUSTOMER', 'MERCHANT', 'COURIER')`),
    check("chat_reports_reason_check", sql`${t.reason} IN ('INSULTS', 'HARASSMENT', 'SCAM', 'OTHER')`),
  ],
);

export type OrderMessageRow = typeof orderMessages.$inferSelect;

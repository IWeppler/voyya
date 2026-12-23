import { type ChatReportReason, ChatRole, ChatThread, DeliveryStatus, hideContactData, isOrderFinal, OrderStatus } from "@pedilo/domain";
import { and, count, desc, eq, gt, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";

import type { Db, DbOrTx } from "../../db/client";
import { conflict, notFound } from "../../lib/errors";
import { publishLive } from "../../lib/live-events";
import { type Actor, recordAudit } from "../audit/service";
import { courierProfiles, deliveries } from "../deliveries/schema";
import { DELIVERIES_CHANNEL_ID } from "../deliveries/service";
import { getMerchantAccess } from "../merchants/service";
import { merchants } from "../merchants/schema";
import { enqueueCourierNotifications, enqueueNotification, skipPendingNotifications } from "../notifications/service";
import { orders } from "../orders/schema";
import { assertTrackingToken } from "../orders/service";
import { chatBlocks, chatReports, orderChatReads, orderMessages, type OrderMessageRow } from "./schema";

/** Con el repartidor se habla mientras el envío está en curso; después queda para leer. */
const COURIER_CHAT_OPEN: DeliveryStatus[] = [
  DeliveryStatus.ASSIGNED,
  DeliveryStatus.ARRIVING_PICKUP,
  DeliveryStatus.PICKED_UP,
  DeliveryStatus.ARRIVING_DROPOFF,
];
const COURIER_CHAT_VISIBLE: DeliveryStatus[] = [...COURIER_CHAT_OPEN, DeliveryStatus.DELIVERED, DeliveryStatus.DELIVERY_FAILED];
/** Una conversación larga no se manda entera: alcanza con lo último. */
const MAX_MESSAGES = 200;

export interface ChatMessageDto {
  id: string;
  from: ChatRole;
  mine: boolean;
  body: string;
  hidden: boolean;
  createdAt: string;
}

export interface ChatDto {
  thread: ChatThread;
  /** Se puede escribir. Cerrada: el pedido terminó (o el envío), queda para leer. */
  open: boolean;
  /** Alguien bloqueó (ADR 0112): MINE = quien lee, y lo puede deshacer; OTHER = la otra parte. */
  blocked: "MINE" | "OTHER" | null;
  /** Con quién se habla: el comercio, el primer nombre del repartidor o del cliente. */
  counterpart: string;
  orderCode: string;
  messages: ChatMessageDto[];
}

/** Resumen para las listas: si sigue en curso (aunque esté bloqueada, para poder entrar a desbloquear) y cuántos sin leer. */
export interface ChatSummary {
  open: boolean;
  unread: number;
}

interface Context {
  order: { id: string; code: string; status: OrderStatus; merchantId: string; customerName: string; customerUserId: string | null };
  merchantName: string;
  /** El repartidor del envío activo (o el último que entregó). */
  courier: { id: string; userId: string | null; name: string; deliveryId: string; deliveryStatus: DeliveryStatus } | null;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

async function loadContext(db: DbOrTx, orderId: string): Promise<Context> {
  const [row] = await db
    .select({
      id: orders.id,
      code: orders.code,
      status: orders.status,
      merchantId: orders.merchantId,
      customerName: orders.customerName,
      customerUserId: orders.customerUserId,
      merchantName: merchants.displayName,
    })
    .from(orders)
    .innerJoin(merchants, eq(merchants.id, orders.merchantId))
    .where(eq(orders.id, orderId));
  if (!row) throw notFound("Pedido");
  const [d] = await db
    .select({ id: deliveries.id, status: deliveries.status, courierId: courierProfiles.id, userId: courierProfiles.userId, name: courierProfiles.displayName })
    .from(deliveries)
    .innerJoin(courierProfiles, eq(courierProfiles.id, deliveries.courierId))
    .where(and(eq(deliveries.orderId, orderId), inArray(deliveries.status, COURIER_CHAT_VISIBLE)));
  const { merchantName, ...order } = row;
  return {
    order,
    merchantName,
    courier: d ? { id: d.courierId, userId: d.userId, name: firstName(d.name), deliveryId: d.id, deliveryStatus: d.status } : null,
  };
}

function isOpen(ctx: Context, thread: ChatThread): boolean {
  if (thread === ChatThread.MERCHANT) {
    return ctx.order.status !== OrderStatus.PENDING_PAYMENT && !isOrderFinal(ctx.order.status);
  }
  return ctx.courier !== null && COURIER_CHAT_OPEN.includes(ctx.courier.deliveryStatus);
}

/** Mensajes de una conversación: la del repartidor, solo con el repartidor de ahora. */
function threadWhere(ctx: Context, thread: ChatThread) {
  return and(
    eq(orderMessages.orderId, ctx.order.id),
    eq(orderMessages.thread, thread),
    thread === ChatThread.COURIER ? eq(orderMessages.courierId, ctx.courier!.id) : undefined,
  );
}

/** Bloqueos entre estas dos partes: los de este pedido y los del mismo cliente en otros. */
function blockWhere(ctx: Context, thread: ChatThread) {
  return and(
    eq(chatBlocks.thread, thread),
    thread === ChatThread.COURIER ? eq(chatBlocks.courierId, ctx.courier!.id) : eq(chatBlocks.merchantId, ctx.order.merchantId),
    or(eq(chatBlocks.orderId, ctx.order.id), ctx.order.customerUserId ? eq(chatBlocks.customerUserId, ctx.order.customerUserId) : undefined),
  );
}

async function blockState(db: DbOrTx, ctx: Context, thread: ChatThread, reader: ChatRole): Promise<ChatDto["blocked"]> {
  const rows = await db.select({ blocker: chatBlocks.blocker }).from(chatBlocks).where(blockWhere(ctx, thread));
  if (rows.length === 0) return null;
  return rows.some((r) => r.blocker === reader) ? "MINE" : "OTHER";
}

function assertThreadExists(ctx: Context, thread: ChatThread) {
  if (thread === ChatThread.COURIER && !ctx.courier) throw notFound("Conversación");
  if (thread === ChatThread.MERCHANT && ctx.order.status === OrderStatus.PENDING_PAYMENT) throw notFound("Conversación");
}

async function readThread(db: Db, ctx: Context, thread: ChatThread, reader: ChatRole): Promise<ChatDto> {
  const rows = await db
    .select()
    .from(orderMessages)
    .where(threadWhere(ctx, thread))
    .orderBy(sql`${orderMessages.createdAt} desc`)
    .limit(MAX_MESSAGES);
  // Leído hasta el último mensaje que se devuelve, no hasta la hora de ahora: uno que se guarda justo
  // en este momento tiene que quedar sin leer (ADR 0113). Nunca vuelve atrás.
  const newest = rows[0];
  if (newest) {
    await db
      .insert(orderChatReads)
      .values({ orderId: ctx.order.id, thread, reader, readAt: newest.createdAt })
      .onConflictDoUpdate({
        target: [orderChatReads.orderId, orderChatReads.thread, orderChatReads.reader],
        set: { readAt: sql`greatest(${orderChatReads.readAt}, excluded.read_at)` },
      });
  }
  const blocked = await blockState(db, ctx, thread, reader);
  const counterpart =
    reader === ChatRole.CUSTOMER
      ? thread === ChatThread.MERCHANT
        ? ctx.merchantName
        : ctx.courier!.name
      : firstName(ctx.order.customerName);
  return {
    thread,
    open: isOpen(ctx, thread) && !blocked,
    blocked,
    counterpart,
    orderCode: ctx.order.code,
    messages: rows.reverse().map((m) => toDto(m, reader)),
  };
}

const toDto = (m: OrderMessageRow, reader: ChatRole): ChatMessageDto => ({
  id: m.id,
  from: m.sender,
  mine: m.sender === reader,
  body: m.body,
  hidden: m.hidden,
  createdAt: m.createdAt.toISOString(),
});

async function send(
  db: Db,
  ctx: Context,
  thread: ChatThread,
  sender: ChatRole,
  senderUserId: string | null,
  rawBody: string,
  clientKey: string | null,
  now: Date,
): Promise<ChatDto> {
  if (!isOpen(ctx, thread)) {
    throw conflict(
      thread === ChatThread.COURIER ? "El envío ya terminó: la conversación quedó cerrada" : "El pedido ya terminó: la conversación quedó cerrada",
      { reason: "CHAT_CLOSED" },
    );
  }
  if (await blockState(db, ctx, thread, sender)) throw conflict("No se puede escribir en esta conversación", { reason: "CHAT_BLOCKED" });
  const { text, hidden, kinds } = hideContactData(rawBody.trim());
  await db.transaction(async (tx) => {
    // De a uno por conversación: así la hora de cada mensaje es siempre posterior a la de los que ya
    // se pueden leer, y la marca de leído no tapa a uno que se estaba guardando.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`chat:${ctx.order.id}:${thread}`}, 0))`);
    const inThread = and(eq(orderMessages.orderId, ctx.order.id), eq(orderMessages.thread, thread));
    if (clientKey) {
      const [saved] = await tx
        .select({ id: orderMessages.id })
        .from(orderMessages)
        .where(and(inThread, eq(orderMessages.sender, sender), eq(orderMessages.clientKey, clientKey)));
      if (saved) return;
    }
    const [last] = await tx.select({ at: orderMessages.createdAt }).from(orderMessages).where(inThread).orderBy(desc(orderMessages.createdAt)).limit(1);
    const createdAt = last && last.at >= now ? new Date(last.at.getTime() + 1) : now;
    const [{ pending } = { pending: 0 }] = await tx
      .select({ pending: count() })
      .from(orderMessages)
      .leftJoin(
        orderChatReads,
        and(eq(orderChatReads.orderId, orderMessages.orderId), eq(orderChatReads.thread, orderMessages.thread), ne(orderChatReads.reader, sender)),
      )
      .where(
        and(threadWhere(ctx, thread), eq(orderMessages.sender, sender), or(isNull(orderChatReads.readAt), gt(orderMessages.createdAt, orderChatReads.readAt))),
      );
    await tx.insert(orderMessages).values({
      orderId: ctx.order.id,
      thread,
      sender,
      courierId: thread === ChatThread.COURIER ? ctx.courier!.id : null,
      senderUserId,
      body: text,
      hidden,
      hiddenKinds: kinds,
      clientKey,
      createdAt,
    });
    // Un aviso por tanda: si la otra parte todavía no leyó lo anterior, ya tiene uno.
    if (pending === 0) await notify(tx, ctx, thread, sender, text);
    // En vivo (ADR 0059): a las dos partes, también a otra pantalla abierta de quien escribe.
    await publishChat(tx, ctx, thread);
  });
  return readThread(db, ctx, thread, sender);
}

async function publishChat(tx: DbOrTx, ctx: Context, thread: ChatThread) {
  const event = { type: "chat" as const, orderId: ctx.order.id, thread };
  await publishLive(
    tx,
    { topic: `order:${ctx.order.id}`, event },
    thread === ChatThread.MERCHANT
      ? { topic: `merchant:${ctx.order.merchantId}`, event }
      : { topic: `courier:${ctx.courier!.id}`, event: { ...event, deliveryId: ctx.courier!.deliveryId } },
  );
}

// ---------------------------------------------------------------------------
// Bloquear y denunciar (ADR 0112)
// ---------------------------------------------------------------------------

/** Bloquear corta la conversación para los dos; deshacerlo solo quita el bloqueo propio. */
async function setBlocked(db: Db, ctx: Context, thread: ChatThread, who: ChatRole, blocked: boolean, now: Date): Promise<ChatDto> {
  await db.transaction(async (tx) => {
    await tx.delete(chatBlocks).where(and(blockWhere(ctx, thread), eq(chatBlocks.blocker, who)));
    if (blocked) {
      await tx.insert(chatBlocks).values({
        orderId: ctx.order.id,
        thread,
        blocker: who,
        customerUserId: ctx.order.customerUserId,
        merchantId: ctx.order.merchantId,
        courierId: thread === ChatThread.COURIER ? ctx.courier!.id : null,
        createdAt: now,
      });
      await skipPendingNotifications(tx, chatTag(ctx.order.id, thread), "Conversación bloqueada");
    }
    await publishChat(tx, ctx, thread);
  });
  return readThread(db, ctx, thread, who);
}

export interface ChatReportInput {
  reason: ChatReportReason;
  note: string | null;
}

/** Una denuncia abierta por parte y conversación: si vuelve a denunciar, se actualiza la que hay. */
async function report(db: Db, ctx: Context, thread: ChatThread, reporter: ChatRole, input: ChatReportInput, now: Date): Promise<void> {
  const courierId = thread === ChatThread.COURIER ? ctx.courier!.id : null;
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(chatReports)
      .set({ reason: input.reason, note: input.note })
      .where(
        and(
          eq(chatReports.orderId, ctx.order.id),
          eq(chatReports.thread, thread),
          eq(chatReports.reporter, reporter),
          courierId ? eq(chatReports.courierId, courierId) : undefined,
          isNull(chatReports.resolvedAt),
        ),
      )
      .returning({ id: chatReports.id });
    if (updated.length === 0) await tx.insert(chatReports).values({ orderId: ctx.order.id, thread, reporter, courierId, ...input, createdAt: now });
  });
}

const MAX_REPORTS = 100;

/** Para el equipo: las denuncias, de la más nueva a la más vieja, con lo que se dijo. */
export async function listChatReports(db: Db, status: "OPEN" | "RESOLVED") {
  const rows = await db
    .select({ report: chatReports, orderCode: orders.code, customerName: orders.customerName, merchantId: orders.merchantId, merchantName: merchants.displayName, courierName: courierProfiles.displayName })
    .from(chatReports)
    .innerJoin(orders, eq(orders.id, chatReports.orderId))
    .innerJoin(merchants, eq(merchants.id, orders.merchantId))
    .leftJoin(courierProfiles, eq(courierProfiles.id, chatReports.courierId))
    .where(status === "OPEN" ? isNull(chatReports.resolvedAt) : isNotNull(chatReports.resolvedAt))
    .orderBy(desc(chatReports.createdAt))
    .limit(MAX_REPORTS);
  const messages = rows.length
    ? await db
        .select()
        .from(orderMessages)
        .where(inArray(orderMessages.orderId, rows.map((r) => r.report.orderId)))
        .orderBy(orderMessages.createdAt)
    : [];
  return rows.map(({ report: r, ...o }) => ({
    id: r.id,
    reason: r.reason,
    note: r.note,
    thread: r.thread,
    reporter: r.reporter,
    order: { id: r.orderId, code: o.orderCode },
    customerName: o.customerName,
    merchant: { id: o.merchantId, name: o.merchantName },
    courier: r.courierId ? { id: r.courierId, name: o.courierName ?? "Repartidor" } : null,
    messages: messages
      .filter((m) => m.orderId === r.orderId && m.thread === r.thread && m.courierId === r.courierId)
      .map((m) => ({ id: m.id, from: m.sender, body: m.body, createdAt: m.createdAt.toISOString() })),
    createdAt: r.createdAt.toISOString(),
    resolvedAt: r.resolvedAt?.toISOString() ?? null,
    resolution: r.resolution,
  }));
}

export async function resolveChatReport(db: Db, reportId: string, resolution: string, actor: Actor, now = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(chatReports)
      .set({ resolvedAt: now, resolution })
      .where(and(eq(chatReports.id, reportId), isNull(chatReports.resolvedAt)))
      .returning({ id: chatReports.id });
    if (!row) throw notFound("Denuncia");
    await recordAudit(tx, actor, { action: "chat_report.resolved", entityType: "chat_report", entityId: reportId, after: { resolution } });
  });
}

const chatTag = (orderId: string, thread: ChatThread) => `chat-${orderId}-${thread}`;
const preview = (text: string) => (text.length > 120 ? `${text.slice(0, 117)}…` : text);

async function notify(tx: DbOrTx, ctx: Context, thread: ChatThread, sender: ChatRole, text: string) {
  const tag = chatTag(ctx.order.id, thread);
  await skipPendingNotifications(tx, tag, "Hay un mensaje más nuevo");
  const base = { kind: "CHAT_MESSAGE" as const, merchantId: ctx.order.merchantId, orderId: ctx.order.id };
  if (sender !== ChatRole.CUSTOMER) {
    const from = sender === ChatRole.MERCHANT ? ctx.merchantName : ctx.courier!.name;
    await enqueueNotification(tx, {
      ...base,
      audience: "CUSTOMER",
      payload: { title: `${from} te escribió`, body: preview(text), url: `/chat/${ctx.order.id}?thread=${thread}`, tag },
    });
  } else if (thread === ChatThread.MERCHANT) {
    await enqueueNotification(tx, {
      ...base,
      audience: "MERCHANT",
      payload: {
        title: `Mensaje de ${firstName(ctx.order.customerName)} · ${ctx.order.code}`,
        body: preview(text),
        url: `/m/${ctx.order.merchantId}/orders?chat=${ctx.order.id}`,
        tag,
      },
    });
  } else {
    await enqueueCourierNotifications(tx, {
      ...base,
      courierIds: [ctx.courier!.id],
      payload: {
        title: `Mensaje de ${firstName(ctx.order.customerName)} · ${ctx.order.code}`,
        body: preview(text),
        url: `/chat/${ctx.courier!.deliveryId}`,
        tag,
        channelId: DELIVERIES_CHANNEL_ID,
      },
    });
  }
}

// ---------------------------------------------------------------------------
// Cliente (con el token de seguimiento del pedido)
// ---------------------------------------------------------------------------

async function customerContext(db: Db, orderId: string, token: string | undefined, secret: string, thread: ChatThread) {
  assertTrackingToken(secret, orderId, token);
  const ctx = await loadContext(db, orderId);
  assertThreadExists(ctx, thread);
  return ctx;
}

export async function getCustomerChat(db: Db, orderId: string, token: string | undefined, secret: string, thread: ChatThread) {
  return readThread(db, await customerContext(db, orderId, token, secret, thread), thread, ChatRole.CUSTOMER);
}

export async function sendCustomerMessage(
  db: Db,
  orderId: string,
  token: string | undefined,
  secret: string,
  thread: ChatThread,
  body: string,
  clientKey: string | null = null,
  now = new Date(),
) {
  return send(db, await customerContext(db, orderId, token, secret, thread), thread, ChatRole.CUSTOMER, null, body, clientKey, now);
}

export async function setCustomerBlock(db: Db, orderId: string, token: string | undefined, secret: string, thread: ChatThread, blocked: boolean, now = new Date()) {
  return setBlocked(db, await customerContext(db, orderId, token, secret, thread), thread, ChatRole.CUSTOMER, blocked, now);
}

export async function reportAsCustomer(db: Db, orderId: string, token: string | undefined, secret: string, thread: ChatThread, input: ChatReportInput, now = new Date()) {
  await report(db, await customerContext(db, orderId, token, secret, thread), thread, ChatRole.CUSTOMER, input, now);
}

/** Para el seguimiento: las dos conversaciones del cliente, con sus «sin leer». */
export async function customerChatSummary(
  db: DbOrTx,
  orderId: string,
): Promise<{ merchant: ChatSummary | null; courier: (ChatSummary & { name: string }) | null }> {
  const ctx = await loadContext(db, orderId);
  const unread = await unreadFor(db, [orderId], ChatRole.CUSTOMER);
  return {
    merchant:
      ctx.order.status === OrderStatus.PENDING_PAYMENT
        ? null
        : { open: isOpen(ctx, ChatThread.MERCHANT), unread: unread.get(`${orderId}:${ChatThread.MERCHANT}`) ?? 0 },
    courier: ctx.courier
      ? { open: isOpen(ctx, ChatThread.COURIER), unread: unread.get(`${orderId}:${ChatThread.COURIER}`) ?? 0, name: ctx.courier.name }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Comercio
// ---------------------------------------------------------------------------

async function merchantContext(db: Db, merchantId: string, orderId: string, userId: string) {
  await getMerchantAccess(db, merchantId, userId);
  const ctx = await loadContext(db, orderId);
  // Mismo 404 para un pedido de otro comercio.
  if (ctx.order.merchantId !== merchantId) throw notFound("Pedido");
  assertThreadExists(ctx, ChatThread.MERCHANT);
  return ctx;
}

export async function getMerchantChat(db: Db, merchantId: string, orderId: string, userId: string) {
  return readThread(db, await merchantContext(db, merchantId, orderId, userId), ChatThread.MERCHANT, ChatRole.MERCHANT);
}

export async function sendMerchantMessage(db: Db, merchantId: string, orderId: string, userId: string, body: string, clientKey: string | null = null, now = new Date()) {
  return send(db, await merchantContext(db, merchantId, orderId, userId), ChatThread.MERCHANT, ChatRole.MERCHANT, userId, body, clientKey, now);
}

/** Mensajes del cliente sin leer, por pedido (para el tablero del comercio). */
export async function merchantUnreadByOrder(db: DbOrTx, orderIds: string[]): Promise<Map<string, number>> {
  const unread = await unreadFor(db, orderIds, ChatRole.MERCHANT);
  return new Map(orderIds.map((id) => [id, unread.get(`${id}:${ChatThread.MERCHANT}`) ?? 0]));
}

/** Último mensaje a un comercio: el tablero se refresca cuando llega uno. */
export async function lastMerchantChatMessage(db: DbOrTx, merchantId: string): Promise<string> {
  const [row] = await db
    .select({ at: sql<string | null>`max(${orderMessages.createdAt})::text` })
    .from(orderMessages)
    .innerJoin(orders, eq(orders.id, orderMessages.orderId))
    .where(and(eq(orders.merchantId, merchantId), eq(orderMessages.thread, ChatThread.MERCHANT)));
  return row?.at ?? "0";
}

// ---------------------------------------------------------------------------
// Repartidor
// ---------------------------------------------------------------------------

async function courierContext(db: Db, deliveryId: string, userId: string) {
  const [d] = await db
    .select({ orderId: deliveries.orderId, userId: courierProfiles.userId })
    .from(deliveries)
    .innerJoin(courierProfiles, eq(courierProfiles.id, deliveries.courierId))
    .where(eq(deliveries.id, deliveryId));
  if (!d || d.userId !== userId || !d.orderId) throw notFound("Reparto");
  const ctx = await loadContext(db, d.orderId);
  // El envío se reasignó o se canceló: ya no es su conversación.
  if (!ctx.courier || ctx.courier.deliveryId !== deliveryId) throw notFound("Reparto");
  return ctx;
}

export async function getCourierChat(db: Db, deliveryId: string, userId: string) {
  return readThread(db, await courierContext(db, deliveryId, userId), ChatThread.COURIER, ChatRole.COURIER);
}

export async function sendCourierMessage(db: Db, deliveryId: string, userId: string, body: string, clientKey: string | null = null, now = new Date()) {
  return send(db, await courierContext(db, deliveryId, userId), ChatThread.COURIER, ChatRole.COURIER, userId, body, clientKey, now);
}

export async function setCourierBlock(db: Db, deliveryId: string, userId: string, blocked: boolean, now = new Date()) {
  return setBlocked(db, await courierContext(db, deliveryId, userId), ChatThread.COURIER, ChatRole.COURIER, blocked, now);
}

export async function reportAsCourier(db: Db, deliveryId: string, userId: string, input: ChatReportInput, now = new Date()) {
  await report(db, await courierContext(db, deliveryId, userId), ChatThread.COURIER, ChatRole.COURIER, input, now);
}

/** Mensajes del cliente sin leer, por envío (para la lista del repartidor). */
export async function courierUnreadByDelivery(
  db: DbOrTx,
  list: Array<{ id: string; orderId: string | null; courierId: string | null }>,
): Promise<Map<string, number>> {
  const withOrder = list.filter((d) => d.orderId && d.courierId);
  if (withOrder.length === 0) return new Map();
  const rows = await db
    .select({ orderId: orderMessages.orderId, courierId: orderMessages.courierId, n: count() })
    .from(orderMessages)
    .leftJoin(
      orderChatReads,
      and(
        eq(orderChatReads.orderId, orderMessages.orderId),
        eq(orderChatReads.thread, orderMessages.thread),
        eq(orderChatReads.reader, ChatRole.COURIER),
      ),
    )
    .where(
      and(
        inArray(orderMessages.orderId, withOrder.map((d) => d.orderId!)),
        eq(orderMessages.thread, ChatThread.COURIER),
        eq(orderMessages.sender, ChatRole.CUSTOMER),
        or(isNull(orderChatReads.readAt), gt(orderMessages.createdAt, orderChatReads.readAt)),
      ),
    )
    .groupBy(orderMessages.orderId, orderMessages.courierId);
  const byKey = new Map(rows.map((r) => [`${r.orderId}:${r.courierId}`, r.n]));
  return new Map(withOrder.map((d) => [d.id, byKey.get(`${d.orderId}:${d.courierId}`) ?? 0]));
}

// ---------------------------------------------------------------------------
// Comunes
// ---------------------------------------------------------------------------

/** Mensajes de la otra parte que `reader` no leyó, por `pedido:conversación`. */
async function unreadFor(db: DbOrTx, orderIds: string[], reader: ChatRole): Promise<Map<string, number>> {
  if (orderIds.length === 0) return new Map();
  const rows = await db
    .select({ orderId: orderMessages.orderId, thread: orderMessages.thread, n: count() })
    .from(orderMessages)
    .leftJoin(
      orderChatReads,
      and(eq(orderChatReads.orderId, orderMessages.orderId), eq(orderChatReads.thread, orderMessages.thread), eq(orderChatReads.reader, reader)),
    )
    .where(
      and(
        inArray(orderMessages.orderId, orderIds),
        ne(orderMessages.sender, reader),
        reader === ChatRole.MERCHANT ? eq(orderMessages.thread, ChatThread.MERCHANT) : undefined,
        or(isNull(orderChatReads.readAt), gt(orderMessages.createdAt, orderChatReads.readAt)),
      ),
    )
    .groupBy(orderMessages.orderId, orderMessages.thread);
  return new Map(rows.map((r) => [`${r.orderId}:${r.thread}`, r.n]));
}

/**
 * Baja de cuenta (ADR 0036): lo que escribió se borra, también en las denuncias. La denuncia queda, sin
 * su texto: sirve para ver si la otra parte acumula varias.
 */
export async function deleteCourierChats(tx: DbOrTx, courierId: string): Promise<void> {
  await tx.delete(orderMessages).where(eq(orderMessages.courierId, courierId));
  await tx.delete(chatBlocks).where(eq(chatBlocks.courierId, courierId));
  await tx.update(chatReports).set({ note: null }).where(and(eq(chatReports.courierId, courierId), eq(chatReports.reporter, ChatRole.COURIER)));
}

export async function deleteChatsForOrders(tx: DbOrTx, orderIds: string[]): Promise<void> {
  if (orderIds.length === 0) return;
  await tx.delete(orderMessages).where(inArray(orderMessages.orderId, orderIds));
  await tx.delete(orderChatReads).where(inArray(orderChatReads.orderId, orderIds));
  await tx.delete(chatBlocks).where(inArray(chatBlocks.orderId, orderIds));
  await tx.update(chatReports).set({ note: null }).where(and(inArray(chatReports.orderId, orderIds), eq(chatReports.reporter, ChatRole.CUSTOMER)));
}

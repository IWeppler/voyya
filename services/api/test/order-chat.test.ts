import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { courierProfiles, notificationOutbox } from "../src/db/schema";
import { sendCustomerMessage } from "../src/modules/chat/service";
import { bearer, createTestContext, type TestContext } from "./helpers";

/** Chat del pedido (ADR 0058): cliente ↔ comercio y cliente ↔ repartidor. */
let ctx: TestContext;
let buyer: string;
let admin: string;
let owner: string;
let stranger: string;
let courier: string;
let otherCourier: string;
let merchantId: string;
let branchId: string;
let zoneId: string;
let productId: string;
let seq = 0;

type Body = Record<string, unknown>;
const req = (method: "GET" | "POST" | "PUT" | "PATCH", url: string, opts: { token?: string; payload?: Body; headers?: Record<string, string> } = {}) =>
  ctx.app.inject({
    method,
    url,
    headers: { ...(opts.token && bearer(opts.token)), ...opts.headers },
    ...(opts.payload !== undefined && { payload: opts.payload }),
  });

const placeOrder = async () => {
  const res = await req("POST", "/v1/public/orders", {
    token: buyer,
    headers: { "idempotency-key": `chat-${++seq}-${Date.now()}` },
    payload: {
      merchantSlug: "heladeria-chat",
      branchId,
      fulfillmentType: "DELIVERY",
      deliveryZoneId: zoneId,
      deliveryAddress: { line: "Belgrano 456" },
      items: [{ productId, modifiers: [], quantity: 1 }],
    },
  });
  expect(res.statusCode).toBe(201);
  const { order, trackingToken } = res.json() as { order: { id: string }; trackingToken: string };
  return { id: order.id, token: trackingToken };
};
const transition = (orderId: string, to: string, reason?: string) =>
  req("POST", `/v1/merchants/${merchantId}/orders/${orderId}/transition`, { token: owner, payload: { to, ...(reason && { reason }) } });
const customerChat = (o: { id: string; token: string }, thread: string) =>
  req("GET", `/v1/public/orders/${o.id}/chat/${thread}`, { headers: { "x-order-token": o.token } });
const customerSays = (o: { id: string; token: string }, thread: string, body: string) =>
  req("POST", `/v1/public/orders/${o.id}/chat/${thread}`, { headers: { "x-order-token": o.token }, payload: { body } });
const merchantChat = (orderId: string, token = owner) => req("GET", `/v1/merchants/${merchantId}/orders/${orderId}/chat`, { token });
const merchantSays = (orderId: string, body: string) => req("POST", `/v1/merchants/${merchantId}/orders/${orderId}/chat`, { token: owner, payload: { body } });
const track = async (o: { id: string; token: string }) => (await req("GET", `/v1/public/orders/${o.id}`, { headers: { "x-order-token": o.token } })).json();
const chatPushes = async (orderId: string) =>
  ctx.db
    .select()
    .from(notificationOutbox)
    .where(and(eq(notificationOutbox.orderId, orderId), eq(notificationOutbox.kind, "CHAT_MESSAGE")));

beforeAll(async () => {
  ctx = await createTestContext();
  buyer = await ctx.customerToken();
  admin = await ctx.adminToken();
  [owner, stranger, courier, otherCourier] = await Promise.all([ctx.tokenFor(), ctx.tokenFor(), ctx.tokenFor(), ctx.tokenFor()]).then((u) =>
    u.map((x) => x.token),
  );
  const cityId = (await req("POST", "/v1/admin/cities", { token: admin, payload: { name: "Tostado", province: "Santa Fe" } })).json().id;
  const rubro = (await req("POST", "/v1/admin/categories", { token: admin, payload: { kind: "MERCHANT", name: "Heladerías" } })).json().id;
  merchantId = (
    await req("POST", "/v1/merchants", {
      token: owner,
      payload: { displayName: "Heladería Chat", legalName: "Ana Gómez", taxId: "20-12345678-6", categoryId: rubro, contactPhone: "3491 123456" },
    })
  ).json().id;
  branchId = (
    await req("POST", `/v1/merchants/${merchantId}/branches`, {
      token: owner,
      payload: { name: "Centro", cityId, addressLine: "San Martín 500", phone: "3491 111222", acceptsPickup: true, acceptsDelivery: true },
    })
  ).json().id;
  const allDay = Array.from({ length: 7 }, (_, weekday) => ({ weekday, opensAt: "00:00", closesAt: "24:00" }));
  await req("PUT", `/v1/merchants/${merchantId}/branches/${branchId}/hours`, { token: owner, payload: { ranges: allDay } });
  zoneId = (
    await req("POST", `/v1/merchants/${merchantId}/branches/${branchId}/zones`, { token: owner, payload: { name: "Norte", feeMinor: 150000 } })
  ).json().id;
  const removePlaceholder = await ctx.placeholderProduct(merchantId);
  await req("POST", `/v1/merchants/${merchantId}/submit`, { token: owner });
  await req("POST", `/v1/admin/merchants/${merchantId}/approve`, { token: admin });
  await removePlaceholder();
  productId = (
    await req("POST", `/v1/merchants/${merchantId}/menu/products`, { token: owner, payload: { name: "Kilo", priceMinor: 900000, variants: [], modifierGroups: [] } })
  ).json().id;
  for (const [token, name] of [
    [courier, "Juan Pérez"],
    [otherCourier, "Luis Díaz"],
  ] as const) {
    const id = (await req("POST", "/v1/courier/profile", { token, payload: { displayName: name, phone: "3491 555-000", vehicle: "MOTO", cityId } })).json().id;
    await req("POST", `/v1/admin/couriers/${id}/review`, { token: admin, payload: { status: "APPROVED" } });
    await req("PATCH", "/v1/courier/me", { token, payload: { available: true } });
  }
});
afterAll(() => ctx.close());

describe("chat con el comercio (ADR 0058)", () => {
  it("van y vienen mensajes, con «sin leer» y los datos de contacto ocultos", async () => {
    const o = await placeOrder();
    const sent = await customerSays(o, "MERCHANT", "Hola, ¿pueden tocar el timbre 2B? Mi cel es 3491 15-555123");
    expect(sent.statusCode).toBe(200);
    expect(sent.json()).toMatchObject({ thread: "MERCHANT", open: true, counterpart: "Heladería Chat" });
    const mine = sent.json().messages[0];
    expect(mine).toMatchObject({ from: "CUSTOMER", mine: true, hidden: true });
    expect(mine.body).toContain("[dato oculto]");
    expect(mine.body).not.toContain("555123");

    // El tablero lo muestra sin leer, y leerlo lo marca.
    const board = async () =>
      ((await req("GET", `/v1/merchants/${merchantId}/orders`, { token: owner })).json() as Array<{ id: string; chatUnread: number }>).find(
        (x) => x.id === o.id,
      )!;
    expect((await board()).chatUnread).toBe(1);
    const read = (await merchantChat(o.id)).json();
    expect(read.counterpart).toBe("Ana");
    expect(read.messages[0]).toMatchObject({ from: "CUSTOMER", mine: false });
    expect((await board()).chatUnread).toBe(0);

    expect((await merchantSays(o.id, "¡Dale! Sale en 10")).statusCode).toBe(200);
    expect((await track(o)).chat).toEqual({ merchant: { open: true, unread: 1 }, courier: null });
    await customerChat(o, "MERCHANT");
    expect((await track(o)).chat.merchant.unread).toBe(0);
  });

  it("un aviso por tanda: no se repite mientras la otra parte no leyó", async () => {
    const o = await placeOrder();
    await customerSays(o, "MERCHANT", "Hola");
    await customerSays(o, "MERCHANT", "¿Están?");
    let pushes = await chatPushes(o.id);
    expect(pushes.filter((p) => p.status === "PENDING")).toHaveLength(1);
    expect(pushes[0]).toMatchObject({ audience: "MERCHANT" });
    await merchantChat(o.id);
    await customerSays(o, "MERCHANT", "Gracias");
    pushes = await chatPushes(o.id);
    expect(pushes.filter((p) => p.status === "PENDING")).toHaveLength(1);
    expect(pushes).toHaveLength(2);
  });

  it("solo el comercio del pedido y el cliente con su token; terminado, queda para leer", async () => {
    const o = await placeOrder();
    expect((await merchantChat(o.id, stranger)).statusCode).toBe(404);
    expect((await customerChat({ id: o.id, token: "x".repeat(40) }, "MERCHANT")).statusCode).toBe(404);
    // Sin repartidor todavía, no hay conversación con él.
    expect((await customerChat(o, "COURIER")).statusCode).toBe(404);

    await customerSays(o, "MERCHANT", "Hola");
    expect((await transition(o.id, "REJECTED", "Nos quedamos sin helado")).statusCode).toBe(200);
    expect((await customerChat(o, "MERCHANT")).json()).toMatchObject({ open: false });
    const late = await customerSays(o, "MERCHANT", "¿Por qué?");
    expect(late.statusCode).toBe(409);
    expect(late.json().error.details?.reason ?? late.json().error.reason).toBe("CHAT_CLOSED");
  });
});

describe("chat con el repartidor (ADR 0058)", () => {
  it("desde que toma el envío hasta que lo entrega; el cliente ve solo su primer nombre", async () => {
    const o = await placeOrder();
    await transition(o.id, "ACCEPTED");
    const deliveryId = (await req("POST", `/v1/merchants/${merchantId}/orders/${o.id}/delivery`, { token: owner })).json().dispatch.id as string;
    expect((await req("GET", `/v1/courier/deliveries/${deliveryId}/chat`, { token: courier })).statusCode).toBe(404);
    expect((await req("POST", `/v1/courier/offers/${deliveryId}/accept`, { token: courier })).statusCode).toBe(200);

    expect((await track(o)).chat.courier).toEqual({ open: true, unread: 0, name: "Juan" });
    const sent = await customerSays(o, "COURIER", "Estoy en la puerta");
    expect(sent.json()).toMatchObject({ counterpart: "Juan", open: true });
    const [push] = (await chatPushes(o.id)).filter((p) => p.audience === "COURIER");
    const [profile] = await ctx.db.select().from(courierProfiles).where(eq(courierProfiles.displayName, "Juan Pérez"));
    expect(push).toMatchObject({ courierId: profile!.id });

    const mine = (await req("GET", "/v1/courier/deliveries", { token: courier })).json() as Array<{ id: string; chatUnread: number }>;
    expect(mine.find((d) => d.id === deliveryId)!.chatUnread).toBe(1);
    const chat = (await req("GET", `/v1/courier/deliveries/${deliveryId}/chat`, { token: courier })).json();
    expect(chat).toMatchObject({ counterpart: "Ana", open: true });
    expect(chat.messages).toHaveLength(1);
    // Otro repartidor no lo ve.
    expect((await req("GET", `/v1/courier/deliveries/${deliveryId}/chat`, { token: otherCourier })).statusCode).toBe(404);

    const reply = await req("POST", `/v1/courier/deliveries/${deliveryId}/chat`, {
      token: courier,
      payload: { body: "Llego en 5. Si no, escribime al +54 9 3491 555000" },
    });
    expect(reply.json().messages.at(-1)).toMatchObject({ from: "COURIER", mine: true, hidden: true });
    expect(reply.json().messages.at(-1).body).not.toContain("555000");
    const customerPush = (await chatPushes(o.id)).find((p) => p.audience === "CUSTOMER");
    expect(customerPush?.payload).toMatchObject({ title: "Juan te escribió", url: `/chat/${o.id}?thread=COURIER` });

    // El comercio no ve la conversación con el repartidor.
    expect((await merchantChat(o.id)).json().messages.every((m: { from: string }) => m.from !== "COURIER")).toBe(true);
  });
});

describe("reintentos y leídos (ADR 0113)", () => {
  it("un reintento con la misma clave no duplica el mensaje ni el aviso", async () => {
    const o = await placeOrder();
    const say = (body: string, clientKey: string) =>
      req("POST", `/v1/public/orders/${o.id}/chat/MERCHANT`, { headers: { "x-order-token": o.token }, payload: { body, clientKey } });
    // A la vez, como un reintento que alcanza al primero.
    const both = await Promise.all([say("Estoy en la puerta", "clave-0001"), say("Estoy en la puerta", "clave-0001")]);
    expect(both.map((r) => r.statusCode)).toEqual([200, 200]);
    expect((await say("Estoy en la puerta", "clave-0001")).json().messages).toHaveLength(1);
    expect(await chatPushes(o.id)).toHaveLength(1);
    // Otra clave es otro mensaje, aunque diga lo mismo.
    expect((await say("Estoy en la puerta", "clave-0002")).json().messages).toHaveLength(2);
    // La clave es de quien escribe: el comercio puede usar la misma.
    const reply = await req("POST", `/v1/merchants/${merchantId}/orders/${o.id}/chat`, { token: owner, payload: { body: "Voy", clientKey: "clave-0001" } });
    expect(reply.json().messages).toHaveLength(3);
  });

  it("un mensaje que se guarda mientras el otro lee queda sin leer y avisa", async () => {
    const o = await placeOrder();
    const before = new Date();
    await customerSays(o, "MERCHANT", "Hola");
    await merchantChat(o.id);
    // Se empezó a mandar antes de que el comercio leyera y se guarda después.
    await sendCustomerMessage(ctx.db, o.id, o.token, "test-order-token-secret", "MERCHANT", "¿Están?", null, before);
    const board = (await req("GET", `/v1/merchants/${merchantId}/orders`, { token: owner })).json() as Array<{ id: string; chatUnread: number }>;
    expect(board.find((x) => x.id === o.id)!.chatUnread).toBe(1);
    expect((await chatPushes(o.id)).filter((p) => p.audience === "MERCHANT")).toHaveLength(2);
    expect((await merchantChat(o.id)).json().messages.map((m: { body: string }) => m.body)).toEqual(["Hola", "¿Están?"]);
  });
});

describe("bloquear y denunciar (ADR 0112)", () => {
  const withCourier = async () => {
    const o = await placeOrder();
    await transition(o.id, "ACCEPTED");
    const deliveryId = (await req("POST", `/v1/merchants/${merchantId}/orders/${o.id}/delivery`, { token: owner })).json().dispatch.id as string;
    expect((await req("POST", `/v1/courier/offers/${deliveryId}/accept`, { token: courier })).statusCode).toBe(200);
    return { o, deliveryId };
  };
  const customerBlocks = (o: { id: string; token: string }, thread: string, blocked: boolean) =>
    req("PUT", `/v1/public/orders/${o.id}/chat/${thread}/block`, { headers: { "x-order-token": o.token }, payload: { blocked } });
  const courierSays = (id: string, body: string) => req("POST", `/v1/courier/deliveries/${id}/chat`, { token: courier, payload: { body } });
  const courierBlocks = (id: string, blocked: boolean, token = courier) => req("PUT", `/v1/courier/deliveries/${id}/chat/block`, { token, payload: { blocked } });

  it("bloquear corta la conversación para los dos y cada uno deshace solo lo suyo", async () => {
    const { o, deliveryId } = await withCourier();
    await customerSays(o, "COURIER", "Hola");
    const blocked = await customerBlocks(o, "COURIER", true);
    expect(blocked.json()).toMatchObject({ open: false, blocked: "MINE" });
    expect((await chatPushes(o.id)).filter((p) => p.audience === "COURIER" && p.status === "PENDING")).toHaveLength(0);

    const refused = await courierSays(deliveryId, "¿Hola?");
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.details.reason).toBe("CHAT_BLOCKED");
    expect((await customerSays(o, "COURIER", "Hola")).statusCode).toBe(409);
    // El repartidor no puede quitar el bloqueo del cliente.
    expect((await courierBlocks(deliveryId, false)).json()).toMatchObject({ open: false, blocked: "OTHER" });
    // La conversación con el comercio sigue igual.
    expect((await customerChat(o, "MERCHANT")).json()).toMatchObject({ open: true, blocked: null });

    expect((await customerBlocks(o, "COURIER", false)).json()).toMatchObject({ open: true, blocked: null });
    expect((await courierSays(deliveryId, "Llego en 5")).statusCode).toBe(200);
  });

  it("vale también en otro pedido con la misma persona", async () => {
    const first = await placeOrder();
    await customerBlocks(first, "MERCHANT", true);
    const second = await placeOrder();
    expect((await customerChat(second, "MERCHANT")).json()).toMatchObject({ open: false, blocked: "MINE" });
    expect((await merchantSays(second.id, "Hola")).statusCode).toBe(409);
    // Se puede deshacer desde cualquiera de los dos.
    await customerBlocks(second, "MERCHANT", false);
    expect((await customerChat(first, "MERCHANT")).json()).toMatchObject({ open: true, blocked: null });
  });

  it("la denuncia llega al admin con la conversación, y se resuelve una sola vez", async () => {
    const { o, deliveryId } = await withCourier();
    await courierSays(deliveryId, "Algo feo");
    const url = `/v1/public/orders/${o.id}/chat/COURIER/report`;
    const headers = { "x-order-token": o.token };
    expect((await req("POST", url, { headers, payload: { reason: "INSULTS" } })).statusCode).toBe(204);
    // De nuevo: se actualiza, no se duplica.
    expect((await req("POST", url, { headers, payload: { reason: "HARASSMENT", note: "Me insultó" } })).statusCode).toBe(204);
    expect((await req("POST", `/v1/courier/deliveries/${deliveryId}/chat/report`, { token: courier, payload: { reason: "OTHER" } })).statusCode).toBe(204);
    expect((await req("POST", `/v1/courier/deliveries/${deliveryId}/chat/report`, { token: otherCourier, payload: { reason: "OTHER" } })).statusCode).toBe(404);

    const open = async () =>
      ((await req("GET", "/v1/admin/chat-reports", { token: admin })).json() as Array<{ id: string; reporter: string; order: { id: string } }>).filter((r) => r.order.id === o.id);
    const reports = await open();
    expect(reports).toHaveLength(2);
    const mine = reports.find((r) => r.reporter === "CUSTOMER")!;
    expect(mine).toMatchObject({ reason: "HARASSMENT", note: "Me insultó", thread: "COURIER", courier: { name: "Juan Pérez" }, messages: [{ from: "COURIER", body: "Algo feo" }] });

    const resolve = () => req("POST", `/v1/admin/chat-reports/${mine.id}/resolve`, { token: admin, payload: { resolution: "Suspendimos al repartidor" } });
    expect((await resolve()).statusCode).toBe(204);
    expect((await resolve()).statusCode).toBe(404);
    expect(await open()).toHaveLength(1);
  });
});

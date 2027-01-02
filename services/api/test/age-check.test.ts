import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";

import { customerProfiles, deliveries, notificationOutbox, orderItems, orders } from "../src/db/schema";
import { courierUpdateStatus } from "../src/modules/deliveries/service";
import { bearer, createTestContext, type TestContext } from "./helpers";

/** Entregar algo +18 exige contestar por el DNI, y lo que no se entrega no se cobra (spec 001). */

let ctx: TestContext;
let owner: string;
let buyer: string;
let courier: { token: string; userId: string };
let merchantId: string;
let branchId: string;
let zoneId: string;
let beer: string;
let burger: string;
let seq = 0;

type Body = Record<string, unknown>;
const req = (method: "GET" | "POST" | "PUT" | "PATCH", url: string, token: string, payload?: Body, headers: Record<string, string> = {}) =>
  ctx.app.inject({ method, url, headers: { ...bearer(token), ...headers }, ...(payload && { payload }) });
const ok = async (...args: Parameters<typeof req>) => {
  const res = await req(...args);
  expect(res.statusCode, res.body).toBeLessThan(300);
  return res.json();
};

beforeAll(async () => {
  ctx = await createTestContext({ orders: { acceptTimeoutMs: 900_000, expirySweepMs: 0, requireCourierAgeCheck: true } });
  const admin = await ctx.adminToken();
  buyer = await ctx.customerToken();
  await ok("PUT", "/v1/customer/me/birth-date", buyer, { birthDate: "1990-03-05" });
  owner = (await ctx.tokenFor()).token;
  courier = await ctx.tokenFor();
  const cityId = (await ok("POST", "/v1/admin/cities", admin, { name: "Tostado", province: "Santa Fe" })).id;
  const rubro = (await ok("POST", "/v1/admin/categories", admin, { kind: "MERCHANT", name: "Kioscos" })).id;
  merchantId = (await ok("POST", "/v1/merchants", owner, { displayName: "Kiosco Sol", legalName: "Ana Sol", taxId: "20-12345678-6", categoryId: rubro, contactPhone: "3491 123456" })).id;
  branchId = (await ok("POST", `/v1/merchants/${merchantId}/branches`, owner, { name: "Centro", cityId, addressLine: "San Martín 1", acceptsPickup: true, acceptsDelivery: true })).id;
  await ok("PUT", `/v1/merchants/${merchantId}/branches/${branchId}/hours`, owner, { ranges: Array.from({ length: 7 }, (_, weekday) => ({ weekday, opensAt: "00:00", closesAt: "24:00" })) });
  zoneId = (await ok("POST", `/v1/merchants/${merchantId}/branches/${branchId}/zones`, owner, { name: "Norte", feeMinor: 100_000 })).id;
  const product = async (name: string, priceMinor: number) =>
    (await ok("POST", `/v1/merchants/${merchantId}/menu/products`, owner, { name, priceMinor, variants: [], modifierGroups: [] })).id as string;
  beer = await product("Cerveza Quilmes", 300_000);
  burger = await product("Hamburguesa", 700_000);
  const remove = await ctx.placeholderProduct(merchantId);
  await ok("POST", `/v1/merchants/${merchantId}/submit`, owner);
  await ok("POST", `/v1/admin/merchants/${merchantId}/approve`, admin);
  await remove();
  const courierId = (await ok("POST", "/v1/courier/profile", courier.token, { displayName: "Juan", phone: "3491 555-000", vehicle: "MOTO", cityId })).id;
  await ok("POST", `/v1/admin/couriers/${courierId}/review`, admin, { status: "APPROVED" });
  await ok("PATCH", "/v1/courier/me", courier.token, { available: true });
});
afterAll(() => ctx.close());

const go = (orderId: string, to: string, extra: Body = {}) => req("POST", `/v1/merchants/${merchantId}/orders/${orderId}/transition`, owner, { to, ...extra });
const place = async (fulfillment: "PICKUP" | "DELIVERY", products: string[]) => {
  const { order } = await ok(
    "POST",
    "/v1/public/orders",
    buyer,
    {
      merchantSlug: "kiosco-sol",
      branchId,
      fulfillmentType: fulfillment,
      ...(fulfillment === "DELIVERY" && { deliveryZoneId: zoneId, deliveryAddress: { line: "Belgrano 456" } }),
      items: products.map((productId) => ({ productId, modifiers: [], quantity: 1 })),
      ageConfirmed: true,
    },
    { "idempotency-key": `age-check-${++seq}-${Date.now()}` },
  );
  expect((await go(order.id, "ACCEPTED")).statusCode).toBe(200);
  return order.id as string;
};
/** En la puerta: retirado por el repartidor y sin PIN, para mirar solo el DNI. */
const atTheDoor = async (products: string[]) => {
  const orderId = await place("DELIVERY", products);
  const deliveryId = (await ok("POST", `/v1/merchants/${merchantId}/orders/${orderId}/delivery`, owner, { requirePin: false })).dispatch.id as string;
  await ok("POST", `/v1/courier/offers/${deliveryId}/accept`, courier.token);
  const picked = await mark(deliveryId, "PICKED_UP");
  expect(picked.statusCode, picked.body).toBe(200);
  return { orderId, deliveryId, delivery: picked.json() };
};
const mark = (deliveryId: string, to: string, extra: Body = {}) =>
  req("POST", `/v1/courier/deliveries/${deliveryId}/status`, courier.token, { to, eventId: `evento-${++seq}-${Date.now()}`, ...extra });
const orderRow = async (id: string) => (await ctx.db.select().from(orders).where(eq(orders.id, id)))[0]!;
const pending = async (orderId: string) =>
  (await ctx.db.select().from(notificationOutbox).where(eq(notificationOutbox.orderId, orderId))).filter((n) => n.status === "PENDING");
const balance = async (deliveryId: string) => (await ctx.db.select().from(deliveries).where(eq(deliveries.id, deliveryId)))[0]!.cashToCollectMinor;

it("el pedido guarda qué era +18 al pedirlo", async () => {
  const id = await place("PICKUP", [beer, burger]);
  const items = await ctx.db.select({ name: orderItems.productName, adult: orderItems.ageRestricted }).from(orderItems).where(eq(orderItems.orderId, id));
  expect(items).toEqual(expect.arrayContaining([{ name: "Cerveza Quilmes", adult: true }, { name: "Hamburguesa", adult: false }]));
});

it("el repartidor no termina sin contestar; con el DNI visto cobra todo y queda registrado", async () => {
  const { orderId, deliveryId, delivery } = await atTheDoor([beer, burger]);
  expect(delivery).toMatchObject({ ageCheck: { amountMinor: 300_000, everything: false }, cashToCollectMinor: 1_100_000 });
  const missing = await mark(deliveryId, "DELIVERED");
  expect([missing.statusCode, missing.json().error.details.reason]).toEqual([409, "AGE_CHECK_REQUIRED"]);
  expect((await mark(deliveryId, "DELIVERED", { ageCheck: "VERIFIED" })).json()).toMatchObject({ status: "DELIVERED", cashToCollectMinor: 1_100_000 });
  expect(await orderRow(orderId)).toMatchObject({ status: "DELIVERED", ageCheckResult: "VERIFIED", ageCheckBy: "COURIER", ageCheckUserId: courier.userId, ageCheckAt: expect.any(Date) });
});

it("sin DNI deja el resto, no cobra lo +18 y se enteran los tres", async () => {
  const { orderId, deliveryId } = await atTheDoor([beer, burger]);
  const res = await mark(deliveryId, "DELIVERED", { ageCheck: "NO_ID" });
  expect(res.json()).toMatchObject({ status: "DELIVERED", cashToCollectMinor: 800_000 });
  expect(await orderRow(orderId)).toMatchObject({ status: "DELIVERED", ageCheckResult: "NO_ID" });
  const balances = JSON.stringify(await ok("GET", "/v1/courier/balances", courier.token));
  expect(balances).toContain(String(100_000 * 2 - 1_100_000 - 800_000)); // dos envíos cobrados menos el efectivo que tiene
  const notices = await pending(orderId);
  const to = (audience: string) => notices.filter((n) => n.audience === audience).map((n) => `${n.payload.title} ${n.payload.body}`).join("|");
  expect(to("CUSTOMER")).toContain("sin lo +18");
  expect(to("CUSTOMER")).not.toContain("¡Llegó tu pedido!");
  expect(to("MERCHANT")).toContain("Vuelve lo +18");
  expect(to("ADMIN")).toContain("+18 sin entregar");
});

it("si todo era +18, no se entrega nada", async () => {
  const { orderId, deliveryId } = await atTheDoor([beer]);
  expect((await mark(deliveryId, "DELIVERED", { ageCheck: "MINOR" })).json()).toMatchObject({ status: "DELIVERY_FAILED" });
  expect(await orderRow(orderId)).toMatchObject({ status: "DELIVERY_FAILED", ageCheckResult: "MINOR", statusReason: expect.stringContaining("menor de 18") });
});

it("una versión vieja de la app puede terminar mientras no se exija", async () => {
  const { orderId, deliveryId } = await atTheDoor([beer, burger]);
  await courierUpdateStatus(ctx.db, courier.userId, deliveryId, { to: "DELIVERED", eventId: "app-vieja-1" });
  expect(await orderRow(orderId)).toMatchObject({ status: "DELIVERED", ageCheckResult: null });
  expect(await balance(deliveryId)).toBe(1_100_000);
});

it("sin nada +18 no se pregunta ni se guarda", async () => {
  const { orderId, deliveryId, delivery } = await atTheDoor([burger]);
  expect(delivery.ageCheck).toBeNull();
  expect((await mark(deliveryId, "DELIVERED", { ageCheck: "NO_ID" })).json()).toMatchObject({ status: "DELIVERED", cashToCollectMinor: 800_000 });
  expect((await orderRow(orderId)).ageCheckResult).toBeNull();
});

it("en el retiro lo confirma el comercio; si todo era +18, el pedido se cancela", async () => {
  const pickup = async (items: string[]) => {
    const id = await place("PICKUP", items);
    expect((await go(id, "READY")).statusCode).toBe(200);
    return id;
  };
  const mixed = await pickup([beer, burger]);
  expect((await go(mixed, "PICKED_UP")).json().error.details.reason).toBe("AGE_CHECK_REQUIRED");
  expect((await go(mixed, "PICKED_UP", { ageCheck: "NO_ADULT" })).json()).toMatchObject({ status: "PICKED_UP", ageCheck: { result: "NO_ADULT", by: "MERCHANT" }, adult: { amountMinor: 300_000 } });
  const only = await pickup([beer]);
  expect((await go(only, "PICKED_UP", { ageCheck: "MINOR" })).json()).toMatchObject({ status: "CANCELLED", statusReason: expect.stringContaining("menor de 18") });
});

it("cuando lo lleva el comercio, también", async () => {
  const id = await place("DELIVERY", [beer]);
  for (const to of ["READY", "PICKED_UP_BY_COURIER"]) expect((await go(id, to)).statusCode).toBe(200);
  expect((await go(id, "DELIVERED")).statusCode).toBe(409);
  expect((await go(id, "DELIVERED", { ageCheck: "VERIFIED" })).json()).toMatchObject({ status: "DELIVERED", ageCheck: { result: "VERIFIED" } });
});

it("borrar la cuenta borra la fecha de nacimiento", async () => {
  const token = await ctx.customerToken();
  await ok("PUT", "/v1/customer/me/birth-date", token, { birthDate: "1971-02-03" });
  const left = async () => (await ctx.db.select({ d: customerProfiles.birthDate }).from(customerProfiles)).filter((p) => p.d === "1971-02-03").length;
  expect(await left()).toBe(1);
  const res = await ctx.app.inject({ method: "DELETE", url: "/v1/customer/me", headers: bearer(token) });
  expect(res.statusCode, res.body).toBeLessThan(300);
  expect(await left()).toBe(0);
});

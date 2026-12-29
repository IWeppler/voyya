import { PLATFORM_CREDIT } from "@pedilo/domain";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { auditLogs, orders, platformPromotionRedemptions as redemptions } from "../src/db/schema";
import { bearer, createTestContext, type TestContext } from "./helpers";

/** Pedidos falsos con promos que paga Voyya (ADR 0129). */

let ctx: TestContext;
let admin: string;
let owner: string;
let merchantId: string;
let cityId: string;
let branchId: string;
let pizza: string; // $9.000
let seq = 0;

type Body = Record<string, unknown>;
const req = (method: "GET" | "POST" | "PUT" | "PATCH", url: string, opts: { token?: string; payload?: Body; headers?: Record<string, string> } = {}) =>
  ctx.app.inject({
    method,
    url,
    headers: { ...(opts.token && bearer(opts.token)), ...opts.headers },
    ...(opts.payload !== undefined && { payload: opts.payload }),
  });

const orderBody = (items: Array<[string, number]>, couponCode?: string) => ({
  merchantSlug: "pizzeria-promo",
  branchId,
  fulfillmentType: "PICKUP",
  items: items.map(([productId, quantity]) => ({ productId, modifiers: [], quantity })),
  ...(couponCode && { couponCode }),
});
const placeOrder = (token: string, items: Array<[string, number]>, couponCode?: string) =>
  req("POST", "/v1/public/orders", { token, headers: { "idempotency-key": `promo-${++seq}-${Date.now()}` }, payload: orderBody(items, couponCode) });
// Cada cliente con su número: las promos con límite cuentan también por teléfono (ADR 0077).
let phoneSeq = 0;
const newCustomer = (phone = `3491 ${String(600_000 + ++phoneSeq)}`) => ctx.customerToken({ phone });
const quote = (token: string, items: Array<[string, number]>, couponCode?: string) =>
  req("POST", "/v1/public/orders/quote", { token, payload: orderBody(items, couponCode) });

beforeAll(async () => {
  ctx = await createTestContext();
  admin = await ctx.adminToken();
  owner = (await ctx.tokenFor()).token;
  cityId = (await req("POST", "/v1/admin/cities", { token: admin, payload: { name: "Tostado", province: "Santa Fe" } })).json().id;
  const rubro = (await req("POST", "/v1/admin/categories", { token: admin, payload: { kind: "MERCHANT", name: "Gastronomía" } })).json().id;
  merchantId = (
    await req("POST", "/v1/merchants", {
      token: owner,
      payload: { displayName: "Pizzería Promo", legalName: "Ana Gómez", taxId: "20-12345678-6", categoryId: rubro, contactPhone: "3491 123456" },
    })
  ).json().id;
  branchId = (
    await req("POST", `/v1/merchants/${merchantId}/branches`, {
      token: owner,
      payload: { name: "Centro", cityId, addressLine: "San Martín 123", phone: "3491 111222", acceptsPickup: true, acceptsDelivery: false },
    })
  ).json().id;
  const allDay = Array.from({ length: 7 }, (_, weekday) => ({ weekday, opensAt: "00:00", closesAt: "24:00" }));
  await req("PUT", `/v1/merchants/${merchantId}/branches/${branchId}/hours`, { token: owner, payload: { ranges: allDay } });
  const removePlaceholder = await ctx.placeholderProduct(merchantId);
  await req("POST", `/v1/merchants/${merchantId}/submit`, { token: owner });
  await req("POST", `/v1/admin/merchants/${merchantId}/approve`, { token: admin });
  await removePlaceholder();
  const product = async (name: string, priceMinor: number) =>
    (await req("POST", `/v1/merchants/${merchantId}/menu/products`, { token: owner, payload: { name, priceMinor, variants: [], modifierGroups: [] } })).json()
      .id as string;
  pizza = await product("Muzzarella", 900_000);
  await platform({ kind: "AUTO", title: "Finde Voyya", benefit: "FIXED", value: 100_000 });
  await platform({ kind: "COUPON", code: "VOYYA10", title: "Cupón Voyya", benefit: "PERCENT", value: 10 });
});
afterAll(() => ctx.close());

const platform = (payload: Body) => req("POST", "/v1/admin/platform-promotions", { token: admin, payload });
const balance = async () => (await req("GET", `/v1/merchants/${merchantId}/billing`, { token: owner })).json().balanceMinor as number;
const held = async () => (await req("GET", "/v1/admin/platform-credits", { token: admin })).json() as Array<{ orderId: string; reasons: string[]; discountMinor: number }>;
const decide = (orderIds: string[], approve: boolean, note?: string, token = admin) =>
  req("POST", "/v1/admin/platform-credits/decide", { token, payload: { orderIds, approve, ...(note && { note }) } });
const mine = async () => (await req("GET", `/v1/merchants/${merchantId}/platform-credits`, { token: owner })).json();

/** Pide, le pone `minutes` de antigüedad y lo completa. */
async function complete(token: string, minutes = 20): Promise<string> {
  const res = await placeOrder(token, [[pizza, 1]]);
  expect(res.statusCode, res.body).toBe(201);
  const id = res.json().order.id as string;
  expect(res.json().order.platformDiscountMinor).toBe(100_000);
  await ctx.db.update(orders).set({ createdAt: new Date(Date.now() - minutes * 60 * 1000) }).where(eq(orders.id, id));
  for (const to of ["ACCEPTED", "READY", "PICKED_UP"]) {
    const moved = await req("POST", `/v1/merchants/${merchantId}/orders/${id}/transition`, { token: owner, payload: { to } });
    expect(moved.statusCode, moved.body).toBe(200);
  }
  return id;
}

describe("pedidos falsos con promos de Voyya (ADR 0129)", () => {
  it("quien es del comercio no recibe la promo ahí, ni con otra cuenta y el teléfono del local", async () => {
    // El teléfono del comercio y el de la sucursal, escritos distinto.
    for (const phone of ["+54 9 3491 123-456", "3491 111 222"]) {
      const token = await newCustomer(phone);
      expect((await quote(token, [[pizza, 1]])).json()).toMatchObject({ platformDiscountMinor: 0, platformPromotion: null });
      expect((await quote(token, [[pizza, 1]], "VOYYA10")).json().couponError).toMatchObject({ reason: "COUPON_NOT_APPLICABLE" });
      expect((await placeOrder(token, [[pizza, 1]], "VOYYA10")).statusCode).toBe(409);
    }
    expect((await quote(await newCustomer(), [[pizza, 1]])).json().platformDiscountMinor).toBe(100_000);
  });

  it("un pedido normal se acredita solo", async () => {
    const before = await balance();
    const id = await complete(await newCustomer());
    expect((await balance()) - before).toBe(-100_000);
    expect((await held()).some((h) => h.orderId === id)).toBe(false);
  });

  it("completado demasiado rápido queda en revisión; al aprobarlo se acredita una sola vez", async () => {
    const before = await balance();
    const id = await complete(await newCustomer(), 0);
    expect(await balance()).toBe(before);
    expect(await held()).toMatchObject([{ orderId: id, reasons: ["TOO_FAST"], discountMinor: 100_000 }]);
    expect((await req("GET", "/v1/admin/pending", { token: admin })).json().platformCredits).toBe(1);
    expect(await mine()).toEqual({ held: { orders: 1, amountMinor: 100_000 }, rejected: [] });

    expect((await decide([id], true, undefined, owner)).statusCode).toBe(403);
    expect((await decide([id], true)).json()).toEqual({ decided: 1 });
    expect((await balance()) - before).toBe(-100_000);
    expect((await decide([id], true)).json().error.details.reason).toBe("NOT_HELD");
    expect((await balance()) - before).toBe(-100_000);
    expect(await ctx.db.select().from(auditLogs).where(and(eq(auditLogs.entityId, id), eq(auditLogs.action, "platform_credit.approve")))).toHaveLength(1);
  });

  it("dos cuentas con el mismo teléfono: se revisa; rechazarlo pide motivo y no acredita", async () => {
    await complete(await newCustomer("3491 909090"));
    const before = await balance();
    const id = await complete(await newCustomer("+54 3491 90-90-90"));
    expect(await held()).toMatchObject([{ orderId: id, reasons: ["SHARED_ACCOUNTS"] }]);
    expect((await decide([id], false)).statusCode).toBe(400);
    expect((await decide([id], false, "El cliente dice que no pidió")).statusCode).toBe(200);
    expect(await balance()).toBe(before);
    expect(await held()).toEqual([]);
    expect(await mine()).toMatchObject({ held: { orders: 0 }, rejected: [{ orderId: id, amountMinor: 100_000, note: "El cliente dice que no pidió" }] });
    // Lo rechazado no cuenta como pagado por Voyya.
    const paid = (await ctx.db.select().from(redemptions)).filter((r) => r.creditStatus === "CREDITED").length * 100_000;
    const promo = ((await req("GET", "/v1/admin/platform-promotions", { token: admin })).json() as Array<{ kind: string; fundedMinor: number }>).find((p) => p.kind === "AUTO")!;
    expect(promo.fundedMinor).toBe(paid);
  });

  it("sin tarjeta, pasado el límite semanal cada crédito espera; los que aprobó el admin no lo gastan", async () => {
    const auto = (await ctx.db.select().from(redemptions)).filter((r) => r.creditStatus === "CREDITED" && !r.creditReviewedAt).length;
    // Completa el cupo de la semana sin repetir todo el recorrido.
    for (let i = auto; i < PLATFORM_CREDIT.maxOfflinePerWeek - 1; i++) {
      const id = (await placeOrder(await newCustomer(), [[pizza, 1]])).json().order.id as string;
      await ctx.db.update(redemptions).set({ creditStatus: "CREDITED", creditAt: new Date() }).where(eq(redemptions.orderId, id));
      await ctx.db.update(orders).set({ status: "PICKED_UP" }).where(eq(orders.id, id));
    }
    await complete(await newCustomer());
    expect(await held()).toEqual([]);
    const over = await complete(await newCustomer());
    expect(await held()).toMatchObject([{ orderId: over, reasons: ["WEEKLY_LIMIT"] }]);
    // Una semana después vuelve a haber lugar.
    await ctx.db.update(redemptions).set({ creditAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) }).where(eq(redemptions.creditStatus, "CREDITED"));
    await complete(await newCustomer());
    expect(await held()).toHaveLength(1);
  });
});

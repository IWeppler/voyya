import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cities, menuSections, orderEvents, orderItems, orders, products, productVariants } from "../src/db/schema";
import { bearer, createTestContext, type TestContext } from "./helpers";

let ctx: TestContext;
let buyer: string;
let admin: string;
let cityId: string;
let otherCityId: string;
let categoryId: string;
let template: typeof orders.$inferSelect;
let pizzaId: string;
let burgerId: string;
let recentCompletionId: string;
let variantId: string;
const excluded: string[] = [];
const now = new Date();
const day = 24 * 60 * 60 * 1000;
type Shop = { id: string; slug: string; displayName: string; branchId: string; owner: string };
type Popular = { productId: string; orderCount: number; imageUrl: string | null; fromPriceMinor: number; merchant: { slug: string } };

async function request(method: "GET" | "POST" | "PUT", path: string, token?: string, payload?: Record<string, unknown>) {
  return ctx.app.inject({ method, url: path, ...(token && { headers: bearer(token) }), ...(payload !== undefined && { payload }) });
}

async function shop(name: string, taxId: string, city: string, approve = true): Promise<Shop> {
  const owner = (await ctx.tokenFor()).token;
  const created = await request("POST", "/v1/merchants", owner, { displayName: name, legalName: name, taxId, categoryId, contactPhone: "3491 555123" });
  expect(created.statusCode).toBe(201);
  const merchant = created.json();
  const branch = await request("POST", `/v1/merchants/${merchant.id}/branches`, owner, { name: "Centro", cityId: city, addressLine: "San Martín 123", acceptsPickup: true });
  expect(branch.statusCode).toBe(201);
  await request("PUT", `/v1/merchants/${merchant.id}/branches/${branch.json().id}/hours`, owner, { ranges: Array.from({ length: 7 }, (_, weekday) => ({ weekday, opensAt: "00:00", closesAt: "24:00" })) });
  if (approve) {
    const removePlaceholder = await ctx.placeholderProduct(merchant.id);
    expect((await request("POST", `/v1/merchants/${merchant.id}/submit`, owner)).statusCode).toBe(200);
    expect((await request("POST", `/v1/admin/merchants/${merchant.id}/approve`, admin)).statusCode).toBe(200);
    await removePlaceholder();
  }
  return { ...merchant, owner, branchId: branch.json().id };
}

async function product(merchant: Shop, name: string, extra: Partial<typeof products.$inferInsert> = {}) {
  const [row] = await ctx.db.insert(products).values({ merchantId: merchant.id, name, priceMinor: 150000, ...extra }).returning();
  return row!.id;
}

async function sales(merchant: Shop, productId: string, count: number, opts: {
  status?: "PICKED_UP" | "PLACED" | "CANCELLED"; at?: Date; createdAt?: Date; quantity?: number; duplicateLines?: boolean; duplicateEvents?: boolean;
} = {}) {
  for (let index = 0; index < count; index++) {
    const id = randomUUID();
    const quantity = opts.quantity ?? 1;
    const lines = opts.duplicateLines ? 2 : 1;
    const total = 150000 * quantity * lines;
    const status = opts.status ?? "PICKED_UP";
    await ctx.db.insert(orders).values({ ...template, id, idempotencyKey: randomUUID(), merchantId: merchant.id, branchId: merchant.branchId,
      merchantName: merchant.displayName, merchantSlug: merchant.slug, code: `P-${id.slice(0, 6)}`, status,
      subtotalMinor: total, totalMinor: total, discountMinor: 0, platformDiscountMinor: 0, serviceFeeMinor: 0,
      createdAt: opts.createdAt ?? now });
    for (let line = 0; line < lines; line++) {
      await ctx.db.insert(orderItems).values({ orderId: id, productId, productName: "Producto", unitPriceMinor: 150000, quantity, totalMinor: 150000 * quantity });
    }
    if (status !== "PLACED") {
      for (let event = 0; event < (opts.duplicateEvents ? 2 : 1); event++) {
        await ctx.db.insert(orderEvents).values({ orderId: id, fromStatus: "READY_FOR_PICKUP", toStatus: "PICKED_UP", actorType: "SYSTEM", createdAt: opts.at ?? now });
      }
    }
  }
}

beforeAll(async () => {
  ctx = await createTestContext();
  admin = await ctx.adminToken();
  buyer = await ctx.customerToken();
  cityId = (await request("POST", "/v1/admin/cities", admin, { name: "Tostado", province: "Santa Fe" })).json().id;
  otherCityId = (await request("POST", "/v1/admin/cities", admin, { name: "Gálvez", province: "Santa Fe" })).json().id;
  categoryId = (await request("POST", "/v1/admin/categories", admin, { kind: "MERCHANT", name: "Gastronomía", commissionCategory: "GASTRONOMY" })).json().id;
  const pizza = await shop("Pizzería Central", "20-12345678-6", cityId);
  const burgers = await shop("Hamburguesas Sur", "30-71234567-1", cityId);
  pizzaId = await product(pizza, "Pizza de muzzarella");
  burgerId = await product(burgers, "Hamburguesa completa");
  const placed = await ctx.app.inject({ method: "POST", url: "/v1/public/orders", headers: { ...bearer(buyer), "idempotency-key": randomUUID() }, payload: {
    merchantSlug: pizza.slug, branchId: pizza.branchId, fulfillmentType: "PICKUP", items: [{ productId: pizzaId, quantity: 1, modifiers: [] }],
  } });
  expect(placed.statusCode).toBe(201);
  [template] = await ctx.db.select().from(orders).where(eq(orders.id, placed.json().order.id)) as [typeof template];
  await sales(pizza, pizzaId, 3, { duplicateEvents: true });
  await sales(burgers, burgerId, 4);

  const otherBranch = await request("POST", `/v1/merchants/${pizza.id}/branches`, pizza.owner, { name: "Gálvez", cityId: otherCityId, addressLine: "Belgrano 200", acceptsPickup: true });
  expect(otherBranch.statusCode).toBe(201);
  await sales({ ...pizza, branchId: otherBranch.json().id }, pizzaId, 8);
  recentCompletionId = await product(pizza, "Programado completado hoy");
  await sales(pizza, recentCompletionId, 3, { createdAt: new Date(now.getTime() - 20 * day) });
  variantId = await product(pizza, "Pizza con variantes");
  await ctx.db.insert(productVariants).values([
    { productId: variantId, name: "Pausada", priceMinor: 50000, available: false },
    { productId: variantId, name: "Disponible", priceMinor: 250000, available: true },
  ]);
  await sales(pizza, variantId, 5);
  for (let i = 0; i < 4; i++) await sales(pizza, await product(pizza, `Otro popular ${i}`), 3);

  for (const opts of [{ quantity: 20, duplicateLines: true }, { status: "PLACED" as const }, { status: "CANCELLED" as const }, { at: new Date(now.getTime() - 15 * day) }, { at: new Date(now.getTime() + day) }]) {
    const id = await product(pizza, `No elegible ${excluded.length}`);
    excluded.push(id);
    await sales(pizza, id, opts.quantity ? 1 : 6, opts);
  }
  const [section] = await ctx.db.insert(menuSections).values({ merchantId: pizza.id, name: "Oculta", active: false }).returning();
  for (const extra of [{ active: false }, { available: false }, { sectionId: section!.id }]) {
    const id = await product(pizza, `Producto oculto ${excluded.length}`, extra);
    excluded.push(id);
    await sales(pizza, id, 6);
  }
  const unavailable = await product(pizza, "Todas las variantes pausadas");
  excluded.push(unavailable);
  await ctx.db.insert(productVariants).values({ productId: unavailable, name: "Única", priceMinor: 100000, available: false });
  await sales(pizza, unavailable, 6);
  const draft = await shop("Comercio borrador", "20-11111111-2", cityId, false);
  const hidden = await product(draft, "Popular pero no publicado");
  excluded.push(hidden);
  await sales(draft, hidden, 10);
});
afterAll(async () => { await ctx.close(); });

describe("Lo más pedido por ciudad", () => {
  const popular = async (slug: string) => {
    const response = await request("GET", `/v1/public/cities/${slug}/popular-products`);
    expect(response.statusCode).toBe(200);
    return response.json() as Popular[];
  };
  it("limits the ranking to six, ordered by distinct orders with deterministic ties", async () => {
    const list = await popular("tostado");
    expect(list).toHaveLength(6);
    expect(list[0]).toMatchObject({ productId: variantId, orderCount: 5, fromPriceMinor: 250000 });
    expect(list[1]).toMatchObject({ productId: burgerId, orderCount: 4 });
    expect(list.slice(2).map((p) => p.orderCount)).toEqual([3, 3, 3, 3]);
    expect(list.slice(2).map((p) => p.productId)).toEqual(list.slice(2).map((p) => p.productId).sort());
    expect(list.every((p) => !excluded.includes(p.productId))).toBe(true);
  });
  it("does not mix branches in different cities even when they sell the same product", async () => {
    expect(await popular("galvez")).toMatchObject([{ productId: pizzaId, orderCount: 8 }]);
    const tostado = await popular("tostado");
    const pizza = tostado.find((p) => p.productId === pizzaId);
    if (pizza) expect(pizza.orderCount).toBe(3);
    expect(tostado.some((p) => p.orderCount === 11)).toBe(false);
  });
  it("uses completion time, so an old scheduled order completed today can count", async () => {
    // Isolate this candidate to verify its time window independently of the top-six limit.
    const { popularCityProductCounts } = await import("../src/modules/orders/service");
    expect(await popularCityProductCounts(ctx.db, [template.branchId], now)).toContainEqual({ productId: recentCompletionId, orderCount: 3 });
  });
  it("includes popular products without photos", async () => {
    expect((await popular("galvez"))[0]!.imageUrl).toBeNull();
  });
  it("returns no invented ranking for a city without sales and 404 for unknown/inactive cities", async () => {
    await request("POST", "/v1/admin/cities", admin, { name: "Sin ventas", province: "Santa Fe" });
    expect(await popular("sin-ventas")).toEqual([]);
    expect((await request("GET", "/v1/public/cities/no-existe/popular-products")).statusCode).toBe(404);
    await ctx.db.update(cities).set({ active: false }).where(eq(cities.id, otherCityId));
    try { expect((await request("GET", "/v1/public/cities/galvez/popular-products")).statusCode).toBe(404); }
    finally { await ctx.db.update(cities).set({ active: true }).where(eq(cities.id, otherCityId)); }
  });
});

describe("Catálogo de la ciudad para buscar", () => {
  type Indexed = { productId: string; name: string; imageUrl: string | null; fromPriceMinor: number; merchant: { slug: string; openNow: boolean } };
  const index = async (slug: string) => {
    const response = await request("GET", `/v1/public/cities/${slug}/product-index`);
    expect(response.statusCode).toBe(200);
    return response.json() as Indexed[];
  };
  it("lists orderable products with or without photo, from every approved merchant in the city", async () => {
    const list = await index("tostado");
    expect(list.find((p) => p.productId === burgerId)).toMatchObject({ imageUrl: null, fromPriceMinor: 150000, merchant: { openNow: true } });
    expect(list.find((p) => p.productId === variantId)).toMatchObject({ fromPriceMinor: 250000 });
    expect(new Set(list.map((p) => p.productId)).size).toBe(list.length);
  });
  it("says the product type, or null when the merchant did not set one", async () => {
    const type = (await request("POST", "/v1/admin/categories", admin, { kind: "PRODUCT", name: "Hamburguesas" })).json().id as string;
    await ctx.db.update(products).set({ categoryId: type }).where(eq(products.id, burgerId));
    const { listCityProductIndex } = await import("../src/modules/menu/service");
    const [row] = await ctx.db.select({ merchantId: products.merchantId }).from(products).where(eq(products.id, burgerId));
    const list = await listCityProductIndex(ctx.db, [{ id: row!.merchantId, slug: "hamburguesas-sur", displayName: "Hamburguesas Sur", openNow: true }]);
    expect(list.find((p) => p.productId === burgerId)).toMatchObject({ categoryId: type });
    expect((await request("GET", "/v1/public/cities/tostado/product-index")).json()[0]).toHaveProperty("categoryId");
  });
  it("leaves out hidden, unavailable and unpublished products", async () => {
    const names = (await index("tostado")).map((p) => p.name);
    expect(names.some((name) => /^(Producto oculto|Todas las variantes|Popular pero no publicado)/.test(name))).toBe(false);
  });
  it("does not mix cities and answers 404 for an unknown one", async () => {
    expect((await index("galvez")).map((p) => p.merchant.slug)).toEqual(expect.arrayContaining([expect.any(String)]));
    expect((await index("galvez")).some((p) => p.productId === burgerId)).toBe(false);
    expect((await request("GET", "/v1/public/cities/no-existe/product-index")).statusCode).toBe(404);
  });
});

describe("Comercios populares (ADR 0140)", () => {
  it("cuenta personas y no pedidos, y espera a que haya varios con suficientes", async () => {
    const { popularMerchantIds } = await import("../src/modules/orders/service");
    const shops = [await shop("Popular A", "20-22222222-3", cityId), await shop("Popular B", "20-33333333-4", cityId), await shop("Popular C", "20-44444444-5", cityId)];
    const branches = shops.map((s) => s.branchId);
    const buy = async (s: Shop, phones: string[], at = now) => {
      const productId = await product(s, `Producto de ${s.displayName}`);
      for (const customerPhone of phones) {
        const id = randomUUID();
        await ctx.db.insert(orders).values({ ...template, id, idempotencyKey: randomUUID(), merchantId: s.id, branchId: s.branchId, merchantName: s.displayName,
          merchantSlug: s.slug, code: `C-${id.slice(0, 6)}`, status: "PICKED_UP", customerPhone, createdAt: at });
        await ctx.db.insert(orderItems).values({ orderId: id, productId, productName: "Producto", unitPriceMinor: 150000, quantity: 1, totalMinor: 150000 });
        await ctx.db.insert(orderEvents).values({ orderId: id, fromStatus: "READY_FOR_PICKUP", toStatus: "PICKED_UP", actorType: "SYSTEM", createdAt: at });
      }
    };
    const people = (n: number) => Array.from({ length: n }, (_, i) => `349155510${i}`);
    await buy(shops[0]!, people(5));
    await buy(shops[1]!, people(7));
    // Muchos pedidos de la misma persona, escrita de dos formas, son una sola.
    await buy(shops[2]!, [...Array<string>(6).fill("3491 555100"), "+54 9 3491 555-100", ...people(4)]);
    expect(await popularMerchantIds(ctx.db, branches, now)).toEqual([]);
    // Una quinta persona, pero hace más de 14 días, tampoco.
    await buy(shops[2]!, ["3491999999"], new Date(now.getTime() - 15 * day));
    expect(await popularMerchantIds(ctx.db, branches, now)).toEqual([]);
    await buy(shops[2]!, ["3491888888"]);
    const ranked = await popularMerchantIds(ctx.db, branches, now);
    expect(ranked[0]).toBe(shops[1]!.id);
    expect([...ranked].sort()).toEqual(shops.map((s) => s.id).sort());

    const list = (await request("GET", "/v1/public/cities/tostado/merchants")).json() as Array<{ id: string; popularRank: number | null }>;
    expect(list.find((m) => m.id === shops[1]!.id)?.popularRank).toBe(0);
    const filtered = (await request("GET", `/v1/public/cities/tostado/merchants?categoryId=${categoryId}`)).json() as Array<{ popularRank: number | null }>;
    expect(filtered.every((m) => m.popularRank === null)).toBe(true);
  });
});

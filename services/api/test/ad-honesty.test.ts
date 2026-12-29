import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { adDurationLabel, adSavingPercent } from "@pedilo/domain";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { auditLogs, adBanners, adCheckouts, branches, commissionEntries, featuredPlacements, merchants, notificationOutbox, products } from "../src/db/schema";
import { createSecretBox } from "../src/lib/secret-box";
import { applyAdPayment } from "../src/modules/ads/payments";
import { approveBanner, listCityBanners } from "../src/modules/ads/service";
import type { PaymentGateway, ProviderPayment } from "../src/modules/payments/gateway";
import type { PaymentsContext } from "../src/modules/payments/service";
import { bearer, createTestContext, type TestContext } from "./helpers";

/** Publicidad que se ve, pagos devueltos, cupones repetidos y total esperado (ADR 0128). */

const refs: string[] = [];
const paid = new Map<string, ProviderPayment>();
const gateway = {
  createCheckoutPreference: async (_token, input, key) => {
    refs.push(input.externalReference);
    return { id: `pref-${key}`, url: `https://mp.example/checkout/${key}` };
  },
  searchPayments: async (_token, ref) => [...paid.values()].filter((p) => p.externalReference === ref),
} as PaymentGateway;
const payments: PaymentsContext = {
  gateway,
  box: createSecretBox(randomBytes(32).toString("base64")),
  publicKey: "public-key-de-prueba",
  notificationUrl: null,
  platformAccessToken: "voyya-token",
  panelUrl: "http://panel.test",
};

let ctx: TestContext;
let dir: string;
let admin: string;
let owner: string;
let cityId: string;
const ids: string[] = [];
let productId: string;

type Body = Record<string, unknown>;
const req = (method: "GET" | "POST" | "PUT", url: string, opts: { token?: string; payload?: Body } = {}) =>
  ctx.app.inject({ method, url, headers: { ...(opts.token && bearer(opts.token)) }, ...(opts.payload !== undefined && { payload: opts.payload }) });
const mine = (method: "GET" | "POST" | "PUT", path: string, payload?: Body, merchant = 0) =>
  req(method, `/v1/merchants/${ids[merchant]}${path}`, { token: owner, ...(payload && { payload }) });
const DAY = 24 * 60 * 60 * 1000;

async function uploadProductPhoto(id: string, width: number) {
  const bytes = await sharp({ create: { width, height: width, channels: 3, background: "#c33" } }).jpeg().toBuffer();
  const boundary = "----voyya";
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="b.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`),
    bytes,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const url = `/v1/merchants/${ids[0]}/menu/products/${id}/image`;
  const res = await ctx.app.inject({ method: "PUT", url, headers: { ...bearer(owner), "content-type": `multipart/form-data; boundary=${boundary}` }, payload });
  expect(res.statusCode, res.body).toBe(200);
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "voyya-ad-honesty-"));
  ctx = await createTestContext({ media: { driver: "local", dir } }, { payments: { ctx: payments, webhookSecret: "x", panelUrl: "http://panel.test" } });
  admin = await ctx.adminToken();
  owner = (await ctx.tokenFor()).token;
  cityId = (await req("POST", "/v1/admin/cities", { token: admin, payload: { name: "Tostado", province: "Santa Fe" } })).json().id;
  const rubro = (await req("POST", "/v1/admin/categories", { token: admin, payload: { kind: "MERCHANT", name: "Gastronomía" } })).json().id;
  for (const displayName of ["Don Luis", "La Esquina", "Lo de Tito"]) {
    const payload = { displayName, legalName: "Ana Gómez", taxId: "20-12345678-6", categoryId: rubro, contactPhone: "3491 123456" };
    ids.push((await req("POST", "/v1/merchants", { token: owner, payload })).json().id);
    const at = ids.length - 1;
    const branch = (await mine("POST", "/branches", { name: "Centro", cityId, addressLine: "San Martín 123", acceptsPickup: true }, at)).json().id;
    const ranges = Array.from({ length: 7 }, (_, weekday) => ({ weekday, opensAt: "00:00", closesAt: "24:00" }));
    await mine("PUT", `/branches/${branch}/hours`, { ranges }, at);
    const removePlaceholder = await ctx.placeholderProduct(ids[at]!);
    await mine("POST", "/submit", undefined, at);
    await req("POST", `/v1/admin/merchants/${ids[at]}/approve`, { token: admin });
    await removePlaceholder();
  }
  productId = (await mine("POST", "/menu/products", { name: "Muzzarella", priceMinor: 900_000, variants: [], modifierGroups: [] })).json().id;
});
afterAll(async () => {
  await ctx.close();
  await rm(dir, { recursive: true, force: true });
});

const approved = (ref: string, amount: number, id: string, status = "approved") =>
  ({ id, status, externalReference: ref, transactionAmount: amount }) as unknown as ProviderPayment;
const offer = (active: boolean) => ({ kind: "OFFER", title: "Finde de pizza", discountType: "PERCENT", value: 20, productIds: [productId], active });
const credits = async (merchant = 0) =>
  (await ctx.db.select().from(commissionEntries).where(eq(commissionEntries.merchantId, ids[merchant]!))).filter((e) => e.kind === "ADJUSTMENT").map((e) => e.amountMinor);
const alerts = async () => (await ctx.db.select().from(notificationOutbox)).filter((n) => n.kind === "PAYMENT_REVERSED").length;

describe("publicidad que se ve (ADR 0128)", () => {
  beforeAll(async () => {
    const pack = (placement: string, hours: number, priceMinor: number, recommended = false) => ({ placement, hours, priceMinor, recommended });
    const packages = [pack("BANNER", 24, 250_000, true), pack("FEATURED", 24, 100_000), pack("FEATURED", 168, 500_000)];
    const saved = await req("PUT", "/v1/admin/ads/settings", { token: admin, payload: { maxBannersPerCity: 6, maxFeaturedPerCity: 2, packages } });
    expect(saved.statusCode, saved.body).toBe(200);
  });

  it("no se compra ni se paga si el comercio no aparece en la app", async () => {
    const waiting = (await mine("POST", "/featured", { cityId, hours: 24 }, 1)).json();
    const set = (values: Partial<typeof merchants.$inferInsert>) => ctx.db.update(merchants).set(values).where(eq(merchants.id, ids[1]!));
    await set({ billingPausedAt: new Date() });
    expect((await mine("POST", "/featured", { cityId, hours: 24 }, 1)).json().error.details.reason).toBe("MERCHANT_HIDDEN");
    expect((await mine("POST", `/featured/${waiting.id}/checkout`, undefined, 1)).json().error.details.reason).toBe("MERCHANT_HIDDEN");
    expect((await mine("GET", "/banners/specs", undefined, 1)).json().blockedReason).toContain("pago pendiente");
    const byAdmin = await req("POST", "/v1/admin/featured", { token: admin, payload: { merchantId: ids[1], cityId, hours: 24 } });
    expect(byAdmin.json().error.details.reason).toBe("MERCHANT_HIDDEN");
    await set({ billingPausedAt: null, status: "SUSPENDED" });
    expect((await mine("POST", "/featured", { cityId, hours: 24 }, 1)).statusCode).toBe(409);
    await set({ status: "APPROVED" });

    const only = eq(branches.merchantId, ids[1]!);
    await ctx.db.update(branches).set({ active: false }).where(only);
    expect((await mine("POST", `/featured/${waiting.id}/checkout`, undefined, 1)).json().error.details.reason).toBe("MERCHANT_HIDDEN");
    await ctx.db.update(branches).set({ active: true }).where(only);
    expect((await mine("GET", "/banners/specs", undefined, 1)).json().blockedReason).toBeNull();
    expect((await mine("POST", `/featured/${waiting.id}/checkout`, undefined, 1)).statusCode).toBe(200);
  });

  it("un destacado con el pago devuelto se baja y se avisa, una sola vez", async () => {
    const f = (await mine("POST", "/featured", { cityId, hours: 24 }, 1)).json();
    await mine("POST", `/featured/${f.id}/checkout`, undefined, 1);
    const ref = refs.at(-1)!;
    const phase = async () => (await mine("GET", `/featured/${f.id}`, undefined, 1)).json().phase;
    await applyAdPayment(ctx.db, approved(ref, 1000, "p1"));
    expect(await phase()).toBe("LIVE");
    // La devolución de otro pago del mismo link no la toca.
    await applyAdPayment(ctx.db, approved(ref, 1000, "otro", "refunded"));
    expect(await phase()).toBe("LIVE");
    await applyAdPayment(ctx.db, approved(ref, 1000, "p1", "refunded"));
    await applyAdPayment(ctx.db, approved(ref, 1000, "p1", "charged_back"));
    expect(await phase()).toBe("CANCELLED");
    expect(await alerts()).toBe(1);
    expect(await credits(1)).toEqual([]);
  });

  it("dos destacados seguidos no bloquean uno largo", async () => {
    await ctx.db.update(featuredPlacements).set({ cancelledAt: new Date() });
    const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();
    for (const [i, days] of [[1, 1], [2, 3]] as const) {
      const res = await req("POST", "/v1/admin/featured", { token: admin, payload: { merchantId: ids[i], cityId, hours: 24, startsAt: at(days) } });
      expect(res.statusCode, res.body).toBe(201);
    }
    expect((await mine("POST", "/featured", { cityId, hours: 168 })).statusCode).toBe(201);
  });

  it("el banner sigue a su oferta, y la diferencia de precio y la devolución van a la liquidación", async () => {
    await uploadProductPhoto(productId, 1200);
    const o = (await mine("POST", "/promotions", offer(true))).json();
    const b = (await mine("POST", "/banners", { cityId, hours: 24, target: "OFFER", targetId: o.id })).json();
    await mine("PUT", `/banners/${b.id}/image/from-subject`, { focusY: 50 });
    const publish = async () => {
      expect((await mine("POST", `/banners/${b.id}/submit`)).statusCode).toBe(200);
      await approveBanner(ctx.db, b.id, { userId: null, requestId: "test" }, { payOnline: true });
    };
    await publish();
    await mine("POST", `/banners/${b.id}/checkout`);
    const ref = refs.at(-1)!;
    await applyAdPayment(ctx.db, approved(ref, 2500, "p2"));
    const shown = async () => (await listCityBanners(ctx.db, "tostado"))!.length;
    const mineNow = async () => ((await mine("GET", "/banners")).json() as Array<{ id: string; phase: string; offerOff: boolean }>).find((x) => x.id === b.id)!;
    const offersHome = async () => ((await req("GET", "/v1/public/cities/tostado/offers")).json() as unknown[]).length;
    expect([await shown(), (await mineNow()).offerOff]).toEqual([1, false]);

    await mine("PUT", `/promotions/${o.id}`, offer(false));
    expect([await shown(), (await mineNow()).offerOff]).toEqual([0, true]);
    await mine("PUT", `/promotions/${o.id}`, offer(true));
    expect([await shown(), await offersHome()]).toEqual([1, 1]);
    // Sin stock, la oferta y su banner se van; vuelven con el producto.
    const stock = (available: boolean) => ctx.db.update(products).set({ available }).where(eq(products.id, productId));
    await stock(false);
    expect([await shown(), await offersHome()]).toEqual([0, 0]);
    await stock(true);

    // Lo había pagado $ 6.000; lo bajan y vuelve con el paquete de $ 2.500.
    await ctx.db.update(adBanners).set({ priceMinor: 600_000, paidMinor: 600_000 }).where(eq(adBanners.id, b.id));
    await ctx.db.update(adCheckouts).set({ amountMinor: 600_000 }).where(eq(adCheckouts.bannerId, b.id));
    await req("POST", `/v1/admin/banners/${b.id}/reject`, { token: admin, payload: { reason: "Cambiá el texto por favor" } });
    await mine("PUT", `/banners/${b.id}`, { cityId, hours: 24, target: "OFFER", targetId: o.id });
    await publish();
    const [row] = await ctx.db.select().from(adBanners).where(eq(adBanners.id, b.id));
    expect(row).toMatchObject({ status: "APPROVED", priceMinor: 250_000, paidMinor: 250_000 });
    expect(await credits()).toEqual([-350_000]);

    // Devuelven los $ 6.000: el banner se baja y lo acreditado vuelve a deberse.
    await applyAdPayment(ctx.db, approved(ref, 6000, "p2", "refunded"));
    expect([await shown(), (await mineNow()).phase]).toEqual([0, "AWAITING_PAYMENT"]);
    expect((await credits()).reduce((a, n) => a + n, 0)).toBe(0);
    await mine("PUT", `/promotions/${o.id}`, offer(false));
  });
});

it("el historial guarda los productos que tenía la oferta antes del cambio", async () => {
  const other = (await mine("POST", "/menu/products", { name: "Napolitana", priceMinor: 950_000, variants: [], modifierGroups: [] })).json().id;
  const o = (await mine("POST", "/promotions", offer(false))).json();
  expect((await mine("PUT", `/promotions/${o.id}`, { ...offer(false), productIds: [other] })).statusCode).toBe(200);
  const log = (await ctx.db.select().from(auditLogs).where(eq(auditLogs.entityId, o.id))).find((l) => l.action === "promotion.update")!;
  expect(log.before).toMatchObject({ productIds: [productId] });
  expect(log.after).toMatchObject({ productIds: [other] });
});

describe("cupones y total (ADR 0128)", () => {
  const order = async (extra: Body = {}) => {
    const [m] = await ctx.db.select().from(merchants).where(eq(merchants.id, ids[0]!));
    const [branch] = await ctx.db.select().from(branches).where(eq(branches.merchantId, ids[0]!));
    return { merchantSlug: m!.slug, branchId: branch!.id, fulfillmentType: "PICKUP", items: [{ productId, modifiers: [], quantity: 1 }], ...extra };
  };
  const voyya = (code: string, active: boolean, extra: Body = {}) =>
    req("POST", "/v1/admin/platform-promotions", { token: admin, payload: { kind: "COUPON", code, title: "Promo Voyya", benefit: "FIXED", value: 100_000, active, ...extra } });
  const coupon = (code: string) => mine("POST", "/promotions", { kind: "COUPON", code, title: "Cupón nuestro", discountType: "PERCENT", value: 10 });

  it("un código de Voyya apagado o de otro comercio no anula el propio; uno activo no se puede repetir", async () => {
    expect((await voyya("VERANO", false)).statusCode).toBe(201);
    expect((await voyya("AJENO", true, { merchantIds: [ids[1]] })).statusCode).toBe(201);
    expect((await voyya("ACTIVO", true)).statusCode).toBe(201);
    expect((await coupon("VERANO")).statusCode).toBe(201);
    expect((await coupon("ACTIVO")).json().error.details.reason).toBe("CODE_TAKEN");
    const token = await ctx.customerToken({ phone: "3491 700001" });
    const quoted = (await req("POST", "/v1/public/orders/quote", { token, payload: await order({ couponCode: "VERANO" }) })).json();
    expect(quoted).toMatchObject({ couponError: null, discountMinor: 90_000 });
  });

  it("si el total subió desde que lo vio, no entra callado; si bajó, entra", async () => {
    const token = await ctx.customerToken({ phone: "3491 700002" });
    const { totalMinor } = (await req("POST", "/v1/public/orders/quote", { token, payload: await order() })).json();
    const place = async (expectedTotalMinor: number, key: string) =>
      ctx.app.inject({ method: "POST", url: "/v1/public/orders", headers: { ...bearer(token), "idempotency-key": key }, payload: await order({ expectedTotalMinor }) });
    const more = await place(totalMinor - 1, "total-esperado-0001");
    expect(more.statusCode).toBe(409);
    expect(more.json().error.details).toMatchObject({ reason: "TOTAL_CHANGED", totalMinor });
    expect((await place(totalMinor + 1, "total-esperado-0001")).statusCode).toBe(201);
  });
});

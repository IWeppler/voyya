import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { desc, eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { adBanners, adCheckouts, commissionEntries, notificationOutbox } from "../src/db/schema";
import { createSecretBox } from "../src/lib/secret-box";
import type { AdReviewer, AdToReview, AdVerdict } from "../src/modules/ad-review/reviewer";
import { processImageReviews } from "../src/modules/ad-review/worker";
import { applyAdPayment } from "../src/modules/ads/payments";
import { handlePlatformPayment } from "../src/modules/billing/merchant-debt";
import type { PaymentGateway, ProviderPayment } from "../src/modules/payments/gateway";
import type { PaymentsContext } from "../src/modules/payments/service";
import { bearer, createTestContext, type TestContext } from "./helpers";

/** Publicidad ágil: la IA mira la imagen, el comercio paga y se publica solo (ADR 0105). */

const mp = { payments: new Map<string, ProviderPayment>(), refs: [] as string[], returnUrls: [] as string[] };
const gateway = {
  createCheckoutPreference: async (_token, input, key) => {
    mp.refs.push(input.externalReference);
    mp.returnUrls.push(input.returnUrl);
    return { id: `pref-${key}`, url: `https://mp.example/checkout/${key}` };
  },
  searchPayments: async (_token, ref) => [...mp.payments.values()].filter((p) => p.externalReference === ref),
  getPayment: async (_token, id) => ({ ...mp.payments.get(id)! }),
} as PaymentGateway;
const paymentsCtx: PaymentsContext = {
  gateway,
  box: createSecretBox(randomBytes(32).toString("base64")),
  publicKey: "public-key-de-prueba",
  notificationUrl: null,
  platformAccessToken: "voyya-token",
  panelUrl: "http://panel.test",
};

let verdict: AdVerdict | Error;
const seen: AdToReview[] = [];
const reviewer: AdReviewer = {
  review: async (ad) => {
    seen.push(ad);
    if (verdict instanceof Error) throw verdict;
    return { verdict, usage: { model: "gpt-6-sol", inputTokens: 1000, outputTokens: 50, costMicros: 2500 } };
  },
};

let ctx: TestContext;
let dir: string;
let admin: string;
let owner: string;
let merchantId: string;
let cityId: string;

type Body = Record<string, unknown>;
const req = (method: "GET" | "POST" | "PUT", url: string, opts: { token?: string; payload?: Body } = {}) =>
  ctx.app.inject({ method, url, headers: { ...(opts.token && bearer(opts.token)) }, ...(opts.payload !== undefined && { payload: opts.payload }) });
const DAY = 24 * 60 * 60 * 1000;
const base = () => `/v1/merchants/${merchantId}/banners`;

async function uploadImage(url: string) {
  const bytes = await sharp({ create: { width: 1600, height: 800, channels: 3, background: { r: 200, g: 60, b: 40 } } }).jpeg().toBuffer();
  const boundary = "----voyya";
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="b.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`),
    bytes,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return ctx.app.inject({ method: "PUT", url, headers: { ...bearer(owner), "content-type": `multipart/form-data; boundary=${boundary}` }, payload: body });
}
async function submitted() {
  const created = await req("POST", base(), {
    token: owner,
    payload: { cityId, hours: 168 },
  });
  const id = created.json().id as string;
  await uploadImage(`${base()}/${id}/image`);
  const res = await req("POST", `${base()}/${id}/submit`, { token: owner });
  expect(res.statusCode, res.body).toBe(200);
  expect(res.json()).toMatchObject({ phase: "IN_REVIEW", reviewer: "AUTO" });
  return id;
}
const run = (over: Partial<Parameters<typeof processImageReviews>[1]> = {}, now?: Date) =>
  processImageReviews(ctx.db, { reviewer, payOnline: true, timeZone: "America/Argentina/Buenos_Aires", ...over }, now);
const status = async (id: string, sync = false) => (await req("GET", `${base()}/${id}${sync ? "?sync=true" : ""}`, { token: owner })).json();
const pending = async () => (await req("GET", "/v1/admin/pending", { token: admin })).json();
const notices = async (audience: "ADMIN" | "MERCHANT") =>
  ctx.db.select().from(notificationOutbox).where(eq(notificationOutbox.audience, audience)).orderBy(desc(notificationOutbox.createdAt));
const adminReview = async (id: string) =>
  ((await req("GET", "/v1/admin/banners", { token: admin })).json() as Array<{ id: string; review: Body }>).find((b) => b.id === id)!.review;
const pay = (ref: string, id: string, amount = 14_000): ProviderPayment => {
  const p = { id, status: "approved", externalReference: ref, transactionAmount: amount } as ProviderPayment;
  mp.payments.set(id, p);
  return p;
};

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "voyya-ad-review-"));
  ctx = await createTestContext({ media: { driver: "local", dir } }, { payments: { ctx: paymentsCtx, webhookSecret: "x", panelUrl: "http://panel.test" } });
  admin = await ctx.adminToken();
  owner = (await ctx.tokenFor()).token;
  await req("PUT", "/v1/admin/ads/settings", { token: admin, payload: { maxBannersPerCity: 10 } });
  cityId = (await req("POST", "/v1/admin/cities", { token: admin, payload: { name: "Tostado", province: "Santa Fe" } })).json().id;
  const rubro = (await req("POST", "/v1/admin/categories", { token: admin, payload: { kind: "MERCHANT", name: "Gastronomía" } })).json().id;
  merchantId = (
    await req("POST", "/v1/merchants", {
      token: owner,
      payload: { displayName: "Pizzería Ágil", legalName: "Ana Gómez", taxId: "20-12345678-6", categoryId: rubro, contactPhone: "3491 123456" },
    })
  ).json().id;
  const branchId = (
    await req("POST", `/v1/merchants/${merchantId}/branches`, {
      token: owner,
      payload: { name: "Centro", cityId, addressLine: "San Martín 123", phone: "3491 111222", acceptsPickup: true, acceptsDelivery: false },
    })
  ).json().id;
  const ranges = Array.from({ length: 7 }, (_, weekday) => ({ weekday, opensAt: "00:00", closesAt: "24:00" }));
  await req("PUT", `/v1/merchants/${merchantId}/branches/${branchId}/hours`, { token: owner, payload: { ranges } });
  const removePlaceholder = await ctx.placeholderProduct(merchantId);
  await req("POST", `/v1/merchants/${merchantId}/submit`, { token: owner });
  expect((await pending()).merchants).toBe(1);
  await req("POST", `/v1/admin/merchants/${merchantId}/approve`, { token: admin });
  await removePlaceholder();
});
afterAll(async () => {
  await ctx.close();
  await rm(dir, { recursive: true, force: true });
});
beforeEach(() => {
  verdict = { text: "Pizzas", issues: [], note: "Una pizza con el nombre del local." };
});

describe("publicidad ágil (ADR 0105)", () => {
  it("imagen clara: queda para pagar, se paga y se publica sola; el admin la puede bajar y corregirla no se cobra de nuevo", async () => {
    const id = await submitted();
    expect((await pending()).ads).toBe(0); // la está mirando la IA
    expect(await run()).toBe(1);
    expect(seen.at(-1)).toMatchObject({ kind: "BANNER", merchantName: "Pizzería Ágil", category: "Gastronomía", label: null });
    expect(await status(id)).toMatchObject({ phase: "AWAITING_PAYMENT", dueMinor: 1_400_000, reviewer: null });
    expect((await status(id)).review).toBeUndefined(); // la opinión de la IA es solo del admin
    expect((await notices("MERCHANT"))[0]).toMatchObject({ kind: "AD_UPDATE", payload: { url: `/m/${merchantId}/banners/${id}/status` } });
    expect((await req("GET", "/v1/public/cities/tostado/banners")).json()).toEqual([]);

    const checkout = await req("POST", `${base()}/${id}/checkout`, { token: owner });
    expect(checkout.json()).toMatchObject({ amountMinor: 1_400_000 });
    expect((await req("POST", `${base()}/${id}/checkout`, { token: owner })).json().url).toBe(checkout.json().url);
    expect(mp.returnUrls.at(-1)).toBe(`http://panel.test/m/${merchantId}/banners/${id}/status?pago=1`);
    const payment = pay(mp.refs.at(-1)!, "pay-1");
    // El webhook no llegó: lo confirma la pantalla al volver.
    expect(await status(id, true)).toMatchObject({ phase: "LIVE", dueMinor: 0 });
    expect(await handlePlatformPayment(ctx.db, paymentsCtx, payment.id)).toBeNull(); // idempotente
    expect((await req("GET", "/v1/public/cities/tostado/banners")).json()).toHaveLength(1);
    expect((await req("GET", `/v1/merchants/${merchantId}/billing`, { token: owner })).json().balanceMinor).toBe(0);
    expect((await notices("ADMIN"))[0]).toMatchObject({ kind: "AD_PUBLISHED" });
    expect((await req("GET", "/v1/admin/today", { token: admin })).json()).toMatchObject({ today: { incomeMinor: 1_400_000 }, lastWeek: { incomeMinor: 0 } });

    const down = await req("POST", `/v1/admin/banners/${id}/reject`, { token: admin, payload: { reason: "La foto es de otro comercio" } });
    expect(down.json()).toMatchObject({ phase: "REJECTED", dueMinor: 0 });
    expect((await req("GET", "/v1/public/cities/tostado/banners")).json()).toEqual([]);
    await uploadImage(`${base()}/${id}/image`);
    await req("POST", `${base()}/${id}/submit`, { token: owner });
    await run();
    expect(await status(id)).toMatchObject({ phase: "LIVE" });
  });

  it("con dudas decide el admin: no se rechaza sola, y aprobada por él también espera el pago", async () => {
    verdict = { text: "Pedí al 3491 555555", issues: ["CONTACT", "CONTACT"], note: "Tiene un teléfono abajo a la derecha." };
    const id = await submitted();
    await run();
    expect(await status(id)).toMatchObject({ phase: "IN_REVIEW", reviewer: "PERSON" });
    expect(await adminReview(id)).toMatchObject({ status: "DOUBT", issues: ["CONTACT"], note: "Tiene un teléfono abajo a la derecha." });
    expect(await pending()).toMatchObject({ ads: 1, total: 1 });
    expect((await notices("ADMIN"))[0]).toMatchObject({ kind: "AD_REVIEW", payload: { body: "Teléfono, WhatsApp o links" } });
    expect((await req("POST", `/v1/admin/banners/${id}/approve`, { token: admin })).json()).toMatchObject({ phase: "AWAITING_PAYMENT" });

    // Cambiarla después de aprobada la vuelve borrador: no se publica algo que nadie miró.
    await uploadImage(`${base()}/${id}/image`);
    expect(await status(id)).toMatchObject({ phase: "DRAFT" });
    expect((await req("POST", `${base()}/${id}/checkout`, { token: owner })).json().error.details.reason).toBe("NOT_AWAITING_PAYMENT");
  });

  it("si la IA falla reintenta y después avisa al admin; sin IA o apagada, va directo", async () => {
    verdict = new Error("caída");
    const id = await submitted();
    await run();
    expect(await status(id)).toMatchObject({ reviewer: "AUTO" });
    await run({}, new Date(Date.now() + 10_000));
    expect(await adminReview(id)).toMatchObject({ status: "SKIPPED", note: "La IA no respondió." });

    const calls = seen.length;
    const other = await submitted();
    await run({ reviewer: null });
    expect(await adminReview(other)).toMatchObject({ status: "SKIPPED" });
    await req("PUT", "/v1/admin/ai/settings", { token: admin, payload: { menuReadsPerDay: 10, adReviewsPerDay: 0 } });
    const third = await submitted();
    await run();
    expect(await adminReview(third)).toMatchObject({ status: "SKIPPED" });
    expect(seen.length).toBe(calls);
    await req("PUT", "/v1/admin/ai/settings", { token: admin, payload: { menuReadsPerDay: 10, adReviewsPerDay: 50 } });
  });

  it("pagar dos veces deja lo de más a favor, y un monto distinto no publica", async () => {
    const id = await submitted();
    await run();
    await req("POST", `${base()}/${id}/checkout`, { token: owner });
    const first = mp.refs.at(-1)!;
    // Un segundo link, como si el primero ya hubiera vencido.
    await ctx.db.update(adCheckouts).set({ createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) }).where(eq(adCheckouts.bannerId, id));
    await req("POST", `${base()}/${id}/checkout`, { token: owner });
    const second = mp.refs.at(-1)!;
    expect(second).not.toBe(first);
    expect(await applyAdPayment(ctx.db, pay(first, "pay-x", 1))).toMatch(/monto/);
    expect(await status(id)).toMatchObject({ phase: "AWAITING_PAYMENT" });
    expect(await applyAdPayment(ctx.db, pay(first, "pay-2"))).toBeNull();
    expect(await applyAdPayment(ctx.db, pay(second, "pay-3"))).toBeNull();
    expect(await status(id)).toMatchObject({ phase: "LIVE" });
    const credit = await ctx.db.select().from(commissionEntries).where(eq(commissionEntries.merchantId, merchantId));
    expect(credit.map((c) => [c.kind, c.amountMinor])).toEqual([["ADJUSTMENT", -1_400_000]]);
  });

  it("los días pagos se corren si el pago llega tarde, y sin cobro en el momento va a la liquidación", async () => {
    const id = await submitted();
    // Como si la revisión hubiera tardado más que lo que dura.
    await ctx.db.update(adBanners).set({ startsAt: new Date(Date.now() - 9 * DAY), endsAt: new Date(Date.now() - 2 * DAY) }).where(eq(adBanners.id, id));
    await run({ payOnline: false });
    const b = await status(id);
    expect(b).toMatchObject({ phase: "LIVE", hours: 168 });
    expect(new Date(b.endsAt).getTime()).toBeGreaterThan(Date.now() + 6.9 * DAY);
    const fees = await ctx.db.select().from(commissionEntries).where(eq(commissionEntries.kind, "AD_FEE"));
    expect(fees.map((f) => f.amountMinor)).toEqual([1_400_000]);
  });

  it("solo el admin ve el inicio del admin", async () => {
    for (const url of ["/v1/admin/pending", "/v1/admin/today"]) expect((await req("GET", url, { token: owner })).statusCode).toBe(403);
  });
});

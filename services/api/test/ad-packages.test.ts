import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { adDurationLabel, adSavingPercent } from "@pedilo/domain";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { adBanners, adCheckouts, commissionEntries, featuredPlacements, products } from "../src/db/schema";
import { createSecretBox } from "../src/lib/secret-box";
import { applyAdPayment } from "../src/modules/ads/payments";
import type { PaymentGateway, ProviderPayment } from "../src/modules/payments/gateway";
import type { PaymentsContext } from "../src/modules/payments/service";
import { bearer, createTestContext, type TestContext } from "./helpers";

/** Paquetes, qué se promociona y destacado que compra el comercio (ADR 0106). */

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
  dir = await mkdtemp(join(tmpdir(), "voyya-ad-packages-"));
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

describe("publicidad por paquetes (ADR 0106)", () => {
  it("el nombre de la duración y el ahorro contra el paquete más corto", () => {
    expect([1, 12, 24, 36, 72].map(adDurationLabel)).toEqual(["1 hora", "12 horas", "24 horas", "36 horas", "3 días"]);
    const all = [{ hours: 24, priceMinor: 250_000 }, { hours: 72, priceMinor: 600_000 }, { hours: 168, priceMinor: 1_750_000 }];
    expect(all.map((p) => adSavingPercent(p, all))).toEqual([0, 20, 0]);
  });

  it("el admin arma los paquetes; una duración que no está a la venta no se puede elegir", async () => {
    const save = (packages: Body[]) => req("PUT", "/v1/admin/ads/settings", { token: admin, payload: { maxBannersPerCity: 5, maxFeaturedPerCity: 2, packages } });
    const day = { placement: "BANNER", hours: 24, priceMinor: 250_000, recommended: true };
    expect((await save([day, day])).statusCode).toBe(400);
    expect((await save([day, { ...day, hours: 72 }])).statusCode).toBe(400);
    const packages = [
      { placement: "BANNER", hours: 12, priceMinor: 150_000, recommended: false },
      day,
      { placement: "FEATURED", hours: 24, priceMinor: 100_000, recommended: false },
    ];
    expect((await save(packages)).json().packages).toEqual(packages);
    expect((await mine("GET", "/banners/specs")).json()).toMatchObject({ packages, payOnline: true });
    expect((await mine("POST", "/banners", { cityId, hours: 168 })).json().error.details).toMatchObject({ field: "hours", reason: "NO_PACKAGE" });
    expect((await mine("POST", "/banners", { cityId, hours: 12 })).json()).toMatchObject({ hours: 12, priceMinor: 150_000, title: "Don Luis" });
  });

  it("promociona un producto con su foto y el toque lo abre; si no se puede pedir, abre el comercio", async () => {
    const other = (await mine("POST", "/menu/products", { name: "Ajeno", priceMinor: 100, variants: [], modifierGroups: [] }, 1)).json().id;
    expect((await mine("POST", "/banners", { cityId, hours: 24, target: "PRODUCT", targetId: other })).json().error.details.field).toBe("targetId");
    const { id, ...created } = (await mine("POST", "/banners", { cityId, hours: 24, target: "PRODUCT", targetId: productId })).json();
    expect(created).toMatchObject({ title: "Muzzarella", target: "PRODUCT", targetId: productId });

    const fromSubject = () => mine("PUT", `/banners/${id}/image/from-subject`, { focusY: 30 });
    expect((await fromSubject()).json().error.details.reason).toBe("NO_SUBJECT_IMAGE");
    await uploadProductPhoto(productId, 400);
    expect((await fromSubject()).json().error.details.reason).toBe("LOW_RESOLUTION");
    await uploadProductPhoto(productId, 1200);
    expect((await fromSubject()).json().imageUrl).toBeTruthy();
    expect((await mine("GET", "/banners/subjects")).json()).toMatchObject([
      { target: "MERCHANT", id: null, title: "Don Luis" },
      { target: "PRODUCT", id: productId, title: "Muzzarella", priceMinor: 900_000, imageUrl: expect.any(String) },
    ]);

    await mine("POST", `/banners/${id}/submit`);
    await req("POST", `/v1/admin/banners/${id}/approve`, { token: admin });
    await mine("POST", `/banners/${id}/checkout`);
    expect(await applyAdPayment(ctx.db, { id: "p-1", status: "approved", externalReference: refs.at(-1), transactionAmount: 2_500 } as ProviderPayment)).toBeNull();
    const shown = async () => (await req("GET", "/v1/public/cities/tostado/banners")).json();
    expect(await shown()).toMatchObject([{ id, productId, merchant: { name: "Don Luis" } }]);
    await ctx.db.update(products).set({ available: false }).where(eq(products.id, productId));
    expect(await shown()).toMatchObject([{ id, productId: null }]);
    await ctx.db.update(products).set({ available: true }).where(eq(products.id, productId));
  });

  it("una oferta no puede terminar antes que su publicidad", async () => {
    const offer = { kind: "OFFER", title: "Noche de muzza", discountType: "PERCENT", value: 20, productIds: [productId] };
    const short = (await mine("POST", "/promotions", { ...offer, endsAt: new Date(Date.now() + DAY / 2 + 60_000).toISOString() })).json().id;
    const send = (hours: number) => mine("POST", "/banners", { cityId, hours, target: "OFFER", targetId: short });
    expect((await send(24)).json().error.details).toMatchObject({ field: "hours", reason: "OFFER_ENDS_FIRST" });
    expect((await send(12)).json()).toMatchObject({ title: "Noche de muzza", target: "OFFER" });
    // Sin imagen propia, se propone la del producto.
    const subjects = (await mine("GET", "/banners/subjects")).json() as Array<{ target: string; imageUrl: string | null; detail: string | null }>;
    expect(subjects.find((s) => s.target === "OFFER")).toMatchObject({
      detail: "20% menos",
      imageUrl: expect.any(String),
      copy: { title: expect.stringMatching(/^20% menos en /), price: expect.stringMatching(/^\$ /), cta: "Pedir", offer: true },
    });
  });

  it("el comercio se destaca solo: espera el pago sin ocupar lugar y sale al acreditarse", async () => {
    const ranks = async () =>
      ((await req("GET", "/v1/public/cities/tostado/merchants")).json() as Array<{ id: string; featuredRank: number | null }>).filter((m) => m.featuredRank !== null).map((m) => m.id);
    const buy = (merchant = 0) => mine("POST", "/featured", { cityId, hours: 24 }, merchant);
    const first = (await buy()).json();
    expect(first).toMatchObject({ phase: "AWAITING_PAYMENT", hours: 24, priceMinor: 100_000 });
    expect((await buy()).json().id).toBe(first.id); // volver a elegirlo no lo duplica
    expect(await ranks()).toEqual([]);
    // El admin lo ve esperando el pago, por si llega una transferencia.
    expect((await req("GET", "/v1/admin/featured", { token: admin })).json()).toMatchObject([{ id: first.id, phase: "AWAITING_PAYMENT" }]);

    expect((await mine("POST", `/featured/${first.id}/checkout`)).json()).toMatchObject({ amountMinor: 100_000 });
    const payment = { id: "p-2", status: "approved", externalReference: refs.at(-1), transactionAmount: 1_000 } as ProviderPayment;
    paid.set(payment.id, payment);
    expect((await mine("GET", `/featured/${first.id}?sync=true`)).json()).toMatchObject({ phase: "LIVE" });
    expect(await applyAdPayment(ctx.db, payment)).toBeNull(); // idempotente
    expect(await ranks()).toEqual([ids[0]]);
    expect((await buy()).json().error.details.reason).toBe("ALREADY_FEATURED");
    expect((await mine("POST", `/featured/${first.id}/checkout`)).json().error.details.reason).toBe("NOT_AWAITING_PAYMENT");
    // Pagado en el momento: nada va a la liquidación.
    expect(await ctx.db.select().from(commissionEntries).where(eq(commissionEntries.kind, "AD_FEE"))).toEqual([]);

    // Con el cupo lleno se avisa antes de cobrar, con cuándo se libera.
    expect((await buy(1)).statusCode).toBe(201);
    await ctx.db.update(featuredPlacements).set({ status: "ACTIVE" }).where(eq(featuredPlacements.merchantId, ids[1]!));
    expect((await buy(2)).json().error).toMatchObject({ message: expect.stringContaining("Se libera uno el"), details: { reason: "NO_SLOTS" } });
  });

  it("transferencia (ADR 0132): el admin la confirma una sola vez y la publicidad sale; cuenta como cobrada", async () => {
    const paidByTransfer = () => ctx.db.select().from(adCheckouts).where(eq(adCheckouts.checkoutUrl, "transfer"));
    const { id } = (await mine("POST", "/banners", { cityId, hours: 24, target: "PRODUCT", targetId: productId })).json();
    const confirm = (token = admin) => req("POST", `/v1/admin/banners/${id}/confirm-transfer`, { token });
    await mine("PUT", `/banners/${id}/image/from-subject`, {});
    expect((await confirm()).json().error.details.reason).toBe("NOT_AWAITING_PAYMENT"); // todavía es un borrador
    await mine("POST", `/banners/${id}/submit`);
    await req("POST", `/v1/admin/banners/${id}/approve`, { token: admin });
    expect((await confirm(owner)).statusCode).toBe(403);
    expect((await confirm()).json()).toMatchObject({ phase: "LIVE", dueMinor: 0 });
    expect((await confirm()).statusCode).toBe(409);
    expect(await paidByTransfer()).toMatchObject([{ bannerId: id, amountMinor: 250_000, status: "APPROVED", creditedMinor: 0 }]);

    await ctx.db.update(featuredPlacements).set({ endsAt: new Date(Date.now() - 1000), startsAt: new Date(Date.now() - DAY) }).where(eq(featuredPlacements.status, "ACTIVE"));
    const f = (await mine("POST", "/featured", { cityId, hours: 24 }, 2)).json();
    const confirmFeatured = () => req("POST", `/v1/admin/featured/${f.id}/confirm-transfer`, { token: admin });
    expect((await confirmFeatured()).json()).toMatchObject({ phase: "LIVE" });
    expect((await confirmFeatured()).statusCode).toBe(409);
    expect(await paidByTransfer()).toHaveLength(2);
    expect(await ctx.db.select().from(commissionEntries).where(eq(commissionEntries.kind, "AD_FEE"))).toEqual([]);
  });

  it("volver a publicar uno terminado: borrador nuevo con su imagen, sin duplicarlo ni tocar el anterior", async () => {
    const live = ((await mine("GET", "/banners")).json() as Array<{ id: string; phase: string; imageUrl: string }>).find((b) => b.phase === "LIVE")!;
    const repeat = () => mine("POST", `/banners/${live.id}/repeat`);
    expect((await repeat()).json().error.details.reason).toBe("NOT_ENDED");
    await ctx.db.update(adBanners).set({ startsAt: new Date(Date.now() - DAY - 1000), endsAt: new Date(Date.now() - 1000) }).where(eq(adBanners.id, live.id));
    const again = await repeat();
    expect(again.statusCode, again.body).toBe(201);
    const draft = again.json();
    expect(draft).toMatchObject({ phase: "DRAFT", hours: 24, target: "PRODUCT", targetId: productId, title: "Muzzarella", dueMinor: 250_000 });
    expect(draft.imageUrl).toBeTruthy();
    expect(draft.imageUrl).not.toBe(live.imageUrl);
    expect((await repeat()).json().id).toBe(draft.id);
    expect((await mine("POST", `/banners/${draft.id}/submit`)).statusCode).toBe(200);
  });
});

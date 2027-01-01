import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { commissionEntries, merchants, products, productVariants } from "../src/db/schema";
import { bearer, createTestContext, type TestContext } from "./helpers";

let ctx: TestContext;
let admin: string;
let owner: string;
let cityId: string;
const ids: string[] = [];

type Body = Record<string, unknown>;
const req = (method: "GET" | "POST" | "PUT", url: string, opts: { token?: string; payload?: Body } = {}) =>
  ctx.app.inject({ method, url, headers: { ...(opts.token && bearer(opts.token)) }, ...(opts.payload !== undefined && { payload: opts.payload }) });

const feature = (merchantId: string, hours = 168) => req("POST", "/v1/admin/featured", { token: admin, payload: { merchantId, cityId, hours } });

const ranks = async () =>
  new Map(
    ((await req("GET", "/v1/public/cities/tostado/merchants")).json() as Array<{ id: string; featuredRank: number | null }>).map((m) => [m.id, m.featuredRank]),
  );

beforeAll(async () => {
  ctx = await createTestContext();
  admin = await ctx.adminToken();
  ({ token: owner } = await ctx.tokenFor());
  cityId = (await req("POST", "/v1/admin/cities", { token: admin, payload: { name: "Tostado", province: "Santa Fe" } })).json().id;
  const rubro = (
    await req("POST", "/v1/admin/categories", { token: admin, payload: { kind: "MERCHANT", name: "Gastronomía", commissionCategory: "GASTRONOMY" } })
  ).json().id;
  for (const name of ["La Esquina", "Pizzería Centro", "Lo de Tito"]) {
    const id = (
      await req("POST", "/v1/merchants", {
        token: owner,
        payload: { displayName: name, legalName: "José Pérez", taxId: "20-12345678-6", categoryId: rubro, contactPhone: "3491 123456" },
      })
    ).json().id as string;
    const branchId = (
      await req("POST", `/v1/merchants/${id}/branches`, { token: owner, payload: { name: "Centro", cityId, addressLine: "San Martín 123", acceptsPickup: true } })
    ).json().id;
    const allDay = Array.from({ length: 7 }, (_, weekday) => ({ weekday, opensAt: "00:00", closesAt: "24:00" }));
    await req("PUT", `/v1/merchants/${id}/branches/${branchId}/hours`, { token: owner, payload: { ranges: allDay } });
    const removePlaceholder = await ctx.placeholderProduct(id);
    await req("POST", `/v1/merchants/${id}/submit`, { token: owner });
    await req("POST", `/v1/admin/merchants/${id}/approve`, { token: admin });
    await removePlaceholder();
    ids.push(id);
  }
});
afterAll(() => ctx.close());

describe("Destacado en la lista de comercios (ADR 0073)", () => {
  it("solo el admin lo carga; cobra el paquete en la liquidación", async () => {
    expect((await req("POST", "/v1/admin/featured", { token: owner, payload: { merchantId: ids[0], cityId, hours: 168 } })).statusCode).toBe(403);
    const res = await feature(ids[0]!);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ hours: 168, priceMinor: 7 * 150_000, phase: "LIVE" });
    const fees = await ctx.db.select().from(commissionEntries).where(eq(commissionEntries.merchantId, ids[0]!));
    expect(fees.filter((f) => f.kind === "AD_FEE").map((f) => f.amountMinor)).toEqual([7 * 150_000]);
    expect((await ranks()).get(ids[0]!)).toBe(0);
    expect((await ranks()).get(ids[1]!)).toBeNull();
  });

  it("no se duplica y respeta el cupo por ciudad", async () => {
    expect((await feature(ids[0]!)).json().error.details).toMatchObject({ reason: "ALREADY_FEATURED" });
    expect((await feature(ids[1]!)).statusCode).toBe(201);
    const full = await feature(ids[2]!);
    expect(full.statusCode).toBe(409);
    expect(full.json().error.details).toMatchObject({ reason: "NO_SLOTS" });
    expect((await ranks()).get(ids[1]!)).toBe(1);
  });

  it("trae hasta tres productos con foto, solo de los destacados (ADR 0140)", async () => {
    const add = (merchantId: string, name: string, sortOrder: number, extra: Partial<typeof products.$inferInsert> = {}) =>
      ctx.db.insert(products).values({ merchantId, name, sortOrder, priceMinor: 100_000, imagePath: "foto.webp", ...extra }).returning();
    await add(ids[0]!, "Sin foto", 0, { imagePath: null });
    await add(ids[0]!, "Sin stock", 1, { available: false });
    const [pizza] = await add(ids[0]!, "Pizza", 2);
    await ctx.db.insert(productVariants).values([{ productId: pizza!.id, name: "Chica", priceMinor: 80_000 }, { productId: pizza!.id, name: "Grande", priceMinor: 120_000 }]);
    for (const [i, name] of ["Empanada", "Fugazza", "Faina"].entries()) await add(ids[0]!, name, 3 + i);
    await add(ids[2]!, "De uno sin destacar", 0);
    const list = (await req("GET", "/v1/public/cities/tostado/merchants")).json() as Array<{ id: string; featuredProducts: Array<{ name: string }> }>;
    const of = (id: string) => list.find((m) => m.id === id)!.featuredProducts;
    expect(of(ids[0]!)).toMatchObject([{ name: "Pizza", fromPriceMinor: 80_000, priceFrom: true }, { name: "Empanada", priceFrom: false }, { name: "Fugazza" }]);
    expect(of(ids[2]!)).toEqual([]);
  });

  it("un comercio cerrado no se muestra destacado; cancelar lo saca", async () => {
    await ctx.db.update(merchants).set({ pausedAt: new Date() }).where(eq(merchants.id, ids[0]!));
    expect((await ranks()).get(ids[0]!)).toBeNull();
    await ctx.db.update(merchants).set({ pausedAt: null }).where(eq(merchants.id, ids[0]!));

    const list = (await req("GET", "/v1/admin/featured", { token: admin })).json() as Array<{ id: string; merchantId: string }>;
    const second = list.find((f) => f.merchantId === ids[1])!;
    expect((await req("POST", `/v1/admin/featured/${second.id}/cancel`, { token: admin })).json().phase).toBe("CANCELLED");
    expect((await ranks()).get(ids[1]!)).toBeNull();
    // Con el lugar libre, entra otro.
    expect((await feature(ids[2]!)).statusCode).toBe(201);
  });
});

describe("Medición de los destacados", () => {
  const event = (merchantId: string, kind: "impression" | "click", surface: "HOME" | "LIST") =>
    req("POST", `/v1/public/featured/${merchantId}/events`, { payload: { kind, surface } });
  const stats = async (merchantId: string) =>
    ((await req("GET", "/v1/admin/featured", { token: admin })).json() as Array<{ merchantId: string; impressions: number; clicks: number }>)
      .filter((f) => f.merchantId === merchantId)
      .map(({ impressions, clicks }) => ({ impressions, clicks }));

  it("suma vistas y toques al destacado vigente, del inicio y de la lista", async () => {
    for (const [kind, surface] of [["impression", "HOME"], ["impression", "HOME"], ["impression", "LIST"], ["click", "LIST"]] as const) {
      expect((await event(ids[0]!, kind, surface)).statusCode).toBe(204);
    }
    expect(await stats(ids[0]!)).toEqual([{ impressions: 3, clicks: 1 }]);
  });

  it("ignora a un comercio sin destacado vigente y los cuerpos inválidos", async () => {
    // El de ids[1] se canceló en el test anterior.
    expect((await event(ids[1]!, "impression", "HOME")).statusCode).toBe(204);
    expect(await stats(ids[1]!)).toEqual([{ impressions: 0, clicks: 0 }]);
    expect((await req("POST", `/v1/public/featured/${ids[0]}/events`, { payload: { kind: "click", surface: "OTRO" } })).statusCode).toBe(400);
  });
});

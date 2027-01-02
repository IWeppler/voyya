import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";

import { adBanners, campaigns, categories, products } from "../src/db/schema";
import { bearer, createTestContext, type TestContext } from "./helpers";

/** Lo +18 no viene en ningún listado público salvo que se pida (spec 001). */

let ctx: TestContext;
let cityId: string;
let merchantId: string;
let owner: string;
let admin: string;
let beerType: string;
const ids: Record<string, string> = {};

type Body = Record<string, unknown>;
const req = (method: "GET" | "POST" | "PUT" | "PATCH", url: string, token?: string, payload?: Body) =>
  ctx.app.inject({ method, url, headers: token ? bearer(token) : {}, ...(payload && { payload }) });
const ok = async (...args: Parameters<typeof req>) => {
  const res = await req(...args);
  expect(res.statusCode, res.body).toBeLessThan(300);
  return res.json();
};
/** Lo mismo, pedido sin decir nada y por un mayor. */
const both = async (path: string) => Promise.all([ok("GET", `/v1/public/${path}`), ok("GET", `/v1/public/${path}?adult=true`)]);

beforeAll(async () => {
  ctx = await createTestContext();
  admin = await ctx.adminToken();
  owner = (await ctx.tokenFor()).token;
  cityId = (await ok("POST", "/v1/admin/cities", admin, { name: "Tostado", province: "Santa Fe" })).id;
  const rubro = (await ok("POST", "/v1/admin/categories", admin, { kind: "MERCHANT", name: "Kioscos" })).id;
  const [existing] = await ctx.db.select({ id: categories.id }).from(categories).where(eq(categories.slug, "cervezas"));
  beerType = existing?.id ?? (await ok("POST", "/v1/admin/categories", admin, { kind: "PRODUCT", name: "Cervezas" })).id;
  merchantId = (await ok("POST", "/v1/merchants", owner, { displayName: "Kiosco Sol", legalName: "Ana Sol", taxId: "20-12345678-6", categoryId: rubro, contactPhone: "3491 123456" })).id;
  const branch = (await ok("POST", `/v1/merchants/${merchantId}/branches`, owner, { name: "Centro", cityId, addressLine: "San Martín 1", acceptsPickup: true, acceptsDelivery: false })).id;
  await ok("PUT", `/v1/merchants/${merchantId}/branches/${branch}/hours`, owner, { ranges: Array.from({ length: 7 }, (_, weekday) => ({ weekday, opensAt: "00:00", closesAt: "24:00" })) });
  const add = async (key: string, payload: Body) => {
    ids[key] = (await ok("POST", `/v1/merchants/${merchantId}/menu/products`, owner, { priceMinor: 500_000, variants: [], modifierGroups: [], ...payload })).id;
  };
  await add("soda", { name: "Soda" });
  await add("fernet", { name: "Fernet 750" });
  await add("rubia", { name: "Andes rubia 473", categoryId: beerType });
  await add("combo", { name: "Previa para dos", comboItems: [{ productId: ids.fernet, quantity: 1 }] });
  await add("burger", { name: "Hamburguesa", modifierGroups: [{ name: "Bebida", minSelect: 1, maxSelect: 1, modifiers: [{ name: "Agua", priceDeltaMinor: 0 }, { name: "Cerveza", priceDeltaMinor: 0 }] }] });
  await add("only", { name: "Bebida del día", variants: [{ name: "Vino", priceMinor: 300_000 }, { name: "Cerveza", priceMinor: 300_000 }] });
  await ctx.db.update(products).set({ imagePath: "foto.webp" });
  await ok("POST", `/v1/merchants/${merchantId}/submit`, owner);
  await ok("POST", `/v1/admin/merchants/${merchantId}/approve`, admin);
});
afterAll(() => ctx.close());

type Named = { name: string };
const SAFE = ["Hamburguesa", "Soda"];
const ALL = ["Andes rubia 473", "Bebida del día", "Fernet 750", "Hamburguesa", "Previa para dos", "Soda"];
const names = (list: Named[]) => list.map((p) => p.name).sort();

it("menú: sin productos ni opciones con alcohol, y avisa que los hay", async () => {
  const [plain, adult] = await both("merchants/kiosco-sol");
  const all = (menu: { sections: Array<{ products: Array<Named & { modifierGroups: Array<{ modifiers: Named[] }> }> }> }) => menu.sections.flatMap((s) => s.products);
  expect([names(all(plain)), names(all(adult))]).toEqual([SAFE, ALL]);
  expect([plain.hasAdultProducts, adult.hasAdultProducts]).toEqual([true, true]);
  const drinks = (menu: typeof plain) => names(all(menu).find((p) => p.name === "Hamburguesa")!.modifierGroups[0]!.modifiers);
  expect([drinks(plain), drinks(adult)]).toEqual([["Agua"], ["Agua", "Cerveza"]]);
});

it("búsqueda y listado de comercios: ni los productos ni el tipo «Cervezas»", async () => {
  const [plain, adult] = await both("cities/tostado/product-index");
  expect([names(plain), names(adult)]).toEqual([SAFE, ALL]);
  const [shops, adultShops] = await both("cities/tostado/merchants");
  expect([shops[0].productCategoryIds, adultShops[0].productCategoryIds]).toEqual([[], [beerType]]);
  expect(await ok("GET", `/v1/public/cities/tostado/merchants?productCategoryId=${beerType}`)).toEqual([]);
  expect(await ok("GET", `/v1/public/cities/tostado/merchants?adult=true&productCategoryId=${beerType}`)).toHaveLength(1);
});

it("ofertas: la de alcohol no aparece y otra toma su lugar; para mayores viene marcada", async () => {
  const offer = (title: string, value: number, productIds: string[] | null) =>
    ok("POST", `/v1/merchants/${merchantId}/promotions`, owner, { kind: "OFFER", title, discountType: "PERCENT", value, productIds, startsAt: new Date(Date.now() - 1000).toISOString() });
  await offer("Previa barata", 50, [ids.combo!]);
  await offer("Semana del vino", 40, null);
  await offer("Soda en oferta", 10, [ids.soda!]);
  const [plain, adult] = await both("cities/tostado/offers");
  expect([plain[0].offer.title, plain[0].offer.ageRestricted, plain[0].others]).toEqual(["Soda en oferta", false, []]);
  expect([adult[0].offer.title, adult[0].offer.ageRestricted, adult[0].others.length]).toEqual(["Previa barata", true, 2]);
  const [menu, adultMenu] = await both("merchants/kiosco-sol");
  expect([menu.offers.length, adultMenu.offers.length]).toEqual([1, 3]);
});

it("banners y campañas: los de alcohol, solo para mayores", async () => {
  const live = { startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 3_600_000) };
  const banner = { merchantId, cityId, status: "APPROVED" as const, imagePath: "banner.webp", priceMinor: 0, ...live };
  await ctx.db.insert(adBanners).values([
    { ...banner, title: "Fernet 750", target: "PRODUCT", productId: ids.fernet },
    { ...banner, title: "Noche de cerveza", target: "MERCHANT" },
    { ...banner, title: "Soda", target: "PRODUCT", productId: ids.soda },
  ]);
  const [plain, adult] = await both("cities/tostado/banners");
  expect(plain.map((b: { title: string; ageRestricted: boolean }) => [b.title, b.ageRestricted])).toEqual([["Soda", false]]);
  expect(adult.filter((b: { ageRestricted: boolean }) => b.ageRestricted)).toHaveLength(2);

  await ctx.db.insert(campaigns).values({ cityId, name: "Finde", title: "Finde largo", productIds: [ids.fernet!], imagePath: "c.webp", ...live });
  const [moment, adultMoment] = await both("cities/tostado/moment");
  expect([moment.moment?.title ?? null, adultMoment.moment.title]).toEqual([null, "Finde largo"]);
});

it("la fecha de nacimiento se carga una vez y solo soporte la borra", async () => {
  const { token, userId } = await ctx.tokenFor();
  const put = (birthDate: string) => req("PUT", "/v1/customer/me/birth-date", token, { birthDate });
  expect((await put("1990-05-20")).statusCode).toBe(404);
  await ok("PUT", "/v1/customer/me", token, { displayName: "Ana Gómez", phone: "3491 555-111" });
  expect((await put("2999-01-01")).statusCode).toBe(400);
  expect((await put("2015-05-20")).json().birthDate).toBe("2015-05-20");
  expect((await put("2015-05-20")).statusCode).toBe(200);
  expect((await put("1990-05-20")).json().error.details.reason).toBe("BIRTH_DATE_SET");
  const res = await req("PATCH", `/v1/admin/customers/${userId}`, admin, { name: "Ana Gómez", phone: "3491 555-111", isTest: false, resetBirthDate: true });
  expect(res.statusCode).toBe(204);
  expect((await put("1990-05-20")).json().birthDate).toBe("1990-05-20");
});

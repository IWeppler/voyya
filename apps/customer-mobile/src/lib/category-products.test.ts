import { describe, expect, it } from "vitest";

import { categoryProducts, typePhotos } from "./category-products";

const product = (productId: string, slug: string, extra: { categoryId?: string | null; imageUrl?: string | null; openNow?: boolean } = {}) => ({
  productId,
  name: productId,
  imageUrl: extra.imageUrl === undefined ? `${productId}.webp` : extra.imageUrl,
  fromPriceMinor: 1_000_000,
  ...(extra.categoryId !== undefined ? { categoryId: extra.categoryId } : { categoryId: "pizza" }),
  merchant: { slug, name: slug, openNow: extra.openNow ?? true },
});
const offer = (slug: string, extra: object = {}) => ({
  merchant: { slug },
  offer: { label: "20% menos", discountType: "PERCENT" as const, value: 20, payQuantity: null, productIds: null, minSubtotalMinor: 0, maxDiscountMinor: null, ...extra },
});
const all = { typeIds: new Set(["pizza"]), merchantSlugs: new Set(["a", "b"]), offers: [] };
const ids = (list: { productId: string }[]) => list.map((p) => p.productId);

describe("categoryProducts", () => {
  it("deja solo los del tipo y de los comercios de la lista", () => {
    const list = [product("1", "a"), product("2", "a", { categoryId: "sushi" }), product("3", "z"), product("4", "b", { categoryId: null })];
    expect(ids(categoryProducts(list, all).rest)).toEqual(["1"]);
  });
  it("pone primero lo abierto y con foto, repartido entre comercios", () => {
    const list = [product("a1", "a"), product("a2", "a"), product("a3", "a", { imageUrl: null }), product("b1", "b"), product("c", "b", { openNow: false })];
    expect(ids(categoryProducts(list, all).rest)).toEqual(["a1", "b1", "a2", "a3", "c"]);
  });
  it("con varias ofertas las separa, con su precio", () => {
    const list = [product("1", "a"), product("2", "a"), product("3", "a"), product("4", "a"), product("5", "b")];
    const { deals, rest } = categoryProducts(list, { ...all, offers: [offer("a", { productIds: ["1", "2", "3"] })] });
    expect(ids(deals)).toEqual(["1", "2", "3"]);
    expect(deals[0]?.deal).toEqual({ label: "20% menos", priceMinor: 800_000 });
    expect(ids(rest)).toEqual(["5", "4"]);
  });
  it("con una sola oferta también la separa", () => {
    const { deals, rest } = categoryProducts([product("1", "a"), product("2", "b")], { ...all, offers: [offer("b")] });
    expect(ids(deals)).toEqual(["2"]);
    expect(ids(rest)).toEqual(["1"]);
  });
  it("el envío gratis no cuenta como producto en oferta", () => {
    const free = offer("a", { label: "Envío gratis", discountType: "FREE_DELIVERY", value: 0 });
    const { deals, rest } = categoryProducts([product("1", "a"), product("2", "a")], { ...all, offers: [free, offer("a", { productIds: ["2"] })] });
    expect(deals.map((p) => [p.productId, p.deal?.label])).toEqual([["2", "20% menos"]]);
    expect(rest.map((p) => [p.productId, p.deal])).toEqual([["1", null]]);
  });
  it("si la oferta pide un mínimo, no promete un precio", () => {
    // Un monto fijo también dice lo que se paga, igual que en «Hoy pagás menos» y en la ficha (ADR 0140).
    expect(categoryProducts([product("1", "a")], { ...all, offers: [offer("a", { label: "$ 4.000 menos", discountType: "FIXED", value: 400_000 })] }).deals[0]?.deal).toEqual({ label: "$ 4.000 menos", priceMinor: 600_000 });
    expect(categoryProducts([product("1", "a")], { ...all, offers: [offer("a", { minSubtotalMinor: 2_000_000 })] }).deals[0]?.deal).toEqual({ label: "20% menos", priceMinor: null });
  });
  it("contra una API sin tipos no muestra nada", () => {
    const { categoryId: _omit, ...old } = product("1", "a");
    expect(categoryProducts([old], all)).toEqual({ deals: [], rest: [] });
  });
});

it("typePhotos prefiere la foto de un comercio abierto", () => {
  expect(typePhotos([product("cerrado", "a", { openNow: false }), product("abierto", "b")]).get("pizza")).toBe("abierto.webp");
});

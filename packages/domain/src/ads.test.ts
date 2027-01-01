import { describe, expect, it } from "vitest";

import { adCopy } from "./ads";

const offer = { label: "2x1", discountType: "NXM" as const, value: 2, payQuantity: 1, productIds: ["c"], productNames: ["Cucurucho de dos bochas"], minSubtotalMinor: 0, maxDiscountMinor: null };
const cone = { productId: "c", name: "Cucurucho de dos bochas", fromPriceMinor: 420_000, priceFrom: false };

describe("lo que dice un banner (ADR 0140)", () => {
  it("el comercio: su nombre, su rubro y «Ver tienda»", () => {
    expect(adCopy({ target: "MERCHANT", merchantName: "Súper Don Luis", category: "Súper y almacén" })).toEqual({
      title: "Súper Don Luis", price: null, detail: "Súper y almacén", terms: null, cta: "Ver tienda", offer: false,
    });
  });

  it("un producto: el precio de hoy, con la oferta que lo rebaja si tiene", () => {
    const product = { productId: "p", name: "Parrillada para dos", fromPriceMinor: 3_200_000, priceFrom: false };
    const ad = (offers: Parameters<typeof adCopy>[0] extends infer S ? (S extends { target: "PRODUCT"; offers: infer O } ? O : never) : never) =>
      adCopy({ target: "PRODUCT", merchantName: "Brasas del Norte", product, offers });
    expect(ad([])).toMatchObject({ title: "Parrillada para dos", price: "$ 32.000", detail: "Brasas del Norte", cta: "Pedir", offer: false });
    const fixed = { ...offer, label: "$ 4.000 menos", discountType: "FIXED" as const, value: 400_000, payQuantity: null, productIds: ["p"] };
    expect(ad([fixed]).price).toBe("$ 28.000");
    // Un 2x1 no baja el precio de uno solo.
    expect(ad([{ ...offer, productIds: null }]).price).toBe("$ 32.000");
    expect(adCopy({ target: "PRODUCT", merchantName: "X", product: { ...product, priceFrom: true }, offers: [] }).price).toBe("Desde $ 32.000");
  });

  it("una oferta: qué es, en qué y lo que se paga; las condiciones siempre a la vista", () => {
    expect(adCopy({ target: "OFFER", merchantName: "Heladería Copos", offer, product: cone })).toEqual({
      title: "2x1 en Cucurucho de dos bochas", price: "2 por $ 4.200", detail: "Heladería Copos", terms: null, cta: "Pedir", offer: true,
    });
    const all = { ...offer, label: "20% menos", discountType: "PERCENT" as const, value: 20, payQuantity: null, productIds: null, productNames: null, minSubtotalMinor: 1_500_000, maxDiscountMinor: 300_000 };
    expect(adCopy({ target: "OFFER", merchantName: "Migas", offer: all, product: null })).toMatchObject({
      title: "20% menos en todo el menú", price: null, terms: "Comprando desde $ 15.000, tope $ 3.000",
    });
    const free = { ...all, label: "Envío gratis", discountType: "FREE_DELIVERY" as const, value: 0, maxDiscountMinor: null };
    expect(adCopy({ target: "OFFER", merchantName: "Migas", offer: free, product: null }).title).toBe("Envío gratis");
  });
});

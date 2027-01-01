import { describe, expect, it } from "vitest";

import { cartDiscount } from "./cart-discount";

const offer = (o: object) => ({ title: "Oferta", discountType: "FIXED" as const, value: 400_000, productIds: ["parrillada"], minSubtotalMinor: 0, maxDiscountMinor: null, ...o });
const line = (productId: string, unitPriceMinor: number, quantity = 1) => ({ productId, unitPriceMinor, quantity });

describe("cartDiscount", () => {
  it("el carrito sin cuenta muestra el mismo descuento que la ficha, una vez por pedido", () => {
    expect(cartDiscount([offer({})], [line("parrillada", 3_200_000, 2)])).toEqual({ title: "Oferta", discountMinor: 400_000, freeDelivery: false });
    expect(cartDiscount([offer({})], [line("otro", 3_200_000)])).toBeNull();
  });
  it("el envío gratis descuenta el envío, solo si llega al mínimo y hay envío", () => {
    const free = offer({ discountType: "FREE_DELIVERY", value: 0, productIds: null, minSubtotalMinor: 1_200_000 });
    expect(cartDiscount([free], [line("a", 1_200_000)], 150_000)).toEqual({ title: "Oferta", discountMinor: 150_000, freeDelivery: true });
    expect(cartDiscount([free], [line("a", 1_200_000)])).toBeNull();
    expect(cartDiscount([free], [line("a", 1_100_000)], 150_000)).toBeNull();
  });
  it("no suma ofertas: gana la que más descuenta", () => {
    expect(cartDiscount([offer({ title: "chica", value: 100_000 }), offer({ title: "grande" })], [line("parrillada", 3_200_000)])?.title).toBe("grande");
  });
});

import { describe, expect, it } from "vitest";

import { addedDiscount, productTicket, type ProductOffer } from "./product-offer";

const offer = (o: Partial<ProductOffer>): ProductOffer => ({ label: "x", discountType: "PERCENT", value: 20, productIds: null, minSubtotalMinor: 0, maxDiscountMinor: null, ...o });
const fixed = offer({ label: "$ 4.000 menos", discountType: "FIXED", value: 400_000, productIds: ["parrillada"] });
const two = offer({ label: "2x1", discountType: "NXM", value: 2, payQuantity: 1, productIds: ["cono"] });
const line = (productId: string, unit: number, quantity = 1) => ({ productId, totalMinor: unit * quantity, quantity });

describe("la oferta en la ficha del producto (ADR 0140)", () => {
  it("un monto fijo se descuenta una vez por pedido, aunque lleve dos", () => {
    expect(addedDiscount([fixed], [], line("parrillada", 3_200_000)).discountMinor).toBe(400_000);
    expect(addedDiscount([fixed], [], line("parrillada", 3_200_000, 2)).discountMinor).toBe(400_000);
    expect(productTicket([fixed], "parrillada", 3_200_000, [], 1)).toEqual({ label: "$ 4.000 menos", title: "Ya está aplicado", detail: "Uno por pedido" });
  });

  it("si el carrito ya la usó, no la promete de nuevo", () => {
    const cart = [line("parrillada", 3_200_000)];
    expect(addedDiscount([fixed], cart, line("parrillada", 3_200_000)).discountMinor).toBe(0);
    expect(productTicket([fixed], "parrillada", 3_200_000, cart, 1)?.title).toBe("Ya la usás en tu carrito");
  });

  it("2x1: con uno dice cuánto sale llevar dos; con dos, o con uno ya en el carrito, está aplicado", () => {
    expect(productTicket([two], "cono", 420_000, [], 1)).toEqual({ label: "2x1", title: "Llevando 2", detail: "Pagás $ 4.200 por los 2" });
    expect(productTicket([two], "cono", 420_000, [], 2)?.title).toBe("Ya está aplicado");
    expect(addedDiscount([two], [line("cono", 420_000)], line("cono", 420_000)).discountMinor).toBe(420_000);
    expect(productTicket([two], "cono", 420_000, [line("cono", 420_000)], 1)?.title).toBe("Ya está aplicado");
  });

  it("con mínimo y en envío gratis dice la condición; sin oferta que lo alcance, nada", () => {
    const min = offer({ label: "20% menos", minSubtotalMinor: 1_500_000 });
    expect(productTicket([min], "a", 500_000, [], 1)).toEqual({ label: "20% menos", title: "Se descuenta solo", detail: "Comprando desde $ 15.000" });
    expect(productTicket([min], "a", 500_000, [line("b", 1_000_000)], 1)?.title).toBe("Ya está aplicado");
    const free = offer({ label: "Envío gratis", discountType: "FREE_DELIVERY", value: 0, minSubtotalMinor: 1_200_000 });
    expect(productTicket([free], "a", 500_000, [], 1)).toMatchObject({ title: "En tu pedido", detail: "Comprando desde $ 12.000" });
    expect(addedDiscount([free], [], line("a", 2_000_000))).toEqual({ offer: null, discountMinor: 0 });
    expect(productTicket([fixed, two], "otro", 100_000, [], 1)).toBeNull();
  });
});

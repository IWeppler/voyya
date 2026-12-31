import { describe, expect, it } from "vitest";

import type { CartLine } from "./cart";
import { MAX_QUANTITY, mergeLines, plainLine } from "./cart-lines";

const line = (key: string, over: Partial<CartLine> = {}): CartLine => ({
  key, productId: "p1", productName: "Parrillada", variantId: null, variantName: null, modifiers: [], quantity: 1, unitPriceMinor: 100, notes: null, ...over,
});
const mod = (id: string, quantity = 1) => ({ modifierId: id, name: id, quantity, priceDeltaMinor: 0 });

describe("productos repetidos en el carrito", () => {
  it("el mismo producto suma cantidad, en su lugar y con el precio nuevo", () => {
    const merged = mergeLines([line("a"), line("b", { productId: "p2" }), line("c", { quantity: 2, unitPriceMinor: 120 })]);
    expect(merged.map((l) => [l.key, l.quantity, l.unitPriceMinor])).toEqual([["a", 3, 120], ["b", 1, 100]]);
  });
  it("con las mismas opciones en otro orden también suma", () => {
    expect(mergeLines([line("a", { modifiers: [mod("x"), mod("y")] }), line("b", { modifiers: [mod("y"), mod("x")] })])).toHaveLength(1);
  });
  it("con otra variante, opción o nota queda aparte", () => {
    expect(mergeLines([line("a"), line("b", { variantId: "v" }), line("c", { modifiers: [mod("x")] }), line("d", { modifiers: [mod("x", 2)] }), line("e", { notes: "sin sal" })])).toHaveLength(5);
  });
  it("no pasa el tope", () => {
    expect(mergeLines([line("a", { quantity: 49 }), line("b", { quantity: 5 })])[0]?.quantity).toBe(MAX_QUANTITY);
  });
  it("los botones de la carta tocan solo la línea sin opciones", () => {
    expect(plainLine([line("a", { notes: "sin sal" }), line("b")], "p1")?.key).toBe("b");
  });
});

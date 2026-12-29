import { describe, expect, it } from "vitest";

import { sells, subcategoriesOf } from "./subcategories";

const cat = (id: string, parentId: string | null = null, slug = id) => ({ id, parentId, slug, name: id });
const catalog = [
  cat("comidas"),
  cat("pizzas", "comidas"),
  cat("sushi", "comidas"),
  cat("empanadas", "comidas"),
  cat("dulce", null, "dulces-y-cafeteria"),
  cat("helados", "dulce"),
  cat("pasteleria", "dulce"),
  cat("pan", "dulce"),
];

describe("subcategorías del inicio (ADR 0130)", () => {
  it("ofrece solo las del grupo que alguien vende, en el orden del catálogo", () => {
    const merchants = [{ productCategoryIds: ["empanadas", "helados"] }, { productCategoryIds: ["pizzas"] }];
    expect(subcategoriesOf("gastronomia", catalog, merchants).map((c) => c.id)).toEqual(["pizzas", "empanadas"]);
  });

  it("Postres toma los dulces de postre, no el pan", () => {
    const merchants = [{ productCategoryIds: ["helados", "pasteleria", "pan"] }];
    expect(subcategoriesOf("heladerias", catalog, merchants).map((c) => c.id)).toEqual(["helados", "pasteleria"]);
    expect(subcategoriesOf("panaderias", catalog, merchants).map((c) => c.id)).toEqual(["helados", "pasteleria", "pan"]);
  });

  it("no muestra la fila con una sola, sin categoría elegida o en un rubro sin grupo", () => {
    expect(subcategoriesOf("gastronomia", catalog, [{ productCategoryIds: ["pizzas"] }])).toEqual([]);
    expect(subcategoriesOf(undefined, catalog, [{ productCategoryIds: ["pizzas", "sushi"] }])).toEqual([]);
    expect(subcategoriesOf("emprendedores", catalog, [{ productCategoryIds: ["pizzas", "sushi"] }])).toEqual([]);
  });

  it("con una API que todavía no manda el dato, no muestra nada ni falla", () => {
    expect(subcategoriesOf("gastronomia", catalog, [{}, {}])).toEqual([]);
    expect(sells({}, "pizzas")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { isAdultProduct, isAdultSelection, isAlcoholicProduct, isDrinkKind, packagedKind } from "./packaged-products";

// Nombres tal como vienen del catálogo maestro.
describe("tipo de un producto envasado por su nombre (ADR 0133)", () => {
  it.each([
    ["Gaseosa Coca-Cola Sabor Original 220 Ml", "gaseosas-y-aguas"],
    ["Coca cola Sin Azúcar 600 Ml", "gaseosas-y-aguas"],
    ["Agua mineral sin gas Glaciar 1,25 lts", "gaseosas-y-aguas"],
    ["Jugo Cepita Naranja 1 L", "jugos"],
    ["Bebida energizante Red Bull 250 ml", "energizantes"],
    ["Cerveza rubia Salta retornable 1 lt", "cervezas"],
    ["Vino tinto Malbec Nico by Luca 750 ml", "vinos"],
    ["Fernet Porta X 450 Cc", "espirituosas"],
    ["Alfajorcitos Jorgito fruta 6 u.", "alfajores-y-budines"],
    ["Alfajor Bon O Bon 40 g.", "alfajores-y-budines"],
    ["Chicle Beldent Globo 10 Gr", "golosinas"],
    ["Caramelos Menthoplus Sprite", "golosinas"],
    ["Papas Fritas Lay's Resto", "snacks"],
    ["Galletitas Champagne X 80 Gr.", "galletitas"],
    ["Bizcochos Don Satur salados 200 g.", "galletitas"],
    ["Helado De Agua Pico Dulce", "helados-envasados"],
  ])("%s → %s", (name, kind) => expect(packagedKind(name)).toBe(kind));

  it.each(["Agua micelar Dove 200 cc.", "Vinagre de vino Menoyo 500 ml", "Jabón Plusbelle Energizante 140 Gr", "Vaso cerveza 500 ml", "Yerba mate CBSé naranja 500 g.", "Leche Uat Vital 3 1l", "Set de copas de vino"])(
    "%s no es una bebida",
    (name) => expect(isDrinkKind(packagedKind(name))).toBe(false),
  );

  it.each(["Cerveza Quilmes 1 L", "Pinta de cerveza rubia", "Copa de vino", "Fernet con coca", "Fernet Branca 750 Ml 2 Vasos", "Sidra 1888", "Gin tonic", "Daikiri de frutilla"])("%s es solo para mayores", (name) =>
    expect(isAlcoholicProduct(name)).toBe(true),
  );

  it.each(["Cerveza Quilmes sin alcohol", "Heineken 0.0", "Pollo al vino", "Bondiola a la cerveza", "Costillitas con salsa de cerveza", "Ginger ale", "Bombones al licor", "Coca-Cola 1,5 L", "Pizza muzzarella", "Vinagre de vino", "Provoleta", "Tarta de jamón y queso"])(
    "%s la puede comprar cualquiera",
    (name) => expect(isAlcoholicProduct(name)).toBe(false),
  );
});

describe("mayores de 18 (spec 001)", () => {
  const product = { marked: false, name: "Pizza muzzarella", alcoholCategory: false };

  it("destildarlo no alcanza si el nombre o el tipo dicen que es alcohol", () => {
    expect(isAdultProduct(product)).toBe(false);
    expect(isAdultProduct({ ...product, marked: true })).toBe(true);
    expect(isAdultProduct({ ...product, name: "Fernet 750" })).toBe(true);
    expect(isAdultProduct({ ...product, name: "Andes rubia 473", alcoholCategory: true })).toBe(true);
    expect(isAdultProduct({ ...product, name: "Quilmes sin alcohol", alcoholCategory: true })).toBe(false);
  });

  it("depende de lo que se elija, no de lo que se podría elegir", () => {
    expect(isAdultSelection(false, ["Grande", "Coca-Cola"])).toBe(false);
    expect(isAdultSelection(false, [null, "Cerveza"])).toBe(true);
    expect(isAdultSelection(false, ["Cerveza sin alcohol"])).toBe(false);
    expect(isAdultSelection(true, [])).toBe(true);
  });
});

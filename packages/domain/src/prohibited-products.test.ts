import { describe, expect, it } from "vitest";

import { isProhibitedProduct } from "./prohibited-products";

describe("productos prohibidos (ADR 0123)", () => {
  it.each(["Cigarrillos", "CIGARRILLO suelto", "Marlboro Box 20", "Philip  Morris x10", "Tabaco para armar", "Vaper descartable", "Vapes", "Elfbar 5000", "Elf Bar", "E-liquid 30 ml", "Líquido con nicotina", "Habanos cubanos"])("no deja: %s", (name) =>
    expect(isProhibitedProduct(name)).toBe(true),
  );
  it.each(["Cigarrillos de chocolate", "Cigarros de masa hojaldre", "Salsa de chile habanero", "Perfume Tabaco y Vainilla", "Encendedor", "Verduras al vapor", "Plancha a vapor", "Hamburguesa Lucky", "Alfajor"])("deja: %s", (name) =>
    expect(isProhibitedProduct(name)).toBe(false),
  );
  it("mira también las variantes y la sección", () => {
    expect(isProhibitedProduct("Atado", null, "Marlboro")).toBe(true);
    expect(isProhibitedProduct("Atado", undefined)).toBe(false);
  });
});

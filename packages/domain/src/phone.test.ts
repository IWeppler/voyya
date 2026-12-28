import { describe, expect, it } from "vitest";

import { argentinePhoneKeys, localArgentinePhone, toArgentineMobile } from "./phone";

describe("teléfono argentino para el código (ADR 0077)", () => {
  it.each(["3491 555123", "03491 555123", "+54 9 3491 555123", "549 3491 555-123", "54 3491 555123", "(3491) 55-5123", "3491 15 555123", "0 3491 15-555123", "+54 9 3491 15 555123", "0054 9 3491 555123", "9 3491 555123"])("%s", (input) => {
    expect(toArgentineMobile(input)).toBe("+5493491555123");
  });

  it.each(["", "555123", "15 555123", "3491 5551234", "1234567890123"])("no sirve: %s", (input) => {
    expect(toArgentineMobile(input)).toBeNull();
  });

  it.each(["3491 555123", "03491 555123", "+54 9 3491 555123", "+54 3491 555123", "3491 15 555123", "03491 15-555123", "+54 9 3491 15 555123"])(
    "para comparar: %s",
    (input) => {
      expect(argentinePhoneKeys(input)).toEqual(["3491555123"]);
    },
  );

  it("para comparar: el 15 va después de la característica; incompleto, ninguno", () => {
    expect(argentinePhoneKeys("11 15 1555 1234")).toEqual(["1115551234"]);
    expect(argentinePhoneKeys("3415 15 551234")).toEqual(["3415551234"]);
    expect(argentinePhoneKeys("555123")).toEqual([]);
  });

  it("muestra los 10 dígitos", () => {
    expect(localArgentinePhone("+5493491555123")).toBe("3491 555123");
    expect(localArgentinePhone("5493491555123")).toBe("3491 555123");
    expect(localArgentinePhone(null)).toBe("");
  });
});

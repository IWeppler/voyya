import { describe, expect, it } from "vitest";

import { adultPart, ageRefusalReason, isAgeRefusal } from "./age-check";

const beer = { totalMinor: 300_000, ageRestricted: true };
const burger = { totalMinor: 700_000, ageRestricted: false };

describe("control del DNI al entregar", () => {
  it("lo +18 se lleva su parte del descuento", () => {
    expect(adultPart([beer, burger], 0)).toEqual({ amountMinor: 300_000, everything: false });
    expect(adultPart([beer, burger], 100_000)).toEqual({ amountMinor: 270_000, everything: false });
  });

  it("si todo es +18 no queda nada para entregar", () => {
    expect(adultPart([beer], 0).everything).toBe(true);
    expect(adultPart([burger], 0)).toEqual({ amountMinor: 0, everything: false });
    expect(adultPart([], 0).everything).toBe(false);
  });

  it("un descuento que cubre todo no deja importe negativo", () => {
    expect(adultPart([beer], 999_999_999).amountMinor).toBe(0);
  });

  it("distingue lo entregado de lo que no", () => {
    expect([isAgeRefusal("VERIFIED"), isAgeRefusal(null), isAgeRefusal("NO_ID")]).toEqual([false, false, true]);
    expect(ageRefusalReason("NO_ID")).toBe("No se entregó lo +18 porque no mostraron el DNI");
  });
});

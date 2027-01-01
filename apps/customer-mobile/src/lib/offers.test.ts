import { formatARSWhole } from "@pedilo/domain";
import { describe, expect, it } from "vitest";

import { offerLabel } from "./offers";

describe("offerLabel", () => {
  const free = { label: "Envío gratis", discountType: "FREE_DELIVERY", minSubtotalMinor: 1_200_000 };
  it("el envío gratis con mínimo dice desde cuánto", () => {
    expect(offerLabel(free)).toBe(`Envío gratis desde ${formatARSWhole(1_200_000)}`);
  });
  it("sin mínimo, o si es un descuento, queda igual", () => {
    expect(offerLabel({ ...free, minSubtotalMinor: 0 })).toBe("Envío gratis");
    expect(offerLabel({ label: "20% menos", discountType: "PERCENT", minSubtotalMinor: 1_200_000 })).toBe("20% menos");
  });
});

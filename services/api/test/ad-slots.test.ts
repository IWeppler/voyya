import { describe, expect, it } from "vitest";

import { nextFreeStart, peakOverlap } from "../src/modules/ads/slots";

const day = (n: number) => new Date(Date.UTC(2026, 0, n));
const span = (from: number, to: number) => ({ startsAt: day(from), endsAt: day(to) });

describe("cupo de publicidad (ADR 0128)", () => {
  it("cuenta los que coinciden a la vez, no todos los del período", () => {
    expect(peakOverlap([span(1, 2), span(3, 4)], span(1, 8))).toBe(1);
    expect(peakOverlap([span(1, 4), span(3, 5)], span(1, 8))).toBe(2);
    expect(peakOverlap([], span(1, 8))).toBe(0);
  });

  it("uno que termina justo cuando empieza otro no coincide", () => {
    expect(peakOverlap([span(1, 3), span(3, 5)], span(1, 5))).toBe(1);
    expect(peakOverlap([span(1, 3)], span(3, 5))).toBe(0);
  });

  it("dice desde cuándo entra uno de la misma duración", () => {
    // Libre del 4 al 5, pero uno de tres días recién entra el 7.
    expect(nextFreeStart([span(1, 4), span(5, 7)], span(1, 4), 1)).toEqual(day(7));
    expect(nextFreeStart([span(1, 4), span(2, 6)], span(1, 4), 2)).toEqual(day(4));
  });
});

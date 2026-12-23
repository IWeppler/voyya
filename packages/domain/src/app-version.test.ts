import { expect, it } from "vitest";

import { mustUpdateApp } from "./app-version";

it("solo frena a los builds más viejos que el mínimo", () => {
  expect(mustUpdateApp("11", 12)).toBe(true);
  expect(mustUpdateApp("12", 12)).toBe(false);
  expect(mustUpdateApp("100", 12)).toBe(false);
});

it("sin mínimo o sin saber el build, la app sigue andando", () => {
  expect(mustUpdateApp("1", null)).toBe(false);
  expect(mustUpdateApp("1", undefined)).toBe(false);
  expect(mustUpdateApp(null, 12)).toBe(false);
  expect(mustUpdateApp("0.1.0", 12)).toBe(false);
});

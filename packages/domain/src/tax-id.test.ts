import { describe, expect, it } from "vitest";

import { formatTaxId, isValidTaxId, normalizeTaxId, taxIdLabel } from "./tax-id";

describe("CUIT o DNI", () => {
  it.each(["12345678", "12.345.678", "5.123.456", "20-12345678-6", "20123456786"])("acepta %s", (value) => {
    expect(isValidTaxId(value)).toBe(true);
  });

  it.each(["", "123456", "123456789", "01234567", "1234567A", "20-12345678-5"])("rechaza «%s»", (value) => {
    expect(isValidTaxId(value)).toBe(false);
  });

  it("dice cuál es y lo muestra con su formato", () => {
    expect([taxIdLabel("12.345.678"), formatTaxId("12345678")]).toEqual(["DNI", "12.345.678"]);
    expect(formatTaxId("5123456")).toBe("5.123.456");
    expect([taxIdLabel("20123456786"), formatTaxId("20123456786")]).toEqual(["CUIT", "20-12345678-6"]);
    expect(normalizeTaxId("12.345.678")).toBe("12345678");
  });
});

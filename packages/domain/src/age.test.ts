import { describe, expect, it } from "vitest";

import { isAdult, isBirthDate, maskBirthDate, parseBirthDate } from "./age";

// 1/1/2027 a las 23:30 en la Argentina: en UTC ya es 2 de enero.
const night = new Date("2027-01-02T02:30:00Z");

describe("edad (spec 001)", () => {
  it("cumple 18 el día del cumpleaños, con la hora de la Argentina", () => {
    expect(isAdult("2009-01-01", night)).toBe(true);
    expect(isAdult("2009-01-02", night)).toBe(false);
    expect(isAdult("1990-05-20", night)).toBe(true);
    expect(isAdult(null, night)).toBe(false);
  });

  it("nacido un 29 de febrero: los cumple el 1 de marzo si el año no es bisiesto", () => {
    expect(isAdult("2008-02-29", new Date("2026-02-28T15:00:00Z"))).toBe(false);
    expect(isAdult("2008-02-29", new Date("2026-03-01T15:00:00Z"))).toBe(true);
  });

  it.each(["2027-01-02", "1900-01-01", "1990-02-30", "1990-13-01", "ayer", ""])("%s no es una fecha de nacimiento", (date) =>
    expect(isBirthDate(date, night)).toBe(false),
  );

  it("se escribe día, mes y año", () => {
    expect(parseBirthDate("5/3/1990", night)).toBe("1990-03-05");
    expect(parseBirthDate("31/02/1990", night)).toBeNull();
    expect(parseBirthDate("05/03/90", night)).toBeNull();
    expect(maskBirthDate("05031990")).toBe("05/03/1990");
    expect(maskBirthDate("05/0")).toBe("05/0");
  });
});

import { describe, expect, it, vi } from "vitest";

vi.mock("./storage", () => ({ kv: { get: async () => null, set: async () => {}, remove: async () => {} } }));
const { ageStatus } = await import("./age");

const now = new Date("2027-01-01T15:00:00Z");
const status = (signedIn: boolean, profile: { birthDate?: string | null } | null | undefined, device: string | null | undefined) => ageStatus({ signedIn, profile, device }, now);

describe("edad (spec 001)", () => {
  it("sin cuenta vale la del celular", () => {
    expect(status(false, undefined, undefined)).toBe("loading");
    expect(status(false, undefined, null)).toBe("unknown");
    expect(status(false, undefined, "1990-05-20")).toBe("adult");
    expect(status(false, undefined, "2015-05-20")).toBe("minor");
  });

  it("con cuenta manda la cuenta, aunque el celular diga otra cosa", () => {
    expect(status(true, { birthDate: "2015-05-20" }, "1990-05-20")).toBe("minor");
    expect(status(true, { birthDate: "1990-05-20" }, null)).toBe("adult");
    expect(status(true, undefined, "1990-05-20")).toBe("loading");
  });

  it("con cuenta sin fecha, la del celular hasta que pase a la cuenta", () => {
    expect(status(true, { birthDate: null }, "1990-05-20")).toBe("adult");
    expect(status(true, null, null)).toBe("unknown");
    // Perfil guardado por una versión anterior de la app.
    expect(status(true, {}, null)).toBe("unknown");
  });
});

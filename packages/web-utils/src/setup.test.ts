import { describe, expect, it } from "vitest";

import { isSetupSlug, resumeSlug, type SetupFacts, setupSteps, slugAfter, slugBefore } from "./setup";

const nothing: SetupFacts = { logo: false, cover: false, location: null, availableProducts: 0, paymentsReady: false };
const location = { active: true, acceptsPickup: false, acceptsDelivery: false, activeZones: 0, hours: 0 };
const done = (facts: SetupFacts) => setupSteps(facts).filter((s) => s.done).map((s) => s.slug);

describe("setupSteps", () => {
  it("recién registrado: solo están los datos del negocio", () => {
    expect(done(nothing)).toEqual(["negocio"]);
  });

  it("las fotos cuentan cuando están las dos", () => {
    expect(done({ ...nothing, logo: true })).toEqual(["negocio"]);
    expect(done({ ...nothing, logo: true, cover: true })).toEqual(["negocio", "fotos"]);
  });

  it("fotos y cobros no frenan el envío a revisión", () => {
    expect(setupSteps(nothing).filter((s) => !s.required).map((s) => s.slug)).toEqual(["fotos", "cobros"]);
  });

  it("con envío hace falta una zona activa; solo retiro no alcanza", () => {
    const delivery = { ...location, acceptsDelivery: true };
    expect(done({ ...nothing, location: delivery })).toEqual(["negocio", "local"]);
    expect(done({ ...nothing, location: { ...delivery, activeZones: 1 } })).toEqual(["negocio", "local", "entregas"]);
    expect(done({ ...nothing, location: { ...location, acceptsPickup: true } })).toEqual(["negocio", "local"]);
  });

  it("un local que no recibe pedidos no cuenta", () => {
    expect(done({ ...nothing, location: { ...location, active: false, acceptsPickup: true, hours: 5 } })).toEqual(["negocio"]);
  });
});

describe("resumeSlug", () => {
  it("retoma después de lo último que hizo", () => {
    expect(resumeSlug(setupSteps(nothing))).toBe("fotos");
    expect(resumeSlug(setupSteps({ ...nothing, location }))).toBe("entregas");
  });

  it("lo que salteó no lo hace volver atrás", () => {
    expect(resumeSlug(setupSteps({ ...nothing, availableProducts: 3 }))).toBe("cobros");
  });

  it("con todo hecho va a la revisión final", () => {
    expect(resumeSlug(setupSteps({ ...nothing, paymentsReady: true }))).toBe("revisar");
  });
});

describe("orden de los pasos", () => {
  it("siguiente y anterior", () => {
    expect(slugAfter("negocio")).toBe("fotos");
    expect(slugAfter("cobros")).toBe("revisar");
    expect(slugBefore("fotos")).toBe("negocio");
    expect(slugBefore("negocio")).toBeNull();
  });

  it("reconoce los pasos de la URL", () => {
    expect(isSetupSlug("cobros")).toBe(true);
    expect(isSetupSlug("otro")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { checkSurvey, discountSpotsLeft, lostPerMonthMinor, partialSurvey, signupAnswers, surveyQuestions, surveyScreens, surveyStep } from "./surveys";

const merchant = {
  businessName: "Pizzería Luis",
  category: "FOOD",
  weeklyOrders: "UP_TO_50",
  menuPlace: "ON_REQUEST",
  pricesUpdated: "OLDER",
  priceQuestions: "FROM_5_TO_20",
  busyMessages: "SOME_LOST",
  slowReply: "BUYS_ELSEWHERE",
  buyersOfTen: "FROM_2_TO_4",
  lostOrders: 3,
  ticketMinor: 1_200_000,
  delivery: "HIRED",
  priceStyle: "FIXED",
  monthlyFee: "FROM_10_TO_20",
  launch: "YES",
  personName: "Luis",
};
const customer = {
  orders30d: "FOUR_TO_TEN",
  knewMerchant: "NO",
  searchedIn: "INSTAGRAM",
  problems: ["SLOW_REPLY"],
  outcome: "OTHER_MERCHANT",
  nextOrder: "YES",
  feeStyle: "PER_ORDER",
  phoneOs: "ANDROID",
  notify: "NO",
  personName: "Ana",
};
const ids = (audience: "CUSTOMER" | "MERCHANT", answers: Record<string, string>) => surveyScreens(audience, answers).map((s) => s.id);

describe("cuestionarios", () => {
  it("acepta respuestas completas, con las opcionales vacías", () => {
    expect(checkSurvey("MERCHANT", merchant)).toEqual({ ok: true, answers: merchant });
    expect(checkSurvey("CUSTOMER", customer)).toEqual({ ok: true, answers: customer });
  });

  it("a quien no tuvo pedidos no le pregunta por ellos", () => {
    expect(ids("CUSTOMER", { orders30d: "NONE" })).not.toContain("last-order");
    expect(ids("CUSTOMER", { orders30d: "MORE_THAN_TEN" })).toContain("last-order");
    const asksDelivery = (weeklyOrders: string) => surveyScreens("MERCHANT", { weeklyOrders }).flatMap((s) => s.questions).some((q) => q.key === "delivery");
    expect(asksDelivery("NONE")).toBe(false);
    expect(asksDelivery("UP_TO_20")).toBe(true);
    // Las ventas perdidas se le preguntan igual: también las pierde quien no hace envíos.
    expect(ids("MERCHANT", { weeklyOrders: "NONE" })).toContain("lost");
  });

  it("descarta lo que no corresponde: preguntas ocultas, claves y opciones inventadas", () => {
    const result = checkSurvey("CUSTOMER", { ...customer, orders30d: "NONE", otra: "x" });
    expect(result).toEqual({ ok: true, answers: { orders30d: "NONE", nextOrder: "YES", feeStyle: "PER_ORDER", phoneOs: "ANDROID", notify: "NO", personName: "Ana" } });
    expect(checkSurvey("CUSTOMER", { ...customer, nextOrder: "QUIZAS" })).toMatchObject({ ok: false, errors: { nextOrder: "Elegí una opción." } });
  });

  it("dice qué falta", () => {
    expect(checkSurvey("MERCHANT", { ...merchant, businessName: " ", priceStyle: undefined, monthlyFee: undefined })).toEqual({
      ok: false,
      errors: { businessName: "Completá este dato.", priceStyle: "Elegí una opción." },
    });
    expect(checkSurvey("MERCHANT", { ...merchant, lostOrders: -1 })).toMatchObject({ ok: false, errors: { lostOrders: expect.any(String) } });
    expect(checkSurvey("MERCHANT", { ...merchant, lostOrders: 2.5 })).toMatchObject({ ok: false });
  });

  it("de lo que pasó se puede marcar todo", () => {
    const problems = ["SLOW_REPLY", "NO_PRICES", "DELIVERY_COST", "CLOSED", "NO_DELIVERY", "LATE"];
    expect(checkSurvey("CUSTOMER", { ...customer, problems })).toMatchObject({ ok: true, answers: { problems } });
  });

  it("al cliente no le sugiere un precio; al comercio le da rangos de cuota para sumarlos (ADR 0107)", () => {
    expect(JSON.stringify(surveyScreens("CUSTOMER", {}))).not.toMatch(/\$\s?\d/);
    expect(surveyQuestions("CUSTOMER").map((q) => q.key)).toContain("fairPrice");
    expect(checkSurvey("MERCHANT", { ...merchant, monthlyFee: "UP_TO_10" })).toMatchObject({ ok: true, answers: { monthlyFee: "UP_TO_10" } });
    expect(checkSurvey("MERCHANT", { ...merchant, monthlyFee: "El 5 por ciento" })).toMatchObject({ ok: false });
  });

  it("al comercio le pregunta cuánto solo por la forma de cobro que eligió (ADR 0115)", () => {
    const asks = (priceStyle: string) =>
      surveyScreens("MERCHANT", { priceStyle }).flatMap((s) => s.questions).map((q) => q.key).filter((k) => ["commissionRate", "saleFee", "monthlyFee"].includes(k));
    expect(["COMMISSION", "PER_ORDER", "FIXED", "MIX", "UNSURE"].map(asks)).toEqual([["commissionRate"], ["saleFee"], ["monthlyFee"], [], []]);
    expect(checkSurvey("MERCHANT", { ...merchant, priceStyle: "COMMISSION" })).toEqual({ ok: false, errors: { commissionRate: "Elegí una opción." } });
    const { monthlyFee: _, ...rest } = merchant;
    const byRate = { ...rest, priceStyle: "COMMISSION", commissionRate: "UP_TO_3" };
    expect(checkSurvey("MERCHANT", { ...byRate, monthlyFee: "UP_TO_10" })).toEqual({ ok: true, answers: byRate });
  });

  it("los lugares con descuento arrancan en 5 y no bajan de 0", () => {
    expect([0, 1, 5, 9].map(discountSpotsLeft)).toEqual([5, 4, 0, 0]);
  });

  it("es corto: hasta 7 pantallas para un cliente y 8 para un comercio", () => {
    expect(surveyScreens("CUSTOMER", {}).length).toBeLessThanOrEqual(7);
    expect(surveyScreens("MERCHANT", {}).length).toBeLessThanOrEqual(8);
  });

  it("si vende otra cosa pregunta cuál", () => {
    expect(checkSurvey("MERCHANT", { ...merchant, category: "OTHER" })).toMatchObject({ ok: false, errors: { categoryOther: "Completá este dato." } });
    expect(checkSurvey("MERCHANT", { ...merchant, category: "OTHER", categoryOther: "Flores" })).toMatchObject({ ok: true, answers: { categoryOther: "Flores" } });
    expect(checkSurvey("MERCHANT", { ...merchant, categoryOther: "Flores" })).toEqual({ ok: true, answers: merchant });
  });

  it("farmacia se puede elegir, y a un emprendimiento le pregunta de qué es", () => {
    expect(checkSurvey("MERCHANT", { ...merchant, category: "PHARMACY" })).toMatchObject({ ok: true });
    expect(checkSurvey("MERCHANT", { ...merchant, category: "VENTURE" })).toMatchObject({ ok: false, errors: { ventureKind: "Completá este dato." } });
    expect(checkSurvey("MERCHANT", { ...merchant, category: "VENTURE", ventureKind: "Velas" })).toMatchObject({ ok: true, answers: { ventureKind: "Velas" } });
    expect(checkSurvey("MERCHANT", { ...merchant, ventureKind: "Velas" })).toEqual({ ok: true, answers: merchant });
  });

  it("a quien pediría por Voyya no le pregunta de qué dependería", () => {
    const asks = (nextOrder: string) => surveyScreens("CUSTOMER", { nextOrder }).flatMap((x) => x.questions).some((q) => q.key === "dependsOn");
    expect(asks("YES")).toBe(false);
    expect(asks("MAYBE")).toBe(true);
  });

  it("al comercio le pregunta qué le falla y cuánto pierde antes de contarle qué es Voyya", () => {
    const order = ids("MERCHANT", {});
    expect(order.slice(-5)).toEqual(["messages", "slow-reply", "lost", "voyya", "launch"]);
  });

  it("al final le pregunta si contamos con él para el lanzamiento, y le dice que lo ayudamos (ADR 0115)", () => {
    const last = surveyScreens("MERCHANT", {}).at(-1)!;
    expect(last.questions[0]!.key).toBe("launch");
    expect(last.intro?.join(" ")).toContain("te ayudamos con todo");
    expect(checkSurvey("MERCHANT", { ...merchant, launch: undefined })).toEqual({ ok: false, errors: { launch: "Elegí una opción." } });
  });

  it("lo primero es el nombre, para poder llamar a quien no termina (ADR 0119)", () => {
    for (const audience of ["MERCHANT", "CUSTOMER"] as const) {
      const first = surveyScreens(audience, {})[0]!;
      expect(first.id).toBe("contact");
      expect(first.questions.map((q) => q.key)).toContain("personName");
    }
  });

  it("sin terminar, guarda solo lo que está bien y dice en qué pantalla quedó", () => {
    const answers = { businessName: "Pizzería Luis ", personName: "Luis", category: "FOOD", weeklyOrders: "INVENTADA", lostOrders: -1, otra: "x" };
    expect(partialSurvey("MERCHANT", answers)).toEqual({ businessName: "Pizzería Luis", personName: "Luis", category: "FOOD" });
    expect(surveyStep("MERCHANT", { businessName: "Pizzería Luis", personName: "Luis" })).toMatchObject({ step: 2, total: 8, title: "¿Qué vendés?" });
    expect(surveyStep("MERCHANT", { ...merchant, launch: undefined })).toMatchObject({ step: 8, total: 8 });
    expect(surveyStep("MERCHANT", {})).toMatchObject({ step: 1 });
  });

  it("puede no saber cuántas ventas perdió, pero sí tiene que decir cuánto vale una", () => {
    expect(checkSurvey("MERCHANT", { ...merchant, lostOrders: "UNSURE" })).toEqual({ ok: true, answers: { ...merchant, lostOrders: "UNSURE" } });
    expect(checkSurvey("MERCHANT", { ...merchant, ticketMinor: "UNSURE" })).toMatchObject({ ok: false, errors: { ticketMinor: expect.any(String) } });
    expect(lostPerMonthMinor("UNSURE", 1_200_000)).toBeNull();
  });

  it("«Nada, salió todo bien» no se combina con otras opciones", () => {
    expect(checkSurvey("CUSTOMER", { ...customer, problems: ["NONE", "LATE"] })).toMatchObject({ ok: false, errors: { problems: expect.any(String) } });
    expect(checkSurvey("CUSTOMER", { ...customer, problems: ["NONE"] })).toMatchObject({ ok: true });
  });
});

describe("cuánto pierde un comercio por mes", () => {
  it("pedidos perdidos por semana × lo que vale uno, redondeado para abajo a $5.000", () => {
    expect(lostPerMonthMinor(3, 1_200_000)).toBe(15_500_000);
  });
  it("sin pérdidas o sin dato no inventa nada", () => {
    expect(lostPerMonthMinor(0, 1_200_000)).toBeNull();
    expect(lostPerMonthMinor(undefined, 1_200_000)).toBeNull();
    expect(lostPerMonthMinor(3, undefined)).toBeNull();
    expect(lostPerMonthMinor(1, 100)).toBeNull();
  });
});

it("quien deja sus datos entra a «Interesados» con respuestas equivalentes", () => {
  expect(signupAnswers("MERCHANT", merchant)).toEqual({ businessName: "Pizzería Luis", category: "FOOD", delivery: "HIRED", weeklyOrders: "UP_TO_50" });
  expect(signupAnswers("MERCHANT", { ...merchant, weeklyOrders: "NONE", delivery: undefined })).toMatchObject({ delivery: "NONE" });
  expect(signupAnswers("CUSTOMER", customer)).toEqual({ wouldUse: "YES", orderFrequency: "WEEKLY", categories: [] });
  expect(signupAnswers("CUSTOMER", { ...customer, orders30d: "NONE" })).toMatchObject({ orderFrequency: "RARELY" });
});

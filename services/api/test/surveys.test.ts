import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { interestSignups, surveyResponses } from "../src/modules/interest/schema";
import { bearer, createTestContext, type TestContext } from "./helpers";

let ctx: TestContext;
let admin: string;
beforeAll(async () => {
  ctx = await createTestContext();
  admin = await ctx.adminToken();
});
afterAll(() => ctx.close());
beforeEach(async () => {
  await ctx.db.delete(surveyResponses);
  await ctx.db.delete(interestSignups);
});

const customer = {
  audience: "CUSTOMER",
  source: "Instagram",
  answers: { orders30d: "NONE", nextOrder: "YES", feeStyle: "PER_ORDER", fairPrice: "Lo que sale un alfajor", phoneOs: "IPHONE", notify: "NO", personName: "Ana" },
};
const merchant = {
  audience: "MERCHANT",
  answers: {
    businessName: "Pizzería Luis",
    category: "FOOD",
    weeklyOrders: "UP_TO_20",
    menuPlace: "ON_REQUEST",
    lostOrders: 3,
    ticketMinor: 1_200_000,
    delivery: "NONE",
    pricesUpdated: "OLDER",
    priceQuestions: "FROM_5_TO_20",
    busyMessages: "SOME_LOST",
    slowReply: "BUYS_ELSEWHERE",
    buyersOfTen: "FROM_2_TO_4",
    priceStyle: "COMMISSION",
    commissionRate: "UP_TO_3",
    launch: "NO",
    personName: "Luis",
  },
};
const contact = "3491 555124";

let visitor = 0;
/** Cada envío es de una persona distinta, salvo que el test pase su celular. */
const post = (payload: object) => {
  const n = ++visitor;
  return ctx.app.inject({ method: "POST", url: "/v1/public/surveys", payload: { contact: `3491 ${600000 + n}`, ...payload }, remoteAddress: `10.1.0.${n}` });
};
const get = async (url: string) => (await ctx.app.inject({ method: "GET", url, headers: bearer(admin) })).json();

describe("cuestionarios (ADR 0089)", () => {
  it("sin celular o sin nombre no se guarda (ADR 0109)", async () => {
    expect((await post({ ...customer, contact: null })).json().error.details).toEqual({ reason: "CONTACT_REQUIRED" });
    const { personName: _, ...anonymous } = customer.answers;
    expect((await post({ ...customer, answers: anonymous })).json().error.details).toMatchObject({ reason: "INVALID_ANSWERS" });
    expect(await ctx.db.select().from(surveyResponses)).toHaveLength(0);
    expect((await post({ ...customer, contact })).statusCode).toBe(201);
    const [row] = await ctx.db.select().from(surveyResponses);
    expect(row).toMatchObject({ audience: "CUSTOMER", source: "instagram", answers: customer.answers });
  });

  it("la persona entra a «Interesados» y si contesta de nuevo cuenta una vez", async () => {
    await post({ ...merchant, contact });
    await post({ ...merchant, contact: "+54 9 3491 555124", answers: { ...merchant.answers, priceStyle: "FIXED", monthlyFee: "UP_TO_10" } });
    const report = await get("/v1/admin/interest?audience=MERCHANT");
    expect(report.total).toBe(1);
    expect(report.items[0]).toMatchObject({
      name: "Luis",
      city: null,
      answers: { businessName: "Pizzería Luis", category: "FOOD", delivery: "NONE", weeklyOrders: "UP_TO_20" },
      survey: { lostOrders: 3, priceStyle: "FIXED" },
    });
    expect(await ctx.db.select().from(surveyResponses)).toHaveLength(1);
  });

  it("no pisa las respuestas de quien ya se había anotado", async () => {
    const answers = { wouldUse: "MAYBE", orderFrequency: "WEEKLY", categories: ["FOOD"] };
    await ctx.app.inject({ method: "POST", url: "/v1/public/interest", payload: { audience: "CUSTOMER", name: "Ana", contact, city: "Ceres", promoOptIn: true, answers }, remoteAddress: "10.1.1.1" });
    await post({ ...customer, contact });
    expect((await get("/v1/admin/interest?audience=CUSTOMER")).items[0]).toMatchObject({ name: "Ana", city: "Ceres", promoOptIn: true, answers, survey: customer.answers });
  });

  describe("sin terminar (ADR 0119)", () => {
    const progress = (payload: object) => ctx.app.inject({ method: "POST", url: "/v1/public/surveys/progress", payload: { contact, ...payload }, remoteAddress: "10.1.2.1" });
    const started = { audience: "MERCHANT", answers: { businessName: "Pizzería Luis", personName: "Luis", category: "FOOD", weeklyOrders: "INVENTADA" } };

    it("queda guardada con lo que contestó, y no suma en resultados ni ocupa un lugar con descuento", async () => {
      expect((await progress(started)).statusCode).toBe(200);
      const { items } = await get("/v1/admin/interest?audience=MERCHANT");
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ name: "Luis", answers: {}, surveyUnfinished: true, survey: { businessName: "Pizzería Luis", personName: "Luis", category: "FOOD" } });
      expect((await get("/v1/admin/interest/results")).MERCHANT).toMatchObject({ total: 0, unfinished: 1 });
      expect((await ctx.app.inject({ method: "GET", url: "/v1/public/survey-spots" })).json().spotsLeft).toBe(5);
      expect((await get("/v1/admin/merchant-directory")).items).toMatchObject([{ name: "Pizzería Luis", freeSpot: false }]);
    });

    it("al terminarla es la misma persona, y un avance que llega tarde no la cambia", async () => {
      await progress(started);
      expect((await post({ ...merchant, contact })).json()).toMatchObject({ freeSpot: true });
      await progress(started);
      const { items } = await get("/v1/admin/interest?audience=MERCHANT");
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({ surveyUnfinished: false, survey: merchant.answers, answers: { businessName: "Pizzería Luis", category: "FOOD", delivery: "NONE", weeklyOrders: "UP_TO_20" } });
      expect((await get("/v1/admin/interest/results")).MERCHANT).toMatchObject({ total: 1, unfinished: 0 });
    });

    it("los lugares van por quién termina primero, no por quién empieza", async () => {
      await progress(started);
      for (let i = 0; i < 5; i++) expect((await post(merchant)).json().freeSpot).toBe(true);
      expect((await post({ ...merchant, contact })).json().freeSpot).toBe(false);
    });

    it("sin nombre o sin celular no guarda, y a un bot tampoco", async () => {
      expect((await progress({ ...started, contact: "123" })).statusCode).toBe(400);
      expect((await progress({ ...started, answers: { businessName: "Pizzería Luis" } })).statusCode).toBe(400);
      expect((await progress({ ...started, trap: "x" })).statusCode).toBe(200);
      expect(await ctx.db.select().from(surveyResponses)).toHaveLength(0);
    });
  });

  it("el celular con 15 o sin característica es la misma persona (ADR 0119)", async () => {
    for (const written of ["3491 15 555124", "15 555124", "555124", contact]) expect((await post({ ...customer, contact: written })).statusCode).toBe(201);
    expect((await get("/v1/admin/interest?audience=CUSTOMER")).items).toMatchObject([{ phone: "+5493491555124" }]);
  });

  it("pide un celular, no un email", async () => {
    for (const body of [customer, merchant]) {
      expect((await post({ ...body, contact: "ana@example.com" })).json().error.details).toEqual({ reason: "INVALID_CONTACT" });
    }
  });

  it("rechaza respuestas inválidas y no guarda las de un bot", async () => {
    expect((await post({ ...customer, answers: { nextOrder: "YES" } })).statusCode).toBe(400);
    expect((await post({ ...customer, trap: "x" })).statusCode).toBe(201);
    expect(await ctx.db.select().from(surveyResponses)).toHaveLength(0);
  });

  it("al borrar a una persona se va también su cuestionario", async () => {
    await post({ ...merchant, contact });
    const { id } = (await get("/v1/admin/interest?audience=MERCHANT")).items[0];
    await ctx.app.inject({ method: "DELETE", url: `/v1/admin/interest/${id}`, headers: bearer(admin) });
    expect(await ctx.db.select().from(surveyResponses)).toHaveLength(0);
  });

  it("el admin ve el conteo de cada pregunta, lo que pierden los comercios y lo que escribieron, sin decir quién", async () => {
    await post(merchant);
    await post({ ...merchant, answers: { ...merchant.answers, lostOrders: 0, priceStyle: "FIXED", monthlyFee: "UP_TO_10" } });
    await post(customer);
    const { CUSTOMER, MERCHANT } = await get("/v1/admin/interest/results");
    expect(MERCHANT).toMatchObject({ total: 2, lostPerMonthMinor: 15_500_000, merchantsLosing: 1 });
    expect(MERCHANT.questions.find((q: { key: string }) => q.key === "priceStyle")).toEqual({
      key: "priceStyle",
      answered: 2,
      counts: [
        { option: "COMMISSION", count: 1 },
        { option: "PER_ORDER", count: 0 },
        { option: "FIXED", count: 1 },
        { option: "MIX", count: 0 },
        { option: "UNSURE", count: 0 },
      ],
    });
    expect(MERCHANT.comments).toEqual([]);
    expect(MERCHANT.questions.find((q: { key: string }) => q.key === "monthlyFee")).toMatchObject({ answered: 1 });
    expect(MERCHANT.questions.find((q: { key: string }) => q.key === "commissionRate")).toMatchObject({ answered: 1 });
    expect(CUSTOMER.comments).toEqual([{ question: "fairPrice", texts: ["Lo que sale un alfajor"] }]);
    expect(JSON.stringify(MERCHANT)).not.toContain("Luis");
    const { token } = await ctx.tokenFor();
    expect((await ctx.app.inject({ method: "GET", url: "/v1/admin/interest/results", headers: bearer(token) })).statusCode).toBe(403);
  });

  it("quien completa el formulario corto y el cuestionario cuenta una sola vez", async () => {
    const answers = { wouldUse: "NO", orderFrequency: "WEEKLY", categories: ["FOOD"] };
    await ctx.app.inject({ method: "POST", url: "/v1/public/interest", payload: { audience: "CUSTOMER", name: "Ana", contact, city: "Tostado", promoOptIn: false, answers }, remoteAddress: "10.1.1.2" });
    await post({ ...customer, contact });
    await post(customer);
    const { CUSTOMER } = await get("/v1/admin/interest/results");
    const counts = (key: string) => CUSTOMER.questions.find((q: { key: string }) => q.key === key);
    expect(CUSTOMER.total).toBe(2);
    expect(counts("nextOrder")).toMatchObject({ answered: 2, counts: [{ option: "YES", count: 2 }, { option: "MAYBE", count: 0 }, { option: "NO", count: 0 }] });
    expect(counts("categories").answered).toBe(1);
  });

  it("el informe las muestra recién con 5 respuestas, sin nombres ni comentarios", async () => {
    const { token } = (
      await ctx.app.inject({ method: "POST", url: "/v1/admin/sponsor-links", headers: bearer(admin), payload: { label: "Cámara", expiresInDays: 30 } })
    ).json();
    const read = () => ctx.app.inject({ method: "GET", url: "/v1/public/sponsor-report", headers: { "x-report-token": token } });
    for (let i = 0; i < 4; i++) await post(merchant);
    expect((await read()).json().declared.results.MERCHANT).toEqual({ total: 4, questions: [], merchantsLosing: 0, lostPerMonthMinor: null });
    await post(merchant);
    const report = await read();
    expect(report.json().declared.results.MERCHANT).toMatchObject({ total: 5, lostPerMonthMinor: 15_500_000, merchantsLosing: 5 });
    expect(report.body).not.toMatch(/Luis|comments|wantedMerchants/);
  });

  it("al cliente le dice qué número es recién desde el 20", async () => {
    for (let i = 1; i < 19; i++) await post(customer);
    expect((await post(customer)).json()).toMatchObject({ position: null });
    expect((await post(customer)).json()).toMatchObject({ position: 20, freeSpot: false });
    expect((await ctx.app.inject({ method: "GET", url: "/v1/public/survey-count" })).json()).toEqual({ customers: 20 });
  });

  it("los 5 primeros tienen descuento, y quien vuelve a contestar conserva su lugar", async () => {
    const spots = async () => (await ctx.app.inject({ method: "GET", url: "/v1/public/survey-spots" })).json().spotsLeft;
    expect(await spots()).toBe(5);
    const phones = Array.from({ length: 6 }, (_, i) => `3491 5552${String(i).padStart(2, "0")}`);
    const taken = [];
    for (const [i, phone] of phones.entries()) {
      taken.push((await post({ ...merchant, contact: phone })).json().freeSpot);
      if (i === 4) expect(await spots()).toBe(0);
    }
    expect(taken).toEqual([...Array(5).fill(true), false]);
    const { items } = await get("/v1/admin/merchant-directory");
    expect(items.filter((i: { freeSpot: boolean }) => i.freeSpot)).toHaveLength(5);
    expect((await post({ ...merchant, contact: phones[0] })).json()).toMatchObject({ freeSpot: true });
  });

  it("el admin ve los comercios que nombran los clientes, juntando cómo los escriben", async () => {
    await post({ ...customer, answers: { ...customer.answers, wantedMerchant: "Pizzería Luis" } });
    await post({ ...customer, answers: { ...customer.answers, wantedMerchant: "pizzeria luis" } });
    await post({ ...customer, answers: { ...customer.answers, wantedMerchant: "Heladería Sol" } });
    const { CUSTOMER, MERCHANT } = await get("/v1/admin/interest/results");
    expect(CUSTOMER.wantedMerchants).toEqual([
      { name: "Pizzería Luis", count: 2 },
      { name: "Heladería Sol", count: 1 },
    ]);
    expect(MERCHANT.wantedMerchants).toEqual([]);
  });
});

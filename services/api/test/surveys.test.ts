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
  answers: { orders30d: "NONE", nextOrder: "YES", feeStyle: "PER_ORDER", fairPrice: "Lo que sale un alfajor", phoneOs: "IPHONE", notify: "NO" },
};
const merchant = {
  audience: "MERCHANT",
  answers: {
    businessName: "Pizzería Luis",
    category: "FOOD",
    role: "OWNER",
    channels: ["WHATSAPP"],
    weeklyOrders: "UP_TO_20",
    menuPlace: "ON_REQUEST",
    lostOrders: 3,
    ticketMinor: 1_200_000,
    delivery: "NONE",
    value: ["NEW_CUSTOMERS"],
    priceStyle: "COMMISSION",
    monthlyFee: "UP_TO_10",
    doubts: "Los repartidores",
    nextStep: "NOTHING",
    personName: "Luis",
  },
};
const contact = "3491 555124";

let visitor = 0;
const post = (payload: object) => ctx.app.inject({ method: "POST", url: "/v1/public/surveys", payload, remoteAddress: `10.1.0.${++visitor}` });
const get = async (url: string) => (await ctx.app.inject({ method: "GET", url, headers: bearer(admin) })).json();

describe("cuestionarios (ADR 0089)", () => {
  it("se pueden contestar sin dejar datos", async () => {
    expect((await post(customer)).statusCode).toBe(201);
    expect((await post(merchant)).statusCode).toBe(201);
    expect(await ctx.db.select().from(interestSignups)).toHaveLength(0);
    const rows = await ctx.db.select().from(surveyResponses);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ audience: "CUSTOMER", source: "instagram", signupId: null, answers: customer.answers });
  });

  it("con datos, la persona entra a «Interesados» y si contesta de nuevo cuenta una vez", async () => {
    await post({ ...merchant, contact });
    await post({ ...merchant, contact: "+54 9 3491 555124", answers: { ...merchant.answers, priceStyle: "FIXED" } });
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

  it("el cliente puede dejar solo su celular o email", async () => {
    expect((await post({ ...customer, contact: "ana@example.com" })).statusCode).toBe(201);
    const report = await get("/v1/admin/interest?audience=CUSTOMER");
    expect(report.items[0]).toMatchObject({ name: null, city: null, email: "ana@example.com", promoOptIn: false });
  });

  it("no pisa las respuestas de quien ya se había anotado", async () => {
    const answers = { wouldUse: "MAYBE", orderFrequency: "WEEKLY", categories: ["FOOD"] };
    await ctx.app.inject({ method: "POST", url: "/v1/public/interest", payload: { audience: "CUSTOMER", name: "Ana", contact, city: "Ceres", promoOptIn: true, answers }, remoteAddress: "10.1.1.1" });
    await post({ ...customer, contact });
    expect((await get("/v1/admin/interest?audience=CUSTOMER")).items[0]).toMatchObject({ name: "Ana", city: "Ceres", promoOptIn: true, answers, survey: customer.answers });
  });

  it("el celular es opcional para el comercio, pero si lo deja tiene que servir", async () => {
    expect((await post(merchant)).statusCode).toBe(201);
    expect((await post({ ...merchant, contact: "luis@example.com" })).json().error.details).toEqual({ reason: "INVALID_CONTACT" });
    expect((await post({ ...merchant, contact })).statusCode).toBe(201);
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
    await post({ ...merchant, answers: { ...merchant.answers, lostOrders: 0, priceStyle: "FIXED" } });
    await post(customer);
    const { CUSTOMER, MERCHANT } = await get("/v1/admin/interest/results");
    expect(MERCHANT).toMatchObject({ total: 2, lostPerMonthMinor: 15_500_000, merchantsLosing: 1 });
    expect(MERCHANT.questions.find((q: { key: string }) => q.key === "priceStyle")).toEqual({
      key: "priceStyle",
      answered: 2,
      counts: [
        { option: "FIXED", count: 1 },
        { option: "COMMISSION", count: 1 },
        { option: "MIX", count: 0 },
        { option: "UNSURE", count: 0 },
      ],
    });
    expect(MERCHANT.comments).toEqual([{ question: "doubts", texts: ["Los repartidores", "Los repartidores"] }]);
    expect(MERCHANT.questions.find((q: { key: string }) => q.key === "monthlyFee")).toMatchObject({ answered: 2 });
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
    expect(report.body).not.toMatch(/Luis|Los repartidores|comments|wantedMerchants/);
  });

  it("pide el contacto al cliente que quiere el aviso y al comercio que quiere un próximo paso (ADR 0107)", async () => {
    const reason = async (payload: object) => (await post(payload)).json().error?.details?.reason;
    expect(await reason({ ...customer, answers: { ...customer.answers, notify: "YES" } })).toBe("CONTACT_REQUIRED");
    expect((await post({ ...customer, answers: { ...customer.answers, notify: "YES" }, contact })).statusCode).toBe(201);
    expect(await reason({ ...merchant, answers: { ...merchant.answers, nextStep: "DEMO" } })).toBe("CONTACT_REQUIRED");
    expect((await post({ ...merchant, answers: { ...merchant.answers, nextStep: "DEMO" }, contact })).statusCode).toBe(201);
  });

  it("al cliente le dice qué número es recién desde el 20", async () => {
    for (let i = 1; i < 19; i++) await post(customer);
    expect((await post(customer)).json()).toMatchObject({ position: null });
    expect((await post(customer)).json()).toMatchObject({ position: 20, freeSpot: false });
    expect((await ctx.app.inject({ method: "GET", url: "/v1/public/survey-count" })).json()).toEqual({ customers: 20 });
  });

  it("el contador arranca en 5, los 10 primeros con celular no pagan, y quien vuelve a contestar conserva su lugar", async () => {
    const spots = async () => (await ctx.app.inject({ method: "GET", url: "/v1/public/survey-spots" })).json().spotsLeft;
    expect(await spots()).toBe(5);
    expect((await post(merchant)).json()).toMatchObject({ freeSpot: false });
    expect(await spots()).toBe(5);
    const phones = Array.from({ length: 11 }, (_, i) => `3491 5552${String(i).padStart(2, "0")}`);
    const taken = [];
    for (const [i, phone] of phones.entries()) {
      taken.push((await post({ ...merchant, contact: phone })).json().freeSpot);
      if (i === 4) expect(await spots()).toBe(0);
    }
    // El contador llega a 0 con 5, pero la promesa es para los primeros 10.
    expect(taken).toEqual([...Array(10).fill(true), false]);
    const { items } = await get("/v1/admin/merchant-directory");
    expect(items.filter((i: { freeSpot: boolean }) => i.freeSpot)).toHaveLength(10);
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

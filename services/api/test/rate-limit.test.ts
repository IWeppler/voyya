import { readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildApp } from "../src/app";
import { bearer, createTestContext, type TestContext } from "./helpers";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestContext({ limits: { perCustomerPer10Min: 3, maxActivePerPhone: 0, maxDailyPerPhone: 0 } });
});
afterAll(() => ctx.close());

describe("límite por cuenta al crear pedidos (ADR 0010)", () => {
  it("después del máximo responde 429 RATE_LIMITED con retry-after", async () => {
    const buyer = await ctx.customerToken();
    const post = () =>
      ctx.app.inject({ method: "POST", url: "/v1/public/orders", headers: { ...bearer(buyer), "idempotency-key": "rate-limit-key-1" }, payload: {} });

    // Sin sesión se rechaza antes (401) y no gasta el cupo.
    expect((await ctx.app.inject({ method: "POST", url: "/v1/public/orders", headers: { "idempotency-key": "x" }, payload: {} })).statusCode).toBe(401);
    // Con sesión, los requests cuentan aunque sean inválidos (el límite corre antes de validar).
    for (let i = 0; i < 3; i++) expect((await post()).statusCode).toBe(400);

    const blocked = await post();
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error).toMatchObject({ code: "RATE_LIMITED", details: { reason: "IP_RATE_LIMIT" } });
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);

    // Otro cliente desde la misma IP (datos móviles, wifi del local) puede pedir igual.
    const other = await ctx.customerToken({ phone: "3491 555-999" });
    const res = await ctx.app.inject({ method: "POST", url: "/v1/public/orders", headers: { ...bearer(other), "idempotency-key": "rate-limit-key-2" }, payload: {} });
    expect(res.statusCode).toBe(400);
  });

  it("no afecta a las demás rutas públicas", async () => {
    expect((await ctx.app.inject({ method: "GET", url: "/v1/cities" })).statusCode).toBe(200);
  });
});

describe("IP real detrás de Fly (ADR 0114)", () => {
  it("con los saltos de fly.toml, el límite es de cada persona y no se puede falsear", async () => {
    const hops = Number(/TRUST_PROXY_HOPS = "(\d+)"/.exec(readFileSync(new URL("../../../fly.toml", import.meta.url), "utf8"))![1]);
    const app = await buildApp({ config: { env: "test", logLevel: "silent", corsOrigins: [], orderTokenSecret: "test-order-token-secret", trustProxyHops: hops }, db: ctx.db, tokenVerifier: { verify: () => Promise.reject(new Error("sin sesión")) } });
    app.get("/ip", (request) => ({ ip: request.ip }));
    // Fly agrega al final la IP del que se conecta y la suya.
    const seen = async (forwarded: string) =>
      (await app.inject({ url: "/ip", remoteAddress: "172.19.0.1", headers: { "x-forwarded-for": forwarded } })).json().ip;
    expect(await seen("190.0.2.1, 66.241.124.55")).toBe("190.0.2.1");
    expect(await seen("6.6.6.6, 190.0.2.1, 66.241.124.55")).toBe("190.0.2.1");
    await app.close();
  });
});

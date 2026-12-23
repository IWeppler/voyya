import { afterAll, beforeAll, expect, it } from "vitest";

import { bearer, createTestContext, type TestContext } from "./helpers";

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(() => ctx.close());

it("contacto y tiendas de la web: arrancan con Google Play y solo un admin los cambia", async () => {
  const read = async () => (await ctx.app.inject({ method: "GET", url: "/v1/public/site-info" })).json();
  expect(await read()).toMatchObject({ contactEmail: null, contactPhone: null, appStoreUrl: null });

  const body = { contactEmail: "hola@example.com", contactPhone: null, playStoreUrl: null, appStoreUrl: "https://apps.apple.com/ar/app/voyya/id1" };
  expect((await ctx.app.inject({ method: "PUT", url: "/v1/admin/site-info", payload: body })).statusCode).toBe(401);
  const headers = bearer(await ctx.adminToken());
  expect((await ctx.app.inject({ method: "PUT", url: "/v1/admin/site-info", headers, payload: body })).statusCode).toBe(200);
  const stored = (await ctx.app.inject({ method: "GET", url: "/v1/admin/site-info", headers })).json();
  expect(stored).toEqual(body);
  const bad = await ctx.app.inject({ method: "PUT", url: "/v1/admin/site-info", headers, payload: { ...body, appStoreUrl: "javascript:alert(1)" } });
  expect(bad.statusCode).toBe(400);
});

it("actualización obligatoria: solo un admin la cambia y no toca el contacto de la web", async () => {
  const read = async () => (await ctx.app.inject({ method: "GET", url: "/v1/public/app-versions" })).json();
  expect(await read()).toEqual({ minCustomerBuild: null, minCourierBuild: null });
  const payload = { minCustomerBuild: 12, minCourierBuild: null };
  expect((await ctx.app.inject({ method: "PUT", url: "/v1/admin/app-versions", payload })).statusCode).toBe(401);
  const headers = bearer(await ctx.adminToken());
  const site = (await ctx.app.inject({ method: "GET", url: "/v1/admin/site-info", headers })).json();
  expect((await ctx.app.inject({ method: "PUT", url: "/v1/admin/app-versions", headers, payload })).json()).toEqual(payload);
  expect((await ctx.app.inject({ method: "GET", url: "/v1/admin/site-info", headers })).json()).toEqual(site);
  expect((await ctx.app.inject({ method: "PUT", url: "/v1/admin/app-versions", headers, payload: { ...payload, minCourierBuild: 0 } })).statusCode).toBe(400);
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ token: null as string | null, userId: null as string | null }));
vi.mock("./auth", () => ({ currentAccessToken: async () => session.token, signedInUserId: () => session.userId }));
vi.mock("./config", () => ({ API_URL: "https://api.test" }));
vi.mock("./storage", () => ({ kv: { get: async () => null, set: async () => undefined, remove: async () => undefined } }));

const network = vi.fn(async () => new Response("[]", { status: 200, headers: { "content-type": "application/json" } }));
vi.stubGlobal("fetch", network);
const { api } = await import("./api");

describe("con cuenta pero sin poder renovar la sesión (sin señal)", () => {
  beforeEach(() => {
    network.mockClear();
    session.token = null;
    session.userId = "u1";
  });

  it("lo de la cuenta falla como un corte, no sale sin token", async () => {
    await expect(api.GET("/v1/customer/me")).rejects.toThrow(TypeError);
    await expect(api.POST("/v1/public/orders", { body: {} as never, params: { header: { "idempotency-key": "k" } } })).rejects.toThrow(TypeError);
    expect(network).not.toHaveBeenCalled();
  });

  it("el catálogo se sigue viendo", async () => {
    await api.GET("/v1/cities");
    expect(network).toHaveBeenCalledOnce();
  });

  it("con la sesión renovada, o sin cuenta, sale normal", async () => {
    session.token = "t";
    await api.GET("/v1/customer/me");
    session.token = null;
    session.userId = null;
    await api.GET("/v1/customer/me");
    expect(network).toHaveBeenCalledTimes(2);
  });
});

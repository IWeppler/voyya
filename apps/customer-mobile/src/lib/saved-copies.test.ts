import type { Order } from "@pedilo/api-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type CustomerProfile, forgetCopies, forgetOrderCopies, loadOrderCopy, loadProfileCopy, saveOrderCopy, saveProfileCopy } from "./saved-copies";
import { kv } from "./storage";

const saved = vi.hoisted(() => new Map<string, string>());
vi.mock("./storage", () => ({
  kv: {
    get: vi.fn(async (k: string) => saved.get(k) ?? null),
    set: vi.fn(async (k: string, v: string) => void saved.set(k, v)),
    remove: vi.fn(async (k: string) => void saved.delete(k)),
  },
}));

const order = (id: string, status = "PREPARING") => ({ id, status, tracking: { pin: "4821" } }) as unknown as Order;
const profile = { displayName: "Ana" } as CustomerProfile;

describe("lo guardado para abrir sin señal", () => {
  beforeEach(() => {
    saved.clear();
    vi.useRealTimers();
  });

  it("el pedido en curso vuelve con su PIN y se borra al terminar", async () => {
    await saveOrderCopy(order("o1"));
    expect((await loadOrderCopy("o1"))?.tracking?.pin).toBe("4821");
    await saveOrderCopy(order("o1", "DELIVERED"));
    expect(await loadOrderCopy("o1")).toBeNull();
    expect([...saved.values()].join()).not.toContain("4821");
  });

  it("guardar dos pedidos a la vez no pierde ninguno", async () => {
    await Promise.all([saveOrderCopy(order("o1")), saveOrderCopy(order("o2"))]);
    expect(await loadOrderCopy("o1")).not.toBeNull();
    expect(await loadOrderCopy("o2")).not.toBeNull();
    await forgetOrderCopies(["o1"]);
    expect(await loadOrderCopy("o1")).toBeNull();
    expect(await loadOrderCopy("o2")).not.toBeNull();
  });

  it("un pedido olvidado vence a los siete días", async () => {
    vi.useFakeTimers({ now: new Date("2026-01-01T12:00:00Z") });
    await saveOrderCopy(order("o1"));
    vi.setSystemTime(new Date("2026-01-09T12:00:00Z"));
    expect(await loadOrderCopy("o1")).toBeNull();
  });

  it("el perfil es solo de su cuenta, y al salir no queda nada", async () => {
    await saveProfileCopy("u1", profile);
    await saveOrderCopy(order("o1"));
    expect(await loadProfileCopy("u1")).toEqual(profile);
    expect(await loadProfileCopy("u2")).toBeNull();
    await forgetCopies();
    expect(saved.size).toBe(0);
  });

  it("con algo ilegible o sin lugar, la app sigue", async () => {
    saved.set("pedilo.copy.activeOrders", "{roto");
    expect(await loadOrderCopy("o1")).toBeNull();
    vi.mocked(kv.set).mockRejectedValueOnce(new Error("lleno"));
    await expect(saveOrderCopy(order("o1"))).resolves.toBeUndefined();
    await saveOrderCopy(order("o2"));
    expect(await loadOrderCopy("o2")).not.toBeNull();
  });
});

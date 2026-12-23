import { describe, expect, it } from "vitest";

import { checkoutKeys } from "./checkout-key";

const phone = () => {
  const data = new Map<string, string>();
  return { data, store: { get: async (k: string) => data.get(k) ?? null, set: async (k: string, v: string) => void data.set(k, v) } };
};

describe("clave del pedido que se confirma", () => {
  it("es la misma al salir del carrito, volver o reabrir la app, hasta que se resuelve", async () => {
    const { store } = phone();
    const first = await checkoutKeys(store, "k").keyFor("ana", "kiosco");
    expect(await checkoutKeys(store, "k").keyFor("ana", "kiosco")).toBe(first);
    await checkoutKeys(store, "k").forget("ana", "kiosco");
    expect(await checkoutKeys(store, "k").keyFor("ana", "kiosco")).not.toBe(first);
  });

  it("cada cuenta y cada comercio tienen la suya", async () => {
    const keys = checkoutKeys(phone().store, "k");
    const all = [await keys.keyFor("ana", "kiosco"), await keys.keyFor("beto", "kiosco"), await keys.keyFor("ana", "pizzas")];
    expect(new Set(all).size).toBe(3);
    await keys.forget("beto", "kiosco");
    expect(await keys.keyFor("ana", "kiosco")).toBe(all[0]);
  });

  it("si lo guardado se rompió, arranca de nuevo", async () => {
    const { store, data } = phone();
    data.set("k", "{roto");
    expect(await checkoutKeys(store, "k").keyFor("ana", "kiosco")).toMatch(/^\d+-/);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

import { type CheckoutDraft, clearRestoredDraft, loadDraft, peekRestoredDraft, restoreDraft, saveDraft } from "./checkout-draft";
import { kv } from "./storage";

const saved = vi.hoisted(() => new Map<string, string>());
vi.mock("./storage", () => ({
  kv: { get: vi.fn(async (k: string) => saved.get(k) ?? null), set: vi.fn(async (k: string, v: string) => void saved.set(k, v)) },
}));

const draft = { notes: "sin cebolla", coupon: "HOLA", when: "NOW" } as CheckoutDraft;

describe("el checkout guardado para elegir otro medio de pago", () => {
  beforeEach(() => saved.clear());

  it("vuelve entero, y solo para ese pedido", async () => {
    await saveDraft("o1", draft);
    expect(await loadDraft("o1")).toEqual(draft);
    expect(await loadDraft("o2")).toBeNull();
  });

  it("sin nada guardado, o con algo ilegible, no ofrece cambiar", async () => {
    expect(await loadDraft("o1")).toBeNull();
    await kv.set("pedilo.checkout.draft", "{roto");
    expect(await loadDraft("o1")).toBeNull();
  });

  it("si el teléfono no deja guardar, el pedido sigue igual", async () => {
    vi.mocked(kv.set).mockRejectedValueOnce(new Error("lleno"));
    await expect(saveDraft("o1", draft)).resolves.toBeUndefined();
  });

  it("el carrito lo toma una vez", () => {
    restoreDraft(draft);
    expect(peekRestoredDraft()).toBe(draft);
    clearRestoredDraft();
    expect(peekRestoredDraft()).toBeNull();
  });
});

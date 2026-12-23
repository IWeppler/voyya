/** Dónde se guardan las claves: el almacenamiento del teléfono. */
export interface KeyStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

/**
 * Clave de un pedido que se está confirmando (ADR 0114), una por cuenta y comercio. Se guarda en el
 * teléfono antes de mandarlo: si la respuesta se pierde, salir del carrito, volver o reabrir la app
 * no arma otro pedido. Se olvida recién cuando se sabe qué pasó con ese.
 */
export function checkoutKeys(store: KeyStore, storageKey: string, now: () => number = Date.now) {
  const read = async (): Promise<Record<string, string>> => {
    try {
      const saved = JSON.parse((await store.get(storageKey)) || "{}") as unknown;
      return saved && typeof saved === "object" ? (saved as Record<string, string>) : {};
    } catch {
      return {};
    }
  };
  return {
    async keyFor(userId: string, merchantSlug: string): Promise<string> {
      const all = await read();
      const id = `${userId}:${merchantSlug}`;
      const known = all[id];
      if (known) return known;
      const key = `${now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
      // Si el teléfono no puede guardar, el pedido sale igual.
      await store.set(storageKey, JSON.stringify({ ...all, [id]: key })).catch(() => {});
      return key;
    },
    async forget(userId: string, merchantSlug: string): Promise<void> {
      const { [`${userId}:${merchantSlug}`]: known, ...rest } = await read();
      if (known) await store.set(storageKey, JSON.stringify(rest));
    },
  };
}

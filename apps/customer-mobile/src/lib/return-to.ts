import { kv } from "./storage";

/**
 * Adónde volver después de ingresar. En la web, Google ocupa la pestaña y la app arranca de nuevo: sin
 * esto abría el inicio y parecía que el pedido se había perdido. Se usa una vez y vence a la hora.
 */
const KEY = "pedilo.returnTo";
const MAX_AGE_MS = 60 * 60 * 1000;

export const rememberReturn = (path: string) => kv.set(KEY, JSON.stringify({ path, at: Date.now() })).catch(() => undefined);

export async function takeReturn(): Promise<string | null> {
  try {
    const saved = JSON.parse((await kv.get(KEY)) || "null") as { path: string; at: number } | null;
    await kv.remove(KEY);
    return saved && Date.now() - saved.at < MAX_AGE_MS ? saved.path : null;
  } catch {
    return null;
  }
}

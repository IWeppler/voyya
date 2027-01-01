import { createHmac, timingSafeEqual } from "node:crypto";

const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

/** Firma de los hooks de Supabase (Standard Webhooks). `secret`: «v1,whsec_<base64>», como lo da el panel. */
export function validHookSignature(raw: string, headers: Record<string, unknown>, secret: string, now = Date.now()): boolean {
  const { "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": signatures } = headers;
  if (typeof id !== "string" || typeof timestamp !== "string" || typeof signatures !== "string") return false;
  // Una firma vieja no vale: alguien podría repetir el mismo aviso. `!(…)` también descarta un NaN.
  if (!(Math.abs(now / 1000 - Number(timestamp)) <= 300)) return false;
  const key = Buffer.from(secret.replace(/^v1,/, "").replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${raw}`).digest();
  return signatures.split(" ").some((s) => s.startsWith("v1,") && same(Buffer.from(s.slice(3), "base64"), expected));
}

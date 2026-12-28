/**
 * Teléfonos de Argentina para entrar con el número (ADR 0077). El código por WhatsApp o SMS se
 * manda al formato internacional de celular: +54 9 + característica + número (10 dígitos).
 */

/**
 * «3491 555123», «03491 15 555123», «+54 9 3491 555123» o «549 3491 555123» → «+5493491555123».
 * `null` si no quedan 10 dígitos.
 */
export function toArgentineMobile(input: string): string | null {
  const keys = argentinePhoneKeys(input.replace(/\D/g, "").replace(/^00/, ""));
  return keys.length === 1 && /^[1-9]/.test(keys[0]!) ? `+549${keys[0]}` : null;
}

/**
 * Los 10 dígitos que puede ser un teléfono escrito a mano, para compararlo con otro. Casi siempre es
 * uno; con el «15» puede haber más de uno, porque no se sabe dónde termina la característica.
 * Vacío si no alcanza para saberlo.
 */
export function argentinePhoneKeys(input: string): string[] {
  let d = input.replace(/\D/g, "");
  if (d.length > 10 && d.startsWith("54")) d = d.slice(2);
  if (d.length > 10 && d.startsWith("9")) d = d.slice(1);
  if (d.length > 10 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) return [d];
  if (d.length !== 12) return [];
  return [...new Set([4, 3, 2].filter((n) => d.slice(n, n + 2) === "15").map((n) => d.slice(0, n) + d.slice(n + 2)))];
}

/** «+5493491555123» o «5493491555123» → «3491 555123»: los 10 dígitos, para mostrar o precargar. */
export function localArgentinePhone(e164: string | null | undefined): string {
  const d = (e164 ?? "").replace(/\D/g, "").slice(-10);
  if (d.length !== 10) return "";
  return `${d.slice(0, 4)} ${d.slice(4)}`;
}

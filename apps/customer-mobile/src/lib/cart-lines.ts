import type { CartLine } from "./cart";

/** Tope por producto, el mismo que acepta la API. */
export const MAX_QUANTITY = 50;

/** Dos líneas son lo mismo si coinciden producto, variante, opciones (en cualquier orden) y nota. */
const identity = (l: Omit<CartLine, "key">) =>
  JSON.stringify([
    l.productId,
    l.variantId,
    l.modifiers.filter((m) => m.quantity > 0).map((m) => `${m.modifierId}x${m.quantity}`).sort(),
    l.notes?.trim() || null,
  ]);

/** Junta las líneas iguales en la primera, sumando cantidades. Vale el precio más nuevo. */
export function mergeLines(lines: CartLine[]): CartLine[] {
  const merged = new Map<string, CartLine>();
  for (const line of lines) {
    const id = identity(line);
    const known = merged.get(id);
    merged.set(id, known ? { ...line, key: known.key, quantity: Math.min(MAX_QUANTITY, known.quantity + line.quantity) } : line);
  }
  return merged.size === lines.length ? lines : [...merged.values()];
}

/** La línea del producto tal cual, sin variante, opciones ni nota: la que suman y restan los botones de la carta. */
export const plainLine = (lines: CartLine[], productId: string) =>
  lines.find((l) => l.productId === productId && !l.variantId && l.modifiers.length === 0 && !l.notes);

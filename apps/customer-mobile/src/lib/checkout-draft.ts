import type { Cart } from "./cart";
import { kv } from "./storage";

/**
 * Lo que había en el checkout al hacer un pedido que falta pagar: si el cliente quiere otro medio
 * de pago, se anula ese pedido y todo vuelve como estaba.
 */
export interface CheckoutDraft {
  cart: Cart;
  fulfillment: "PICKUP" | "DELIVERY" | null;
  zoneId: string | null;
  when: "NOW" | "LATER" | null;
  slot: string | null;
  notes: string;
  forSomeoneElse: boolean;
  recipientName: string;
  recipientPhone: string;
  coupon: string | null;
  ageOk: boolean;
  /** Salió a ingresar antes de llegar al pago: vuelve al primer paso. */
  step?: "order";
}

const KEY = "pedilo.checkout.draft";
/** En lugar del id del pedido: lo elegido antes de salir a ingresar, todavía sin pedido. */
export const SIGN_IN_DRAFT = "ingreso";
let restored: CheckoutDraft | null = null;

export const saveDraft = (orderId: string, draft: CheckoutDraft) => kv.set(KEY, JSON.stringify({ orderId, draft })).catch(() => {});

export async function loadDraft(orderId: string): Promise<CheckoutDraft | null> {
  try {
    const saved = JSON.parse((await kv.get(KEY)) || "null") as { orderId: string; draft: CheckoutDraft } | null;
    return saved?.orderId === orderId ? saved.draft : null;
  } catch {
    return null;
  }
}

/** El carrito lo lee al abrirse (`peek`) y lo descarta cuando ya lo tomó (`clear`). */
export const restoreDraft = (draft: CheckoutDraft) => {
  restored = draft;
};
export const peekRestoredDraft = () => restored;
export const clearRestoredDraft = () => {
  restored = null;
};

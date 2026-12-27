import { useSyncExternalStore } from "react";

import { API_URL } from "./config";

/**
 * La tarjeta cargada en el checkout, antes de «Pagar» (ADR 0071). Mercado Pago devuelve un token de
 * un solo uso: vive en memoria, no se guarda en el teléfono y se descarta al intentar cobrar.
 */
export interface EnteredCard {
  token: string;
  paymentMethodId: string;
  issuerId: string | null;
  lastFour: string | null;
  payer: { email: string; identification: { type: string; number: string } };
}

let current: EnteredCard | null = null;
const listeners = new Set<() => void>();

export function setEnteredCard(card: EnteredCard | null): void {
  current = card;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useEnteredCard = () => useSyncExternalStore(subscribe, () => current, () => current);

export function cardFormUrl(totalMinor: number, theme: "light" | "dark", email?: string | null): string {
  return `${API_URL}/pay/card-form?amount=${totalMinor}&theme=${theme}${email ? `#email=${encodeURIComponent(email)}` : ""}`;
}

/** Lo que manda la página del formulario; null si no es una tarjeta. */
export function parseCardMessage(data: unknown): EnteredCard | null {
  if (typeof data !== "string") return null;
  try {
    const m = JSON.parse(data) as Partial<EnteredCard> & { type?: string };
    if (m.type !== "card" || !m.token || !m.paymentMethodId || !m.payer) return null;
    return { token: m.token, paymentMethodId: m.paymentMethodId, issuerId: m.issuerId ?? null, lastFour: m.lastFour ?? null, payer: m.payer };
  } catch {
    return null;
  }
}

const BRANDS: Record<string, string> = {
  visa: "Visa",
  debvisa: "Visa débito",
  master: "Mastercard",
  debmaster: "Mastercard débito",
  amex: "American Express",
  naranja: "Naranja",
  cabal: "Cabal",
  debcabal: "Cabal débito",
  maestro: "Maestro",
};

export function cardLabel(card: EnteredCard): string {
  const brand = BRANDS[card.paymentMethodId] ?? "Tarjeta";
  return card.lastFour ? `${brand} terminada en ${card.lastFour}` : brand;
}

const REJECTIONS: Record<string, string> = {
  cc_rejected_insufficient_amount: "La tarjeta no tiene fondos suficientes.",
  cc_rejected_bad_filled_security_code: "El código de seguridad no coincide.",
  cc_rejected_bad_filled_date: "El vencimiento no coincide.",
  cc_rejected_bad_filled_card_number: "El número de tarjeta no coincide.",
  cc_rejected_call_for_authorize: "Tu banco pide que autorices el pago antes.",
  cc_rejected_card_disabled: "La tarjeta está inhabilitada: hablá con tu banco.",
};

export const rejectionMessage = (statusDetail: string | null | undefined): string =>
  `${(statusDetail && REJECTIONS[statusDetail]) || "El pago con tarjeta fue rechazado."} Cargala de nuevo o probá con otra.`;

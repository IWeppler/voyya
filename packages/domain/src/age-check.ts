import { formatARS } from "./money";

/**
 * Control del DNI al entregar algo +18 (spec 001). Se guarda el resultado, quién lo confirmó y
 * cuándo; nunca el número ni una foto del documento.
 */
export const AgeCheckResult = {
  /** Vio el DNI y es mayor de 18: se entregó todo. */
  VERIFIED: "VERIFIED",
  /** Lo +18 no se entregó y vuelve al comercio. */
  MINOR: "MINOR",
  NO_ID: "NO_ID",
  NO_ADULT: "NO_ADULT",
} as const;
export type AgeCheckResult = (typeof AgeCheckResult)[keyof typeof AgeCheckResult];

export const AGE_CHECK_RESULTS = ["VERIFIED", "MINOR", "NO_ID", "NO_ADULT"] as const satisfies readonly AgeCheckResult[];
export type AgeRefusal = Exclude<AgeCheckResult, "VERIFIED">;
export const AGE_REFUSALS = ["MINOR", "NO_ID", "NO_ADULT"] as const satisfies readonly AgeRefusal[];

export const AGE_CHECK_LABELS: Record<AgeCheckResult, string> = {
  VERIFIED: "Vi el DNI y es mayor de 18",
  MINOR: "Es menor de 18",
  NO_ID: "No mostró el DNI",
  NO_ADULT: "No había un mayor de 18",
};

/** Lo mismo, contado después: «No se entregó lo +18 porque…». */
const REFUSAL_REASON: Record<AgeRefusal, string> = {
  MINOR: "quien recibía es menor de 18",
  NO_ID: "no mostraron el DNI",
  NO_ADULT: "no había un mayor de 18 para recibirlo",
};

export const isAgeRefusal = (r: AgeCheckResult | null | undefined): r is AgeRefusal => Boolean(r) && r !== AgeCheckResult.VERIFIED;

export const ageRefusalReason = (r: AgeRefusal): string => `No se entregó lo +18 porque ${REFUSAL_REASON[r]}`;

/** Lo que quedó sin entregar, con lo que hay que devolver si ya estaba pago. */
export const ageRefundText = (amountMinor: number): string => (amountMinor > 0 ? `Lo +18 son ${formatARS(amountMinor)}.` : "");

export interface AdultPart {
  /** Lo que cuesta lo +18 del pedido, con su parte de los descuentos. */
  amountMinor: number;
  /** Todo el pedido es +18: si no se puede entregar eso, no queda nada para entregar. */
  everything: boolean;
}

/**
 * Lo que el cliente paga en efectivo: el total, sin lo +18 que no se entregó. El total del pedido
 * no cambia (queda como se pidió).
 */
export function cashDueMinor(order: { totalMinor: number; adult?: AdultPart | null; ageCheck?: { result: AgeCheckResult } | null }): number {
  return isAgeRefusal(order.ageCheck?.result) ? Math.max(0, order.totalMinor - (order.adult?.amountMinor ?? 0)) : order.totalMinor;
}

/** `discountMinor`: los descuentos sobre productos (sin el envío gratis). Se reparten según lo que vale cada cosa. */
export function adultPart(items: ReadonlyArray<{ totalMinor: number; ageRestricted: boolean }>, discountMinor: number): AdultPart {
  const sum = (list: ReadonlyArray<{ totalMinor: number }>) => list.reduce((n, i) => n + i.totalMinor, 0);
  const adult = items.filter((i) => i.ageRestricted);
  const subtotal = sum(items);
  const gross = sum(adult);
  const discount = subtotal > 0 ? Math.round((Math.min(discountMinor, subtotal) * gross) / subtotal) : 0;
  return { amountMinor: gross - discount, everything: items.length > 0 && adult.length === items.length };
}

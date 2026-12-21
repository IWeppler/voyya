import type { CityMerchant } from "@pedilo/api-client";
import { formatARSWhole, WEEKDAY_NAMES } from "@pedilo/domain";

/** Los mismos textos que arma la app (`lib/merchant-labels.ts`). */
export function etaLabel(m: { prepMinutes: number | null; acceptsDelivery: boolean }): string | null {
  if (m.prepMinutes == null) return null;
  return m.acceptsDelivery ? `${m.prepMinutes + 10}–${m.prepMinutes + 20} min` : `Listo en ${m.prepMinutes} min`;
}

type Opening = { inDays: number; weekday: number; time: string };

export function closedLabel(m: { opensNext: Opening | null; schedulingEnabled: boolean; paused: boolean }): string {
  const next = m.opensNext;
  const opens = m.paused
    ? "Pausado por un rato"
    : !next
      ? "Cerrado"
      : next.inDays === 0
        ? `Abre ${next.time}`
        : next.inDays === 1
          ? `Abre mañana ${next.time}`
          : `Abre el ${WEEKDAY_NAMES[next.weekday]!.toLowerCase()} ${next.time}`;
  return m.schedulingEnabled ? `${opens} · Programá tu pedido` : opens;
}

export function deliveryLabel(m: Pick<CityMerchant, "acceptsDelivery" | "minDeliveryFeeMinor" | "freeDelivery">): string {
  if (!m.acceptsDelivery) return "Retiro en el local";
  return m.freeDelivery || m.minDeliveryFeeMinor === 0 ? "Envío gratis" : `Envío ${formatARSWhole(m.minDeliveryFeeMinor ?? 0)}`;
}

export const ratingLabel = (r: { average: number; count: number } | null) =>
  r ? r.average.toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null;

export const hasFreeDelivery = (m: CityMerchant) => m.acceptsDelivery && (m.freeDelivery || m.minDeliveryFeeMinor === 0);

/** Nombres cortos de los rubros en el inicio, como en la app. */
export const SHORT_RUBRO: Record<string, string> = {
  gastronomia: "Comida",
  heladerias: "Postres",
  panaderias: "Panadería",
  kioscos: "Kiosco",
  supermercados: "Súper",
};

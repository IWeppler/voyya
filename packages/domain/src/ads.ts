/**
 * Publicidad de los comercios (ADR 0106): dónde aparece, qué promociona y cuánto dura. El precio
 * sale de un paquete (lugar + duración) que arma el admin.
 */
export const AdPlacement = {
  /** Banner en el inicio de la app (ADR 0048). */
  BANNER: "BANNER",
  /** Primeros lugares de la lista de comercios (ADR 0073). */
  FEATURED: "FEATURED",
} as const;
export type AdPlacement = (typeof AdPlacement)[keyof typeof AdPlacement];

/** Qué promociona un banner: define a dónde lleva el toque. */
export const AdTarget = { MERCHANT: "MERCHANT", PRODUCT: "PRODUCT", OFFER: "OFFER" } as const;
export type AdTarget = (typeof AdTarget)[keyof typeof AdTarget];

/** Hasta 90 días. */
export const AD_MAX_HOURS = 90 * 24;
export const AD_MAX_PACKAGES = 8;

/** «24 horas», «36 horas», «3 días». */
export function adDurationLabel(hours: number): string {
  if (hours > 24 && hours % 24 === 0) return `${hours / 24} días`;
  return hours === 1 ? "1 hora" : `${hours} horas`;
}

/**
 * Cuánto se ahorra por hora, en porcentaje entero, contra el paquete más corto. 0 si no conviene
 * o no hay con qué comparar.
 */
export function adSavingPercent(pkg: { hours: number; priceMinor: number }, all: ReadonlyArray<{ hours: number; priceMinor: number }>): number {
  const base = all.reduce<{ hours: number; priceMinor: number } | null>((min, p) => (!min || p.hours < min.hours ? p : min), null);
  if (!base || base.priceMinor === 0 || base.hours >= pkg.hours) return 0;
  return Math.max(0, Math.floor((1 - pkg.priceMinor / pkg.hours / (base.priceMinor / base.hours)) * 100 + 1e-9));
}

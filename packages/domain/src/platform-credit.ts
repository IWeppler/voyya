/**
 * Control de pedidos falsos con promos que paga Voyya (ADR 0129): cuándo el crédito del comercio
 * espera la decisión del admin. Son señales para mirar, no pruebas.
 */
export const PLATFORM_CREDIT = {
  /** Créditos en efectivo o transferencia que entran solos por comercio cada 7 días; los demás se revisan. */
  maxOfflinePerWeek: 15,
  /** Completado antes de esto, es raro que se haya preparado (y llevado). */
  minPickupMinutes: 3,
  minDeliveryMinutes: 10,
  /** Cuánto para atrás se buscan otras cuentas con el mismo teléfono o dirección. */
  sharedDays: 30,
} as const;

export const PLATFORM_CREDIT_REASONS = ["OWN_SHOP", "TOO_FAST", "SHARED_ACCOUNTS", "WEEKLY_LIMIT"] as const;
export type PlatformCreditReason = (typeof PLATFORM_CREDIT_REASONS)[number];

/** Cómo se lo cuenta al admin. */
export const PLATFORM_CREDIT_REASON_LABELS: Record<PlatformCreditReason, string> = {
  OWN_SHOP: "El cliente es del comercio",
  TOO_FAST: "Se completó demasiado rápido",
  SHARED_ACCOUNTS: "Otra cuenta con el mismo teléfono o dirección",
  WEEKLY_LIMIT: `Pasó los ${PLATFORM_CREDIT.maxOfflinePerWeek} por semana sin tarjeta`,
};

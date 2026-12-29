export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";
export const TERMS_URL = process.env.NEXT_PUBLIC_TERMS_URL ?? "https://comercios-voyya.vercel.app/terminos";
export const PRIVACY_URL = process.env.NEXT_PUBLIC_PRIVACY_URL ?? "https://comercios-voyya.vercel.app/privacidad";
/** Donde un comercio crea su cuenta y arranca el alta guiada (ADR 0121). */
export const MERCHANT_SIGNUP_URL = process.env.NEXT_PUBLIC_MERCHANT_SIGNUP_URL ?? "https://comercios-voyya.vercel.app/login?modo=registro";

/** Dónde abre Voyya. Las demás localidades se escriben a mano en los formularios. */
export const LAUNCH_CITY = "Tostado";
export const CITY_SLUG = "tostado";

/**
 * Desde cuándo el inicio muestra el catálogo (ADR 0108), en ISO con la hora de Argentina:
 * `2027-03-01T18:00:00-03:00`. `NEXT_PUBLIC_OPEN_FROM` la cambia; mal escrita, queda «antes de abrir».
 */
const DEFAULT_OPEN_FROM = "2027-02-17T19:30:00-03:00"; // miércoles a la hora de la cena

export function isOpenForOrders(now = new Date()): boolean {
  const from = Date.parse(process.env.NEXT_PUBLIC_OPEN_FROM ?? DEFAULT_OPEN_FROM);
  return !Number.isNaN(from) && now.getTime() >= from;
}

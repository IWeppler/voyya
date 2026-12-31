export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3002";
export const TERMS_URL = process.env.NEXT_PUBLIC_TERMS_URL ?? "https://comercios-voyya.vercel.app/terminos";
export const PRIVACY_URL = process.env.NEXT_PUBLIC_PRIVACY_URL ?? "https://comercios-voyya.vercel.app/privacidad";
/** Donde un comercio crea su cuenta y arranca el alta guiada (ADR 0121). */
export const MERCHANT_SIGNUP_URL = process.env.NEXT_PUBLIC_MERCHANT_SIGNUP_URL ?? "https://comercios-voyya.vercel.app/login?modo=registro";

/** Dónde funciona Voyya (ADR 0135). */
export const LAUNCH_CITY = "Tostado";
export const CITY_SLUG = "tostado";

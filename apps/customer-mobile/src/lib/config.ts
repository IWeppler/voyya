import Constants from "expo-constants";
import { Platform } from "react-native";

/** API publicada (ADR 0024): un build sin `EXPO_PUBLIC_API_URL` nunca queda apuntando al propio teléfono. */
const PRODUCTION_API_URL = "https://api.voyya.ar";

/**
 * URL de la API.
 * - `EXPO_PUBLIC_API_URL` si está definida (staging/producción o una IP fija).
 * - En desarrollo, el mismo host que sirve Metro (`hostUri`, p. ej. "192.168.1.5:8081") con el
 *   puerto 4000: así el celular con Expo Go llega a la API que corre en la notebook sin configurar nada.
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  if (__DEV__) {
    const host = Constants.expoConfig?.hostUri?.split(":")[0];
    return `http://${host || "localhost"}:4000`;
  }
  return PRODUCTION_API_URL;
}

export const API_URL = resolveApiUrl();

/** Política de privacidad pública (ADR 0078). Las tiendas la piden también dentro de la app: nunca falta. */
export const privacyPolicyUrl: string = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || "https://comercios.voyya.ar/privacidad";

/** Ingreso con el celular por WhatsApp (ADR 0141): apagado hasta tener el número. Pasos en docs/WHATSAPP.md. */
export const phoneSignInEnabled = process.env.EXPO_PUBLIC_PHONE_SIGN_IN === "true";

/**
 * Ingreso con Apple (ADR 0026): solo en iPhone, donde es nativo. En Android y web va por navegador
 * y necesita aparte un Services ID y una clave que vence cada 6 meses: queda para más adelante.
 */
export const appleSignInEnabled = Platform.OS === "ios";

/**
 * Mapas dentro de la app (ADR 0131). En iPhone son de Apple y no piden clave. En Android son de Google:
 * apagados hasta tener una clave que funcione, porque sin ella la app se puede cerrar al abrir un mapa.
 * En web no hay mapa nativo: el punto de entrega se marca sobre OpenStreetMap (`canPickOnMap`).
 */
export const mapsEnabled = Platform.OS === "ios" || (Platform.OS === "android" && process.env.EXPO_PUBLIC_MAPS_ENABLED === "true");
/** Si el punto de entrega se elige en un mapa; si no, con la ubicación del teléfono. */
export const canPickOnMap = mapsEnabled || Platform.OS === "web";

/** Carta pública de un comercio (ADR 0024): lo que se comparte, porque abre en cualquier teléfono, con o sin la app. */
const STORE_URL = (process.env.EXPO_PUBLIC_STORE_URL || "https://comercios.voyya.ar").replace(/\/+$/, "");
export const storeUrl = (slug: string) => `${STORE_URL}/comercio/${encodeURIComponent(slug)}`;

/** La app en Google Play. La web la ofrece recién cuando está publicada: antes, el link no lleva a nada. */
export const APP_STORE_URL = "https://play.google.com/store/apps/details?id=ar.voyya.customer";
/** Adonde lleva el QR: elige la tienda según el teléfono. Si cambia, hay que regenerar `app-qr.ts`. */
export const APP_DOWNLOAD_URL = "https://voyya.ar/descargar";

/** Null = todavía no se puede bajar: se dice «Muy pronto» y no se invita a nadie. */
export const androidAppUrl: string | null = process.env.EXPO_PUBLIC_APP_PUBLISHED === "true" ? APP_STORE_URL : null;
export const iosAppUrl: string | null = process.env.EXPO_PUBLIC_IOS_APP_URL || null;

/** Web pública (ADR 0108): el alta de comercios y repartidores. */
export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || "https://sumate.voyya.ar").replace(/\/+$/, "");
export const SUPPORT_EMAIL = "soporte@voyya.ar";
/** El pie de la web siempre la enlaza, aunque el build no traiga la variable. */
export const privacyPageUrl = privacyPolicyUrl;

/** Redes de Voyya: cada una aparece al cargar su link. */
export const socialLinks = (
  [
    { id: "instagram", name: "Instagram", url: process.env.EXPO_PUBLIC_INSTAGRAM_URL },
    { id: "facebook", name: "Facebook", url: process.env.EXPO_PUBLIC_FACEBOOK_URL },
    { id: "tiktok", name: "TikTok", url: process.env.EXPO_PUBLIC_TIKTOK_URL },
  ] as const
).flatMap((s) => (s.url ? [{ id: s.id, name: s.name, url: s.url }] : []));

/** Términos de uso (ADR 0123). Se aceptan al ingresar. */
export const termsUrl = process.env.EXPO_PUBLIC_TERMS_URL || "https://comercios.voyya.ar/terminos";

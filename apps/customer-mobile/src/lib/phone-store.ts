import { androidAppUrl, iosAppUrl } from "@/lib/config";

/** Qué teléfono abre la web. En la app nativa no hay `userAgent` y todo da falso. */
const agent = globalThis.navigator?.userAgent ?? "";
export const isAndroidWeb = /Android/i.test(agent);
export const isAppleWeb = /iPhone|iPad|iPod/i.test(agent);
/** La tienda del teléfono que se está usando. Null en una computadora o sin app publicada. */
export const phoneStore = isAndroidWeb ? androidAppUrl : isAppleWeb ? iosAppUrl : null;

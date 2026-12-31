import { createApiClient, unwrap } from "@pedilo/api-client";

import { API_URL } from "./config";

export interface SiteInfo {
  contactEmail: string | null;
  contactPhone: string | null;
  playStoreUrl: string | null;
  appStoreUrl: string | null;
  /** Muestra el catálogo; si no, «Muy pronto». Se cambia en el admin (ADR 0136). */
  open: boolean;
}

// Con `revalidate`, las páginas fijas siguen siendo fijas y toman los cambios del admin en un minuto.
const api = createApiClient({ baseUrl: API_URL, fetch: (request) => fetch(request, { next: { revalidate: 60 } }) });

/** Contacto, tiendas y apertura. Sin la API, la web sale igual, sin esos datos. */
export async function getSiteInfo(): Promise<SiteInfo> {
  try {
    return await unwrap(api.GET("/v1/public/site-info", {}));
  } catch {
    return { contactEmail: null, contactPhone: null, playStoreUrl: null, appStoreUrl: null, open: false };
  }
}

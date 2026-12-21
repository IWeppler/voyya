import "server-only";

import { ApiError, createApiClient, unwrap } from "@pedilo/api-client";
import { cache } from "react";

import { API_URL, CITY_SLUG } from "./config";

/** Sin caché: «Abierto» cambia con la hora y no puede quedar viejo. La API ya guarda unos segundos. */
const api = createApiClient({ baseUrl: API_URL, fetch: (request) => fetch(request, { cache: "no-store" }) });
const path = { citySlug: CITY_SLUG };

/** `null` si la API no responde: la página se muestra igual, con un aviso. */
async function safe<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch (err) {
    console.error("catálogo:", err instanceof Error ? err.message : err);
    return null;
  }
}

export const getMerchants = (query: { categoryId?: string; productCategoryId?: string; collection?: "postres" } = {}) =>
  safe(() => unwrap(api.GET("/v1/public/cities/{citySlug}/merchants", { params: { path, query } })));
export const getMoment = () => safe(async () => (await unwrap(api.GET("/v1/public/cities/{citySlug}/moment", { params: { path } }))).moment);
export const getBanners = () => safe(() => unwrap(api.GET("/v1/public/cities/{citySlug}/banners", { params: { path } })));
export const getOffers = () => safe(() => unwrap(api.GET("/v1/public/cities/{citySlug}/offers", { params: { path } })));
export const getComingMerchants = () => safe(() => unwrap(api.GET("/v1/public/cities/{citySlug}/coming-merchants", { params: { path } })));
export const getCategories = cache(() => safe(() => unwrap(api.GET("/v1/categories", {}))));
export const getVecinos = () => safe(async () => (await unwrap(api.GET("/v1/public/survey-count"))).customers);
export const getFreeSpots = () => safe(async () => (await unwrap(api.GET("/v1/public/survey-spots"))).spotsLeft);

/** El comercio y su menú; `"missing"` si no existe o no está aprobado; `null` si la API falla. */
export const getMerchant = cache(async (slug: string) => {
  try {
    return await unwrap(api.GET("/v1/public/merchants/{slug}", { params: { path: { slug } } }));
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return "missing" as const;
    console.error("comercio:", err instanceof Error ? err.message : err);
    return null;
  }
});

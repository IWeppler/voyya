import { ApiError, createApiClient, fetchWithTimeout, type paths, unwrap } from "@pedilo/api-client";
import { isOrderFinal } from "@pedilo/domain";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { type AgeStatus, ageStatus, useDeviceBirthDate } from "./age";
import { currentAccessToken, signedInUserId, useAuth } from "./auth";
import { API_URL } from "./config";
import { kv } from "./storage";
import { setOfflineStatus } from "./network-status";
import { forgetOrderCopies, forgetProfileCopy, loadOrderCopy, loadProfileCopy, saveOrderCopy, saveProfileCopy } from "./saved-copies";

/**
 * Con mala señal es mejor cortar y reintentar que esperar sin fin (ADR 0082 y 0113). Vale para lo que
 * se puede repetir sin riesgo: leer, el chat, que no duplica mensajes, y confirmar un pedido, que va
 * con una clave guardada en el teléfono (ADR 0114).
 */
const REQUEST_TIMEOUT_MS = 20_000;
const limitedFetch = fetchWithTimeout(REQUEST_TIMEOUT_MS);
const canRepeat = (request: Request) => request.method === "GET" || request.url.includes("/chat/") || request.url.endsWith("/v1/public/orders");

/** Rutas que la API atiende solo con sesión. */
const needsAccount = (request: Request) => request.url.includes("/v1/customer/") || (request.method === "POST" && request.url.endsWith("/v1/public/orders"));

/**
 * Cliente de la API. Con sesión (Google o Apple, ADR 0026) manda el token: así el pedido queda en
 * la cuenta. Sin sesión, todo sigue como invitado.
 */
export const api = createApiClient({
  baseUrl: API_URL,
  getToken: currentAccessToken,
  fetch: async (request) => {
    // Hay cuenta, pero la sesión no se pudo renovar por falta de señal: mandarlo sin token daría «tu
    // sesión venció», que no es cierto (ADR 0127). Se trata como un corte.
    if (needsAccount(request) && signedInUserId() && !request.headers.has("Authorization")) throw new TypeError("Sesión sin renovar");
    try {
      const response = await (canRepeat(request) ? limitedFetch(request) : fetch(request));
      setOfflineStatus(false);
      return response;
    } catch (error) {
      setOfflineStatus(true);
      throw error;
    }
  },
});

/** Si puede ver productos +18 (spec 001): por la fecha de su cuenta o, sin cuenta, la de este celular. */
export function useAge(): AgeStatus {
  const signedIn = useAuth().status === "signedIn";
  const profile = useCustomerProfile(signedIn).data;
  return ageStatus({ signedIn, profile, device: useDeviceBirthDate() });
}

/** La API esconde lo +18 salvo que se lo pidan. */
export const adultOnly = (adult: boolean) => (adult ? ({ adult: "true" } as const) : {});

/** Perfil del cliente con cuenta. `null` = entró pero todavía no completó nombre y teléfono. */
export function useCustomerProfile(enabled: boolean) {
  const queryClient = useQueryClient();
  const queryKey = ["customer", "me"] as const;
  return useQuery({
    queryKey,
    enabled,
    queryFn: async () => {
      const userId = signedInUserId();
      const refresh = async () => {
        try {
          const profile = await unwrap(api.GET("/v1/customer/me"));
          if (userId && signedInUserId() === userId) void saveProfileCopy(userId, profile);
          return profile;
        } catch (err) {
          if (err instanceof ApiError && err.status === 404) return null;
          throw err;
        }
      };
      // Al abrir la app: lo último guardado, y se actualiza por detrás (ADR 0127).
      const copy = userId && queryClient.getQueryData(queryKey) === undefined ? await loadProfileCopy(userId) : null;
      if (!copy) return refresh();
      void refresh()
        .then((fresh) => {
          if (signedInUserId() === userId) queryClient.setQueryData(queryKey, fresh);
        })
        .catch(async (err: unknown) => {
          // La API ya no acepta la sesión: sin la copia, la app lo dice y pide entrar de nuevo.
          if (!(err instanceof ApiError) || err.status !== 401 || signedInUserId() !== userId) return;
          await forgetProfileCopy();
          await queryClient.resetQueries({ queryKey });
        });
      return copy;
    },
    staleTime: 5 * 60 * 1000,
  });
}

/** Pedidos hechos con la cuenta, desde cualquier celular (con su token de seguimiento). */
export function useAccountOrders(enabled: boolean) {
  return useQuery({
    queryKey: ["customer", "orders"],
    enabled,
    queryFn: async () => {
      const orders = await unwrap(api.GET("/v1/customer/orders"));
      void forgetOrderCopies(orders.filter((o) => isOrderFinal(o.status)).map((o) => o.id));
      return orders;
    },
  });
}

export function useCustomerFavorites(enabled: boolean) {
  return useQuery({
    queryKey: ["customer", "favorites"],
    queryFn: () => unwrap(api.GET("/v1/customer/favorites")),
    enabled,
    staleTime: 60 * 1000,
  });
}

/** Optimistic toggle shared by the home list and the favorites page. */
export function useToggleCustomerFavorite() {
  const queryClient = useQueryClient();
  const queryKey = ["customer", "favorites"] as const;
  return useMutation({
    mutationFn: ({ merchantId, favorite }: { merchantId: string; favorite: boolean }) =>
      favorite
        ? unwrap(api.PUT("/v1/customer/favorites/{merchantId}", { params: { path: { merchantId } } }))
        : unwrap(api.DELETE("/v1/customer/favorites/{merchantId}", { params: { path: { merchantId } } })),
    onMutate: async ({ merchantId, favorite }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<{ merchantIds: string[] }>(queryKey);
      const current = previous?.merchantIds ?? [];
      const next = favorite ? [...new Set([...current, merchantId])] : current.filter((id) => id !== merchantId);
      queryClient.setQueryData(queryKey, { merchantIds: next });
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      else queryClient.removeQueries({ queryKey });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}

export function useMerchantCategories() {
  return useQuery({
    queryKey: ["categories", "MERCHANT"],
    queryFn: () => unwrap(api.GET("/v1/categories", { params: { query: { kind: "MERCHANT" } } })),
    staleTime: 60 * 60 * 1000,
  });
}

/** Tipos de producto (grupo → categoría), para las subcategorías del inicio (ADR 0130). */
export function useProductCategories(enabled: boolean) {
  return useQuery({
    queryKey: ["categories", "PRODUCT"],
    queryFn: () => unwrap(api.GET("/v1/categories", { params: { query: { kind: "PRODUCT" } } })),
    staleTime: 60 * 60 * 1000,
    enabled,
  });
}

/** Tipos de comida y rubros del inicio, en un único orden administrado por Voyya. */
export function useHomeCategories() {
  return useQuery({
    queryKey: ["categories", "home"],
    queryFn: () => unwrap(api.GET("/v1/categories", { params: { query: { featured: "true" } } })),
    staleTime: 60 * 1000,
  });
}

/**
 * Comercios de la ciudad. Con `foodTypeId`, solo los que venden ese tipo de comida; con `rubroId`,
 * solo los de ese rubro. Se pueden combinar.
 */
export function useCityMerchants(citySlug: string | null, foodTypeId: string | null, rubroId: string | null = null, collection?: "postres") {
  const adult = useAge() === "adult";
  return useQuery({
    queryKey: ["city-merchants", citySlug, foodTypeId, rubroId, collection, adult],
    queryFn: () =>
      unwrap(
        api.GET("/v1/public/cities/{citySlug}/merchants", {
          params: {
            path: { citySlug: citySlug! },
            query: {
              ...adultOnly(adult),
              ...(foodTypeId && { productCategoryId: foodTypeId }),
              ...(rubroId && { categoryId: rubroId }),
              ...(collection && { collection }),
            },
          },
        }),
      ),
    enabled: citySlug !== null,
    // "Abierto ahora" cambia con la hora: se refresca seguido.
    refetchInterval: 60 * 1000,
    staleTime: 60 * 1000,
  });
}

type QuoteBody = paths["/v1/public/orders/quote"]["post"]["requestBody"]["content"]["application/json"];

/**
 * Cotización del checkout (ADR 0030): descuento de la promo y total con las reglas de la API. Se
 * vuelve a pedir cuando cambia el carrito, la forma de entrega, la zona o el cupón.
 */
export function useOrderQuote(body: QuoteBody | null) {
  return useQuery({
    queryKey: ["order-quote", body],
    queryFn: () => unwrap(api.POST("/v1/public/orders/quote", { body: body! })),
    enabled: body !== null,
    staleTime: 30 * 1000,
    placeholderData: (prev) => prev,
  });
}

/** Ofertas vigentes de la ciudad, para el banner del inicio (ADR 0030). */
export function useCityOffers(citySlug: string | null) {
  const adult = useAge() === "adult";
  return useQuery({
    queryKey: ["city-offers", citySlug, adult],
    queryFn: () => unwrap(api.GET("/v1/public/cities/{citySlug}/offers", { params: { path: { citySlug: citySlug! }, query: adultOnly(adult) } })),
    enabled: citySlug !== null,
    staleTime: 2 * 60 * 1000,
  });
}

/** Banners de los comercios en la home (ADR 0048). */
export function useCityBanners(citySlug: string | null) {
  const adult = useAge() === "adult";
  return useQuery({
    queryKey: ["city-banners", citySlug, adult],
    queryFn: () => unwrap(api.GET("/v1/public/cities/{citySlug}/banners", { params: { path: { citySlug: citySlug! }, query: adultOnly(adult) } })),
    enabled: citySlug !== null,
    staleTime: 5 * 60 * 1000,
  });
}

/** Impresión o toque de un banner. Si falla no pasa nada: es una métrica. */
export function trackBanner(bannerId: string, kind: "impression" | "click") {
  void api.POST("/v1/public/banners/{bannerId}/events", { params: { path: { bannerId } }, body: { kind } }).catch(() => undefined);
}

const featuredSeen = new Set<string>();
/**
 * Vista o toque de un comercio destacado (lo que ve quien paga el lugar). La vista cuenta una sola vez
 * por comercio y lugar en cada sesión de la app. Si falla no pasa nada: es una métrica.
 */
export function trackFeatured(merchantId: string, surface: "HOME" | "LIST", kind: "impression" | "click") {
  if (kind === "impression") {
    const key = `${merchantId}:${surface}`;
    if (featuredSeen.has(key)) return;
    featuredSeen.add(key);
  }
  void api.POST("/v1/public/featured/{merchantId}/events", { params: { path: { merchantId } }, body: { kind, surface } }).catch(() => undefined);
}

/** Impresión o toque de una oferta de la home. Si falla no pasa nada: es una métrica. */
export function trackOffer(promotionId: string, kind: "impression" | "click") {
  void api.POST("/v1/public/offers/{promotionId}/events", { params: { path: { promotionId } }, body: { kind } }).catch(() => undefined);
}

/**
 * Lo de arriba del inicio (ADR 0104): la campaña activa o la colección de la hora. Cambia con la
 * hora del día, así que se vuelve a pedir seguido.
 */
export function useCityMoment(citySlug: string | null) {
  const adult = useAge() === "adult";
  return useQuery({
    queryKey: ["city-moment", citySlug, adult],
    queryFn: async () => (await unwrap(api.GET("/v1/public/cities/{citySlug}/moment", { params: { path: { citySlug: citySlug! }, query: adultOnly(adult) } }))).moment,
    enabled: citySlug !== null,
    staleTime: 2 * 60 * 1000,
  });
}

/** Vista, toque o producto agregado de una campaña. Si falla no pasa nada: es una métrica. */
export function trackCampaign(campaignId: string, kind: "impression" | "click" | "add") {
  void api.POST("/v1/public/campaigns/{campaignId}/events", { params: { path: { campaignId } }, body: { kind } }).catch(() => undefined);
}

/** «Platos para probar»: productos con foto de los comercios de la ciudad (ADR 0028). */
export function useCityDishes(citySlug: string | null) {
  const adult = useAge() === "adult";
  return useQuery({
    queryKey: ["city-dishes", citySlug, adult],
    queryFn: () => unwrap(api.GET("/v1/public/cities/{citySlug}/dishes", { params: { path: { citySlug: citySlug! }, query: adultOnly(adult) } })),
    enabled: citySlug !== null,
    staleTime: 5 * 60 * 1000,
  });
}

/** Catálogo de la ciudad (hasta 1.500 productos) para que la búsqueda del inicio encuentre cualquier plato. */
export function useCityProductIndex(citySlug: string | null, enabled = true) {
  const adult = useAge() === "adult";
  return useQuery({
    queryKey: ["city-product-index", citySlug, adult],
    queryFn: () => unwrap(api.GET("/v1/public/cities/{citySlug}/product-index", { params: { path: { citySlug: citySlug! }, query: adultOnly(adult) } })),
    enabled: enabled && citySlug !== null,
    staleTime: 5 * 60 * 1000,
  });
}

/** Distinct completed orders at this city's branches; never substitutes a photo-based selection. */
export function useCityPopularProducts(citySlug: string | null) {
  const adult = useAge() === "adult";
  return useQuery({
    queryKey: ["city-popular-products", citySlug, adult],
    queryFn: () => unwrap(api.GET("/v1/public/cities/{citySlug}/popular-products", { params: { path: { citySlug: citySlug! }, query: adultOnly(adult) } })),
    enabled: citySlug !== null,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Seguimiento de un pedido con su token. Se refresca cada 10 s mientras no esté finalizado; con el
 * canal en vivo abierto (ADR 0059) los cambios llegan solos y la consulta queda de respaldo.
 */
export function useOrder(orderId: string, token: string | undefined, live = false) {
  const queryClient = useQueryClient();
  const queryKey = ["order", orderId] as const;
  return useQuery({
    queryKey,
    queryFn: async () => {
      const refresh = async () => {
        const order = await unwrap(api.GET("/v1/public/orders/{orderId}", { params: { path: { orderId }, header: { "x-order-token": token! } } }));
        void saveOrderCopy(order);
        return order;
      };
      // Pedido en curso: se ve ya lo último guardado (con el PIN), aunque no haya señal (ADR 0127).
      const copy = queryClient.getQueryData(queryKey) === undefined ? await loadOrderCopy(orderId) : null;
      if (!copy) return refresh();
      void refresh()
        .then((fresh) => queryClient.setQueryData(queryKey, fresh))
        .catch(() => undefined);
      return copy;
    },
    enabled: Boolean(token),
    // Con el repartidor en camino se refresca más seguido para mover el mapa (ADR 0022).
    refetchInterval: (query) => {
      const data = query.state.data;
      if (data && isOrderFinal(data.status)) return false;
      if (live) return 60_000;
      return data?.tracking?.courierLocation ? 5_000 : 10_000;
    },
  });
}

export function useMerchantMenu(slug: string) {
  const queryClient = useQueryClient();
  const adult = useAge() === "adult";
  const queryKey = ["merchant-menu", slug, adult] as const;
  return useQuery({
    queryKey,
    queryFn: async () => {
      const cacheKey = `merchant-menu:${slug}${adult ? ":adult" : ""}`;
      const cachedRaw = await kv.get(cacheKey).catch(() => null);
      let cached: { savedAt: number; data: paths["/v1/public/merchants/{slug}"]["get"]["responses"][200]["content"]["application/json"] } | null = null;
      try {
        cached = cachedRaw ? JSON.parse(cachedRaw) : null;
      } catch {
        await kv.remove(cacheKey).catch(() => undefined);
      }
      const usableCache = cached && Date.now() - cached.savedAt < 7 * 24 * 60 * 60 * 1000 ? cached.data : undefined;

      const refresh = async () => {
        const data = await unwrap(api.GET("/v1/public/merchants/{slug}", { params: { path: { slug }, query: adultOnly(adult) } }));
        await kv.set(cacheKey, JSON.stringify({ savedAt: Date.now(), data })).catch(() => undefined);
        return data;
      };

      if (!usableCache) return refresh();

      // Renderiza la última carta guardada de inmediato y la actualiza en segundo plano.
      void refresh()
        .then((fresh) => queryClient.setQueryData(queryKey, fresh))
        .catch(() => undefined);
      return usableCache;
    },
    // Sin carrito no hay comercio que pedir.
    enabled: slug !== "",
    staleTime: 60 * 1000,
    retry: false,
  });
}

/** Franjas para programar un pedido (ADR 0011). Se refrescan cada minuto: los cupos cambian. */
export function useBranchSlots(slug: string, branchId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["branch-slots", slug, branchId],
    queryFn: () =>
      unwrap(
        api.GET("/v1/public/merchants/{slug}/branches/{branchId}/slots", { params: { path: { slug, branchId: branchId! } } }),
      ),
    enabled: enabled && Boolean(branchId),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });
}

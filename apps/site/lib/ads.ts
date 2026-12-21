"use client";

import { createApiClient } from "@pedilo/api-client";

import { API_URL } from "./config";

/** La publicidad se mide igual que en la app, marcada como web (ADR 0108). Si falla no pasa nada. */
const api = createApiClient({ baseUrl: API_URL });
const channel = "WEB" as const;

export type Ad =
  | { type: "banner"; id: string }
  | { type: "offer"; id: string }
  | { type: "campaign"; id: string }
  | { type: "featured"; id: string; surface: "HOME" | "LIST" };

export function trackAd(ad: Ad, kind: "impression" | "click"): void {
  const body = { kind, channel };
  const sent =
    ad.type === "banner"
      ? api.POST("/v1/public/banners/{bannerId}/events", { params: { path: { bannerId: ad.id } }, body })
      : ad.type === "offer"
        ? api.POST("/v1/public/offers/{promotionId}/events", { params: { path: { promotionId: ad.id } }, body })
        : ad.type === "campaign"
          ? api.POST("/v1/public/campaigns/{campaignId}/events", { params: { path: { campaignId: ad.id } }, body })
          : api.POST("/v1/public/featured/{merchantId}/events", { params: { path: { merchantId: ad.id } }, body: { ...body, surface: ad.surface } });
  void sent.catch(() => undefined);
}

/** Una vista por aviso y por visita, aunque la persona vaya y vuelva. */
export function firstView(ad: Ad): boolean {
  const key = `voyya-vista:${ad.type}:${ad.id}:${ad.type === "featured" ? ad.surface : ""}`;
  try {
    if (window.sessionStorage.getItem(key)) return false;
    window.sessionStorage.setItem(key, "1");
  } catch {
    // Almacenamiento bloqueado: se cuenta igual.
  }
  return true;
}

import "server-only";

import type { MerchantDetail } from "@pedilo/api-client";
import { type SetupStep, setupSteps } from "@pedilo/web-utils";

import { merchantCall } from "@/lib/api";
import { mainLocation } from "@/lib/location";

export const setupPath = (merchantId: string, slug?: string) => `/alta/${merchantId}${slug ? `/${slug}` : ""}`;

/** El alta guiada es para antes de la aprobación: después se edita desde el panel. */
export const inSetup = (status: MerchantDetail["status"]) => status === "DRAFT" || status === "REJECTED";

export function getMercadoPago(merchantId: string) {
  return merchantCall((api) => api.GET("/v1/merchants/{merchantId}/mercadopago", { params: { path: { merchantId } } }));
}

/** ¿Sin Mercado Pago no aparece en la app (ADR 0071)? Con una API anterior a la regla, no se exige. */
export async function needsMercadoPago(merchant: MerchantDetail): Promise<boolean> {
  if (merchant.payment.cardExempt) return false;
  const listing = await merchantCall((api) => api.GET("/v1/merchant-listing-settings")).catch(() => ({ requireCardPayment: false }));
  return listing.requireCardPayment;
}

/** Los pasos del alta (ADR 0121), marcados con lo que el comercio ya cargó. */
export async function getSetupSteps(merchant: MerchantDetail): Promise<SetupStep[]> {
  const mp = await getMercadoPago(merchant.id);
  const branch = mainLocation(merchant);
  return setupSteps({
    logo: merchant.logoUrl !== null,
    cover: merchant.coverUrl !== null,
    location: branch
      ? {
          active: branch.active,
          acceptsPickup: branch.acceptsPickup,
          acceptsDelivery: branch.acceptsDelivery,
          activeZones: branch.zones.filter((z) => z.active).length,
          hours: branch.hours.length,
        }
      : null,
    availableProducts: merchant.onboarding.problems.some((p) => p.issue === "NO_PRODUCTS") ? 0 : 1,
    paymentsReady: mp.connected || merchant.payment.cardExempt || !mp.available,
  });
}

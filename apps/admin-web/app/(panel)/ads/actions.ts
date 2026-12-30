"use server";

import type { AdPackage } from "@pedilo/api-client";
import { AD_MAX_HOURS } from "@pedilo/domain";
import { errorToFormState, type FormState, formValues, optionalInt, optionalText } from "@pedilo/web-utils";
import { revalidatePath } from "next/cache";

import { adminCall } from "@/lib/api";

/** La publicidad se resuelve desde su sección y desde el inicio. */
function refreshAds() {
  revalidatePath("/ads");
  revalidatePath("/");
}

/** Moderación de banners (ADR 0048). Aprobado, espera el pago del comercio (ADR 0105). */
export async function approveBanner(bannerId: string): Promise<FormState> {
  try {
    await adminCall((api) => api.POST("/v1/admin/banners/{bannerId}/approve", { params: { path: { bannerId } } }));
  } catch (err) {
    return errorToFormState(err, {});
  }
  refreshAds();
  return { saved: true };
}

export async function rejectBanner(bannerId: string, reason: string): Promise<FormState> {
  try {
    await adminCall((api) => api.POST("/v1/admin/banners/{bannerId}/reject", { params: { path: { bannerId } }, body: { reason } }));
  } catch (err) {
    return errorToFormState(err, {});
  }
  refreshAds();
  return { saved: true };
}

/** Llegó la transferencia: la publicidad sale como si la hubieran pagado con Mercado Pago (ADR 0132). */
export async function confirmTransfer(kind: "banner" | "featured", id: string): Promise<FormState> {
  try {
    if (kind === "banner") await adminCall((api) => api.POST("/v1/admin/banners/{bannerId}/confirm-transfer", { params: { path: { bannerId: id } } }));
    else await adminCall((api) => api.POST("/v1/admin/featured/{id}/confirm-transfer", { params: { path: { id } } }));
  } catch (err) {
    return errorToFormState(err, {});
  }
  refreshAds();
  return { saved: true };
}

/** Moderación de la imagen propia de una oferta (ADR 0103). No se cobra: solo se aprueba o se rechaza. */
export async function approvePromoImage(promotionId: string): Promise<FormState> {
  try {
    await adminCall((api) => api.POST("/v1/admin/promotion-images/{promotionId}/approve", { params: { path: { promotionId } } }));
  } catch (err) {
    return errorToFormState(err, {});
  }
  refreshAds();
  return { saved: true };
}

export async function rejectPromoImage(promotionId: string, reason: string): Promise<FormState> {
  try {
    await adminCall((api) => api.POST("/v1/admin/promotion-images/{promotionId}/reject", { params: { path: { promotionId } }, body: { reason } }));
  } catch (err) {
    return errorToFormState(err, {});
  }
  refreshAds();
  return { saved: true };
}

/** Paquetes (duración y precio) y cupo por ciudad de cada lugar (ADR 0106). */
export async function saveAdSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const max = optionalInt(formData, "maxPerCity");
  const maxFeatured = optionalInt(formData, "maxFeaturedPerCity");
  const fieldErrors: Record<string, string> = {};
  if (max === undefined || Number.isNaN(max) || max < 1 || max > 50) fieldErrors.maxPerCity = "Entre 1 y 50.";
  if (maxFeatured === undefined || Number.isNaN(maxFeatured) || maxFeatured < 1 || maxFeatured > 5) fieldErrors.maxFeaturedPerCity = "Entre 1 y 5.";
  // El formulario manda null donde no se entendió lo escrito.
  let packages: Array<{ placement: AdPackage["placement"]; hours: number | null; priceMinor: number | null; recommended: boolean }> = [];
  try {
    packages = JSON.parse(optionalText(formData, "packages") ?? "[]") as typeof packages;
  } catch {
    fieldErrors.packages = "No pudimos leer los paquetes. Recargá la página.";
  }
  const complete = packages.flatMap((p) => (p.hours !== null && p.priceMinor !== null ? [{ ...p, hours: p.hours, priceMinor: p.priceMinor }] : []));
  if (complete.length < packages.length) fieldErrors.packages = "Completá la duración y el precio de cada paquete, o quitalo.";
  else if (complete.some((p) => p.hours > AD_MAX_HOURS)) fieldErrors.packages = "Un paquete dura hasta 90 días.";
  if (Object.keys(fieldErrors).length > 0) return { message: "Revisá los campos marcados.", fieldErrors };
  try {
    await adminCall((api) => api.PUT("/v1/admin/ads/settings", { body: { packages: complete, maxBannersPerCity: max!, maxFeaturedPerCity: maxFeatured! } }));
  } catch (err) {
    return errorToFormState(err, {});
  }
  refreshAds();
  return { saved: true };
}

/** Destacar un comercio en la lista de su ciudad (ADR 0073). Se cobra al guardarlo. */
export async function createFeatured(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const merchantId = optionalText(formData, "merchantId");
  const cityId = optionalText(formData, "cityId");
  const startsOn = optionalText(formData, "startsOn");
  const hours = optionalInt(formData, "hours");
  const fieldErrors: Record<string, string> = {};
  if (!merchantId) fieldErrors.merchantId = "Elegí el comercio.";
  if (!cityId) fieldErrors.cityId = "Elegí la ciudad.";
  if (!startsOn || !/^\d{4}-\d{2}-\d{2}$/.test(startsOn)) fieldErrors.startsOn = "Elegí desde cuándo.";
  if (!hours) fieldErrors.hours = "Elegí por cuánto tiempo.";
  if (Object.keys(fieldErrors).length > 0) return { message: "Revisá los campos marcados.", fieldErrors, values };
  try {
    await adminCall((api) =>
      // Desde las 0 h de ese día, hora de Argentina; si es hoy, desde ahora.
      api.POST("/v1/admin/featured", { body: { merchantId: merchantId!, cityId: cityId!, startsAt: `${startsOn}T00:00:00-03:00`, hours: hours! } }),
    );
  } catch (err) {
    return errorToFormState(err, values);
  }
  refreshAds();
  return { saved: true };
}

/** Sacar un destacado de la lista. No devuelve el cobro. */
export async function cancelFeatured(id: string): Promise<FormState> {
  try {
    await adminCall((api) => api.POST("/v1/admin/featured/{id}/cancel", { params: { path: { id } } }));
  } catch (err) {
    return errorToFormState(err, {});
  }
  refreshAds();
  return { saved: true };
}
